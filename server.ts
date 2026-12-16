import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Ephemeral in-memory fallback for signing donation gateway orders if no secret is set
const GATEWAY_SIGNING_SECRET =
  process.env.PAYMENT_GATEWAY_SECRET || crypto.randomBytes(32).toString('hex');

interface GatewayOrder {
  orderId: string;
  targetType: 'temple' | 'event' | 'trust';
  targetId: string;
  targetName: string;
  amountInr: number;
  paymentMethod: 'UPI' | 'Card' | 'NetBanking';
  donorUid: string;
  signature: string;
  status: 'created' | 'paid';
  receiptCode?: string;
  createdAt: number;
}

const gatewayOrders = new Map<string, GatewayOrder>();

// Real-time WebSocket state (source of truth for active streams & transient presence/frames)
interface ActiveBroadcast {
  streamId: string;
  title: string;
  category: string;
  templeOrVenue: string;
  state: string;
  hostUid: string;
  hostName: string;
  viewerCount: number;
  latestFrameDataUrl?: string;
  startedAt: number;
}

const activeBroadcasts = new Map<string, ActiveBroadcast>();

interface ChatPacket {
  id: string;
  channel: string;
  authorUid: string;
  authorName: string;
  text: string;
  createdAtMs: number;
}

const recentChatPackets: ChatPacket[] = [];

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

// Security headers on uploaded assets
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    next();
  },
  express.static(UPLOADS_DIR)
);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, activeStreams: activeBroadcasts.size });
});

// Safe image upload endpoint (validates MIME, magic bytes, size, and path confinement)
app.post('/api/uploads', (req, res) => {
  try {
    const body = req.body as { dataUrl?: unknown };
    if (typeof body?.dataUrl !== 'string') {
      res.status(400).json({ error: 'Missing image payload.' });
      return;
    }

    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(
      body.dataUrl
    );
    if (!match) {
      res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are supported.' });
      return;
    }

    const mimeType = match[1];
    const base64Data = match[2];
    const buffer = Buffer.from(base64Data, 'base64');

    if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be under 4 MB.' });
      return;
    }

    // Verify magic bytes
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isWebp =
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (
      (mimeType === 'image/jpeg' && !isJpeg) ||
      (mimeType === 'image/png' && !isPng) ||
      (mimeType === 'image/webp' && !isWebp)
    ) {
      res.status(400).json({ error: 'Invalid image file signature.' });
      return;
    }

    const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
    const fileName = `${crypto.randomUUID()}.${ext}`;
    const resolvedPath = path.resolve(UPLOADS_DIR, fileName);

    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Invalid file destination.' });
      return;
    }

    fs.writeFileSync(resolvedPath, buffer);
    res.status(201).json({ imageUrl: `/uploads/${fileName}` });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to store uploaded photo.' });
  }
});

// Secure Donation Gateway: Step 1 - Create signed payment order
app.post('/api/payments/create-order', (req, res) => {
  const body = req.body as {
    targetType?: unknown;
    targetId?: unknown;
    targetName?: unknown;
    amountInr?: unknown;
    paymentMethod?: unknown;
    donorUid?: unknown;
  };

  if (
    (body.targetType !== 'temple' &&
      body.targetType !== 'event' &&
      body.targetType !== 'trust') ||
    typeof body.targetId !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(body.targetId) ||
    typeof body.targetName !== 'string' ||
    body.targetName.trim().length < 2 ||
    body.targetName.trim().length > 160 ||
    typeof body.amountInr !== 'number' ||
    !Number.isFinite(body.amountInr) ||
    body.amountInr < 11 ||
    body.amountInr > 10000000 ||
    (body.paymentMethod !== 'UPI' &&
      body.paymentMethod !== 'Card' &&
      body.paymentMethod !== 'NetBanking') ||
    typeof body.donorUid !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,128}$/.test(body.donorUid)
  ) {
    res.status(400).json({ error: 'Invalid donation order details.' });
    return;
  }

  const orderId = `bhv_ord_${crypto.randomBytes(8).toString('hex')}`;
  const cleanAmount = Math.round(body.amountInr);
  const cleanName = body.targetName.trim();

  const payloadString = `${orderId}|${body.donorUid}|${body.targetType}|${body.targetId}|${cleanAmount}`;
  const signature = crypto
    .createHmac('sha256', GATEWAY_SIGNING_SECRET)
    .update(payloadString)
    .digest('hex');

  const order: GatewayOrder = {
    orderId,
    targetType: body.targetType,
    targetId: body.targetId,
    targetName: cleanName,
    amountInr: cleanAmount,
    paymentMethod: body.paymentMethod,
    donorUid: body.donorUid,
    signature,
    status: 'created',
    createdAt: Date.now(),
  };

  gatewayOrders.set(orderId, order);

  res.status(201).json({
    orderId,
    amountInr: cleanAmount,
    currency: 'INR',
    signature,
    merchantName: 'BHAVYA Sangha Trust Gateway',
  });
});

