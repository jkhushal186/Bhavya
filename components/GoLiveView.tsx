import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  Radio,
  Send,
  Square,
  Video,
  VideoOff,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { APP_IMAGES } from '../data/devotionals';
import {
  INDIAN_STATES,
  type AppLanguage,
  type JainTradition,
  type LiveStreamItem,
} from '../types/bhavya';
import { getTraditionTerms, UI_COPY } from '../data/localization';
import type { LiveStreamComment } from '../hooks/useRealtimeSocket';

interface Props {
  activeStreams: LiveStreamItem[];
  firestoreStreams: LiveStreamItem[];
  streamFrames: Record<string, string>;
  streamComments: LiveStreamComment[];
  tradition: JainTradition;
  language: AppLanguage;
  userUid: string | null;
  userName: string;
  userEmailVerified: boolean;
  onRequireAuth: () => void;
  sendPacket: (payload: Record<string, unknown>) => void;
}

export const GoLiveView: React.FC<Props> = ({
  activeStreams,
  firestoreStreams,
  streamFrames,
  streamComments,
  tradition,
  language,
  userUid,
  userName,
  userEmailVerified,
  onRequireAuth,
  sendPacket,
}) => {
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const [hostingStreamId, setHostingStreamId] = useState<string | null>(null);
  const [watchingStreamId, setWatchingStreamId] = useState<string | null>(null);

  // Go Live setup form
  const [title, setTitle] = useState('');
  const [category, setCategory] =
    useState<LiveStreamItem['category']>('Temple Aarti');
  const [templeOrVenue, setTempleOrVenue] = useState('');
  const [state, setState] = useState('Gujarat');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const frameIntervalRef = useRef<number | null>(null);

  const combinedLive = activeStreams.length > 0
    ? activeStreams
    : firestoreStreams.filter((s) => s.status === 'live');

  const stopCameraBroadcast = async () => {
    if (frameIntervalRef.current) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;

    if (hostingStreamId) {
      sendPacket({ type: 'live:end', streamId: hostingStreamId });
      try {
        await updateDoc(doc(db, 'liveStreams', hostingStreamId), {
          status: 'ended',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Failed to mark live stream ended:', err);
      }
    }
    setHostingStreamId(null);
  };

  useEffect(() => {
    return () => {
      if (frameIntervalRef.current) {
        window.clearInterval(frameIntervalRef.current);
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleStartLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!title.trim() || !templeOrVenue.trim()) return;
    setCameraError(null);

    let mediaStream: MediaStream | null = null;
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 360 } },
        audio: true,
      });
    } catch {
      setCameraError(
        'Camera/microphone permission is required to broadcast live video.'
      );
      return;
    }

    mediaStreamRef.current = mediaStream;
    const streamId = `live_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    setHostingStreamId(streamId);

    if (videoRef.current) {
      videoRef.current.srcObject = mediaStream;
      await videoRef.current.play().catch(() => {});
    }

    try {
      await setDoc(doc(db, 'liveStreams', streamId), {
        id: streamId,
        title: title.trim().slice(0, 140),
        category,
        templeOrVenue: templeOrVenue.trim().slice(0, 140),
        state,
        hostUid: userUid,
        hostName: userName.slice(0, 80),
        status: 'live',
        viewerCount: 1,
        thumbnailUrl: APP_IMAGES.liveAarti,
        visibility: 'public',
        startedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `liveStreams/${streamId}`);
    }

    sendPacket({
      type: 'live:start',
      streamId,
      title: title.trim(),
      category,
      templeOrVenue: templeOrVenue.trim(),
      state,
      hostUid: userUid,
      hostName: userName,
    });

    // Capture compressed JPEG frames every 350ms for universal live WebSocket broadcast
    frameIntervalRef.current = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      canvas.width = 480;
      canvas.height = 270;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frameDataUrl = canvas.toDataURL('image/jpeg', 0.55);
      sendPacket({
        type: 'live:frame',
        streamId,
        frameDataUrl,
      });
    }, 350);
  };

  const handleWatch = (streamId: string) => {
    if (watchingStreamId && watchingStreamId !== streamId) {
      sendPacket({ type: 'live:leave' });
    }
    setWatchingStreamId(streamId);
    sendPacket({ type: 'live:watch', streamId });
  };

  const handleSendStreamComment = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = hostingStreamId || watchingStreamId;
    if (!targetId || !commentInput.trim()) return;
    if (!userUid) {
      onRequireAuth();
      return;
    }
    sendPacket({
      type: 'live:comment',
      streamId: targetId,
      authorName: userName,
      text: commentInput.trim(),
    });
    setCommentInput('');
  };

  const activeWatchStream =
    combinedLive.find((s) => s.id === watchingStreamId) || null;
  const currentStreamComments = streamComments.filter(
    (c) => c.streamId === (hostingStreamId || watchingStreamId)
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 border-b border-amber-200/80 pb-5">
        <p className="text-xs font-semibold text-amber-800">
          {terms.traditionName} · {t.live.eyebrow}
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
          {t.live.title}
        </h2>
        <p className="text-sm text-stone-600 max-w-2xl">
          {terms.liveRitualHint}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Broadcaster Studio or Live Viewer Stage */}
        <div className="lg:col-span-7 space-y-4">
          {hostingStreamId ? (
            <div className="bg-stone-950 rounded-2xl overflow-hidden border border-stone-800">
              <div className="relative aspect-video bg-black">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  autoPlay
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" />
                <div className="absolute top-3 left-3 flex items-center gap-2 px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-medium">
                  <Radio className="w-3.5 h-3.5" />
                  <span>LIVE BROADCASTING</span>
                </div>
              </div>
              <div className="p-4 flex items-center justify-between gap-4 text-white">
                <div>
                  <h3 className="font-display text-lg font-semibold">
                    {title}
                  </h3>
                  <p className="text-xs text-stone-400">
                    {templeOrVenue} · {state}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void stopCameraBroadcast()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-600 hover:bg-red-700 text-white rounded-xl"
                >
                  <Square className="w-3.5 h-3.5" />
                  End Broadcast
                </button>
              </div>
            </div>
          ) : activeWatchStream ? (
            <div className="bg-stone-950 rounded-2xl overflow-hidden border border-stone-800">
              <div className="relative aspect-video bg-black flex items-center justify-center">
                {streamFrames[activeWatchStream.id] ||
                activeWatchStream.latestFrameDataUrl ? (
                  <img
                    src={
                      streamFrames[activeWatchStream.id] ||
                      activeWatchStream.latestFrameDataUrl!
                    }
                    alt={activeWatchStream.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={APP_IMAGES.liveAarti}
                    alt={activeWatchStream.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-80"
                  />
                )}
                <div className="absolute top-3 left-3 flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-medium">
                    <Radio className="w-3.5 h-3.5" />
                    LIVE
                  </span>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/70 text-white text-xs font-mono tabular-nums">
                    <Eye className="w-3.5 h-3.5" />
                    {activeWatchStream.viewerCount}
                  </span>
                </div>
              </div>
              <div className="p-4 flex items-center justify-between gap-4 text-white">
                <div>
                  <h3 className="font-display text-lg font-semibold">
                    {activeWatchStream.title}
                  </h3>
                  <p className="text-xs text-stone-400">
                    {activeWatchStream.templeOrVenue} · Hosted by{' '}
                    {activeWatchStream.hostName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sendPacket({ type: 'live:leave' });
                    setWatchingStreamId(null);
                  }}
                  className="px-3.5 py-2 text-xs font-medium bg-stone-800 hover:bg-stone-700 rounded-xl"
                >
                  Leave Stream
                </button>
              </div>
            </div>
          ) : (
            /* Go Live Setup Form */
            <div className="marble-card border border-amber-200 rounded-2xl p-6 space-y-5">
              <div className="relative h-44 rounded-xl overflow-hidden bg-stone-900">
                <img
                  src={APP_IMAGES.liveAarti}
                  alt="Evening Aarti inside a marble Jain temple"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <h3 className="font-display text-xl font-semibold">
                    {t.live.startTitle}
                  </h3>
                  <p className="text-xs text-stone-200 mt-0.5">
                    {terms.liveRitualHint}
                  </p>
                </div>
              </div>

              {cameraError && (
                <div className="flex items-center gap-2 px-3.5 py-2.5 text-xs bg-red-50 border border-red-200 text-red-800 rounded-xl">
                  <VideoOff className="w-4 h-4 shrink-0" />
                  <span>{cameraError}</span>
                </div>
              )}

              <form
                onSubmit={(e) => void handleStartLive(e)}
                className="space-y-3.5"
              >
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Broadcast Title
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="E.g. Sandhya Aarti & Mangal Divo"
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Ritual / Event Type
                    </label>
                    <select
                      value={category}
                      onChange={(e) =>
                        setCategory(e.target.value as LiveStreamItem['category'])
                      }
                      className="w-full px-3 py-2 text-sm border border-amber-200 rounded-xl bg-white"
                    >
                      <option value="Temple Aarti">Temple Aarti</option>
                      <option value="Snatra Puja">Snatra Puja</option>
                      <option value="Guru Pravachan">Guru Pravachan</option>
                      <option value="Community Event">Community Event</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      State
                    </label>
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-amber-200 rounded-xl bg-white"
                    >
                      {INDIAN_STATES.filter((s) => s !== 'All States').map(
                        (st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Temple / Upashray / Venue Name
                  </label>
                  <input
                    type="text"
                    required
                    value={templeOrVenue}
                    onChange={(e) => setTempleOrVenue(e.target.value)}
                    placeholder="E.g. Shri Adinath Derasar, Palitana"
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[44px] shadow-xs"
                >
                  <Video className="w-4 h-4" />
                  {t.live.goLiveBtn}
                </button>
              </form>
            </div>
          )}

          {/* Live Stream Chat Box when hosting or watching */}
          {(hostingStreamId || watchingStreamId) && (
            <div className="marble-card border border-amber-200 rounded-2xl p-4 space-y-3">
              <h4 className="text-xs font-semibold text-stone-700">
                Live Broadcast Chat
              </h4>
              <div className="max-h-40 overflow-y-auto space-y-2 text-xs">
                {currentStreamComments.length === 0 ? (
                  <p className="text-stone-400">
                    No comments yet — say Jai Jinendra!
                  </p>
                ) : (
                  currentStreamComments.map((c, idx) => (
                    <div key={`${c.createdAtMs}_${idx}`}>
                      <span className="font-semibold text-stone-900">
                        {c.authorName}:{' '}
                      </span>
                      <span className="text-stone-700">{c.text}</span>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={handleSendStreamComment}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="Write a live blessing or comment..."
                  className="flex-1 px-3 py-2 text-xs bg-white border border-amber-200 rounded-xl"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308]"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Right: Active Community Broadcasts */}
        <div className="lg:col-span-5 marble-card border border-amber-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold text-stone-900">
              Live Now Across India
            </h3>
            <span className="text-xs font-mono text-stone-500 tabular-nums">
              {combinedLive.length} active
            </span>
          </div>

          {combinedLive.length === 0 ? (
            <div className="p-6 bg-amber-50/60 border border-amber-100 rounded-xl text-center space-y-2">
              <Radio className="w-6 h-6 text-amber-700 mx-auto" />
              <p className="text-sm text-stone-600">
                No temple or Sangha broadcast is live right this moment.
              </p>
              <p className="text-xs text-stone-500">
                Use the Go Live studio on the left to start streaming an Aarti, Snatra Puja, or Pravachan.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {combinedLive.map((s) => (
                <div
                  key={s.id}
                  className="p-3.5 rounded-xl bg-white border border-amber-200 hover:border-amber-400 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-amber-800 font-semibold">
                      <Radio className="w-3.5 h-3.5 text-red-600" />
                      <span>{s.category}</span>
                      <span className="text-stone-400">·</span>
                      <span className="text-stone-500 font-normal">{s.state}</span>
                    </div>
                    <h4 className="font-display text-base font-semibold text-stone-900 truncate">
                      {s.title}
                    </h4>
                    <p className="text-xs text-stone-600 truncate">
                      {s.templeOrVenue} · {s.hostName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleWatch(s.id)}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] shrink-0"
                  >
                    Watch
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
