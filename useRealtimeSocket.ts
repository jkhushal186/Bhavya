import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatMessage, GuruVihar, JainEvent, LiveStreamItem } from '../types/bhavya';

export interface LiveStreamComment {
  streamId: string;
  authorName: string;
  text: string;
  createdAtMs: number;
}

interface ActiveFramePayload {
  streamId: string;
  frameDataUrl: string;
}

export function useRealtimeSocket(options: {
  notifyGuruVihar: boolean;
  onGuruAlert?: (guru: Partial<GuruVihar>) => void;
  onEventAlert?: (event: Partial<JainEvent>) => void;
}) {
  const wsRef = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [liveChatFeed, setLiveChatFeed] = useState<ChatMessage[]>([]);
  const [activeStreams, setActiveStreams] = useState<LiveStreamItem[]>([]);
  const [streamFrames, setStreamFrames] = useState<Record<string, string>>({});
  const [streamComments, setStreamComments] = useState<LiveStreamComment[]>([]);

  const notifyRef = useRef(options.notifyGuruVihar);
  const onGuruAlertRef = useRef(options.onGuruAlert);
  const onEventAlertRef = useRef(options.onEventAlert);

  useEffect(() => {
    notifyRef.current = options.notifyGuruVihar;
    onGuruAlertRef.current = options.onGuruAlert;
    onEventAlertRef.current = options.onEventAlert;
  });

  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closedByCleanup) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => {
        setIsConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string) as {
            type?: string;
            recentChat?: Array<{
              id: string;
              channel: string;
              authorUid: string;
              authorName: string;
              text: string;
              createdAtMs: number;
            }>;
            activeStreams?: Array<{
              streamId: string;
              title: string;
              category: LiveStreamItem['category'];
              templeOrVenue: string;
              state: string;
              hostUid: string;
              hostName: string;
              viewerCount: number;
              latestFrameDataUrl?: string | null;
              startedAt: number;
            }>;
            message?: ChatMessage;
            guru?: Partial<GuruVihar>;
            event?: Partial<JainEvent>;
            stream?: {
              streamId: string;
              title: string;
              category: LiveStreamItem['category'];
              templeOrVenue: string;
              state: string;
              hostUid: string;
              hostName: string;
              viewerCount: number;
              startedAt: number;
            };
            streamId?: string;
            viewerCount?: number;
            frameDataUrl?: string;
            authorName?: string;
            text?: string;
            createdAtMs?: number;
          };

          if (data.type === 'init') {
            if (Array.isArray(data.recentChat)) {
              setLiveChatFeed(
                data.recentChat.map((m) => ({
                  id: m.id,
                  channel: m.channel as ChatMessage['channel'],
                  authorUid: m.authorUid,
                  authorName: m.authorName,
                  text: m.text,
                  createdAtMs: m.createdAtMs,
                }))
              );
            }
            if (Array.isArray(data.activeStreams)) {
              setActiveStreams(
                data.activeStreams.map((s) => ({
                  id: s.streamId,
                  title: s.title,
                  category: s.category,
                  templeOrVenue: s.templeOrVenue,
                  state: s.state,
                  hostUid: s.hostUid,
                  hostName: s.hostName,
                  status: 'live',
                  viewerCount: s.viewerCount,
                  thumbnailUrl: '',
                  latestFrameDataUrl: s.latestFrameDataUrl ?? null,
                  startedAtMs: s.startedAt,
                }))
              );
            }
          } else if (data.type === 'chat:message' && data.message) {
            const incoming = data.message;
            setLiveChatFeed((prev) => {
              if (prev.some((m) => m.id === incoming.id)) return prev;
              return [...prev.slice(-119), incoming];
            });
          } else if (data.type === 'guru:update' && data.guru) {
            onGuruAlertRef.current?.(data.guru);
            if (
              notifyRef.current &&
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              new Notification(`Guru Vihar Update: ${data.guru.name || 'Sangha'}`, {
                body: `Now near ${data.guru.currentCity || ''}, heading to ${data.guru.nextDestination || ''}`,
                icon: '/pwa-192x192.png',
              });
            }
          } else if (data.type === 'event:update' && data.event) {
            onEventAlertRef.current?.(data.event);
          } else if (data.type === 'live:started' && data.stream) {
            const s = data.stream;
            setActiveStreams((prev) => {
              if (prev.some((x) => x.id === s.streamId)) return prev;
              return [
                {
                  id: s.streamId,
                  title: s.title,
                  category: s.category,
                  templeOrVenue: s.templeOrVenue,
                  state: s.state,
                  hostUid: s.hostUid,
                  hostName: s.hostName,
                  status: 'live',
                  viewerCount: s.viewerCount,
                  thumbnailUrl: '',
                  startedAtMs: s.startedAt,
                },
                ...prev,
              ];
            });
          } else if (data.type === 'live:viewers' && data.streamId && typeof data.viewerCount === 'number') {
            setActiveStreams((prev) =>
              prev.map((s) =>
                s.id === data.streamId ? { ...s, viewerCount: data.viewerCount! } : s
              )
            );
          } else if (data.type === 'live:frame' && data.streamId && data.frameDataUrl) {
            const payload: ActiveFramePayload = {
              streamId: data.streamId,
              frameDataUrl: data.frameDataUrl,
            };
            setStreamFrames((prev) => ({
              ...prev,
              [payload.streamId]: payload.frameDataUrl,
            }));
          } else if (data.type === 'live:comment' && data.streamId && data.text) {
            setStreamComments((prev) => [
              ...prev.slice(-79),
              {
                streamId: data.streamId!,
                authorName: data.authorName || 'Devotee',
                text: data.text!,
                createdAtMs: data.createdAtMs || Date.now(),
              },
            ]);
          } else if (data.type === 'live:ended' && data.streamId) {
            setActiveStreams((prev) => prev.filter((s) => s.id !== data.streamId));
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = () => {
        setIsConnected(false);
        if (!closedByCleanup) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  const sendPacket = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  return {
    isConnected,
    liveChatFeed,
    activeStreams,
    streamFrames,
    streamComments,
    sendPacket,
  };
}