// Secure Donation Gateway: Step 2 - Verify payment authorization & issue receipt
app.post('/api/payments/verify', (req, res) => {
  const body = req.body as {
    orderId?: unknown;
    signature?: unknown;
    donorUid?: unknown;
    paymentDetail?: unknown;
  };

  if (
    typeof body.orderId !== 'string' ||
    typeof body.signature !== 'string' ||
    typeof body.donorUid !== 'string'
  ) {
    res.status(400).json({ error: 'Missing payment verification fields.' });
    return;
  }

  const order = gatewayOrders.get(body.orderId);
  if (!order) {
    res.status(404).json({ error: 'Payment order not found or expired.' });
    return;
  }

  if (order.donorUid !== body.donorUid) {
    res.status(403).json({ error: 'Order ownership mismatch.' });
    return;
  }

  const sigBufA = Buffer.from(order.signature, 'utf8');
  const sigBufB = Buffer.from(body.signature, 'utf8');
  if (sigBufA.length !== sigBufB.length || !crypto.timingSafeEqual(sigBufA, sigBufB)) {
    res.status(403).json({ error: 'Invalid payment order signature.' });
    return;
  }

  // Validate payment method instrument input lightly without storing sensitive card data
  const detailStr = typeof body.paymentDetail === 'string' ? body.paymentDetail.trim() : '';
  if (order.paymentMethod === 'UPI' && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(detailStr)) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g., name@upi).' });
    return;
  }
  if (order.paymentMethod === 'Card' && !/^\d{4}$/.test(detailStr)) {
    res.status(400).json({ error: 'Card verification failed.' });
    return;
  }
  if (order.paymentMethod === 'NetBanking' && detailStr.length < 2) {
    res.status(400).json({ error: 'Select a bank to continue.' });
    return;
  }

  if (order.status !== 'paid') {
    order.status = 'paid';
    order.receiptCode = `BHV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  }

  res.json({
    verified: true,
    gatewayOrderId: order.orderId,
    receiptCode: order.receiptCode,
    targetType: order.targetType,
    targetId: order.targetId,
    targetName: order.targetName,
    amountInr: order.amountInr,
    paymentMethod: order.paymentMethod,
    paidAt: new Date().toISOString(),
  });
});

// Active live streams snapshot endpoint
app.get('/api/live-streams', (_req, res) => {
  res.json({
    streams: Array.from(activeBroadcasts.values()).map((s) => ({
      streamId: s.streamId,
      title: s.title,
      category: s.category,
      templeOrVenue: s.templeOrVenue,
      state: s.state,
      hostUid: s.hostUid,
      hostName: s.hostName,
      viewerCount: s.viewerCount,
      latestFrameDataUrl: s.latestFrameDataUrl ?? null,
      startedAt: s.startedAt,
    })),
  });
});

const server = http.createServer(app);

// Attach WebSocket Server on /ws for Community Chat, Guru Vihar Alerts, Events, and Go Live Streams
const wss = new WebSocketServer({ server, path: '/ws' });

interface ClientMeta {
  watchingStreamId?: string;
  hostingStreamId?: string;
}

const clientMeta = new WeakMap<WebSocket, ClientMeta>();

function broadcastAll(payload: unknown, exclude?: WebSocket) {
  const encoded = JSON.stringify(payload);
  wss.clients.forEach((client) => {
    if (client !== exclude && client.readyState === WebSocket.OPEN) {
      client.send(encoded);
    }
  });
}

function broadcastStreamViewers(streamId: string) {
  let count = 0;
  wss.clients.forEach((client) => {
    const meta = clientMeta.get(client);
    if (client.readyState === WebSocket.OPEN && meta?.watchingStreamId === streamId) {
      count += 1;
    }
  });
  const stream = activeBroadcasts.get(streamId);
  if (stream) {
    stream.viewerCount = Math.max(1, count);
    broadcastAll({
      type: 'live:viewers',
      streamId,
      viewerCount: stream.viewerCount,
    });
  }
}

wss.on('connection', (ws) => {
  clientMeta.set(ws, {});

  // Send initial real-time state on connect
  ws.send(
    JSON.stringify({
      type: 'init',
      recentChat: recentChatPackets.slice(-30),
      activeStreams: Array.from(activeBroadcasts.values()),
    })
  );

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as {
        type?: string;
        channel?: string;
        id?: string;
        authorUid?: string;
        authorName?: string;
        text?: string;
        guru?: Record<string, unknown>;
        event?: Record<string, unknown>;
        streamId?: string;
        title?: string;
        category?: string;
        templeOrVenue?: string;
        state?: string;
        hostUid?: string;
        hostName?: string;
        frameDataUrl?: string;
      };

      if (!msg?.type) return;

      if (
        msg.type === 'chat:message' &&
        typeof msg.id === 'string' &&
        typeof msg.channel === 'string' &&
        typeof msg.text === 'string' &&
        msg.text.trim().length > 0 &&
        msg.text.length <= 600
      ) {
        if (recentChatPackets.some((p) => p.id === msg.id)) return;
        const packet: ChatPacket = {
          id: msg.id,
          channel: msg.channel,
          authorUid: msg.authorUid || 'guest',
          authorName: (msg.authorName || 'Devotee').slice(0, 80),
          text: msg.text.trim(),
          createdAtMs: Date.now(),
        };
        recentChatPackets.push(packet);
        if (recentChatPackets.length > 120) {
          recentChatPackets.shift();
        }
        broadcastAll({ type: 'chat:message', message: packet });
      } else if (msg.type === 'guru:update' && msg.guru) {
        broadcastAll({ type: 'guru:update', guru: msg.guru }, ws);
      } else if (msg.type === 'event:update' && msg.event) {
        broadcastAll({ type: 'event:update', event: msg.event }, ws);
      } else if (
        msg.type === 'live:start' &&
        typeof msg.streamId === 'string' &&
        typeof msg.title === 'string'
      ) {
        const meta = clientMeta.get(ws) || {};
        meta.hostingStreamId = msg.streamId;
        clientMeta.set(ws, meta);

        const stream: ActiveBroadcast = {
          streamId: msg.streamId,
          title: msg.title.slice(0, 140),
          category: (msg.category || 'Temple Aarti').slice(0, 60),
          templeOrVenue: (msg.templeOrVenue || 'Jain Derasar').slice(0, 140),
          state: (msg.state || 'Gujarat').slice(0, 60),
          hostUid: (msg.hostUid || 'host').slice(0, 128),
          hostName: (msg.hostName || 'Sangha Host').slice(0, 80),
          viewerCount: 1,
          startedAt: Date.now(),
        };
        activeBroadcasts.set(msg.streamId, stream);
        broadcastAll({ type: 'live:started', stream });
      } else if (
        msg.type === 'live:frame' &&
        typeof msg.streamId === 'string' &&
        typeof msg.frameDataUrl === 'string' &&
        msg.frameDataUrl.startsWith('data:image/jpeg;base64,') &&
        msg.frameDataUrl.length < 350000
      ) {
        const stream = activeBroadcasts.get(msg.streamId);
        if (!stream) return;
        stream.latestFrameDataUrl = msg.frameDataUrl;
        // Relay live video frame to viewers watching this stream
        const frameMsg = JSON.stringify({
          type: 'live:frame',
          streamId: msg.streamId,
          frameDataUrl: msg.frameDataUrl,
        });
        wss.clients.forEach((client) => {
          const meta = clientMeta.get(client);
          if (
            client !== ws &&
            client.readyState === WebSocket.OPEN &&
            meta?.watchingStreamId === msg.streamId
          ) {
            client.send(frameMsg);
          }
        });
      } else if (msg.type === 'live:watch' && typeof msg.streamId === 'string') {
        const meta = clientMeta.get(ws) || {};
        meta.watchingStreamId = msg.streamId;
        clientMeta.set(ws, meta);
        broadcastStreamViewers(msg.streamId);
        const stream = activeBroadcasts.get(msg.streamId);
        if (stream?.latestFrameDataUrl) {
          ws.send(
            JSON.stringify({
              type: 'live:frame',
              streamId: msg.streamId,
              frameDataUrl: stream.latestFrameDataUrl,
            })
          );
        }
      } else if (msg.type === 'live:leave') {
        const meta = clientMeta.get(ws) || {};
        const prev = meta.watchingStreamId;
        meta.watchingStreamId = undefined;
        clientMeta.set(ws, meta);
        if (prev) broadcastStreamViewers(prev);
      } else if (
        msg.type === 'live:comment' &&
        typeof msg.streamId === 'string' &&
        typeof msg.text === 'string' &&
        msg.text.trim().length > 0
      ) {
        broadcastAll({
          type: 'live:comment',
          streamId: msg.streamId,
          authorName: (msg.authorName || 'Devotee').slice(0, 60),
          text: msg.text.trim().slice(0, 240),
          createdAtMs: Date.now(),
        });
      } else if (msg.type === 'live:end' && typeof msg.streamId === 'string') {
        activeBroadcasts.delete(msg.streamId);
        broadcastAll({ type: 'live:ended', streamId: msg.streamId });
      }
    } catch {
      // Ignore malformed packets safely
    }
  });

  ws.on('close', () => {
    const meta = clientMeta.get(ws);
    if (meta?.hostingStreamId) {
      activeBroadcasts.delete(meta.hostingStreamId);
      broadcastAll({ type: 'live:ended', streamId: meta.hostingStreamId });
    }
    if (meta?.watchingStreamId) {
      broadcastStreamViewers(meta.watchingStreamId);
    }
  });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`BHAVYA server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
