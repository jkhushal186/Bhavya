import React, { useEffect, useState } from 'react';
import { BookOpen, MessageSquare, Send, Sparkles } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getTraditionTerms, UI_COPY } from '../data/localization';
import type {
  AppLanguage,
  ChatChannel,
  ChatMessage,
  DevotionalItem,
  JainTradition,
} from '../types/bhavya';

interface Props {
  devotionals: DevotionalItem[];
  tradition: JainTradition;
  language: AppLanguage;
  messages: ChatMessage[];
  wsConnected: boolean;
  userUid: string | null;
  userName: string;
  userEmailVerified: boolean;
  onRequireAuth: () => void;
  onSendChatSocket: (msg: ChatMessage) => void;
}


const TIRTHANKARS = [
  'आदिनाथ', 'अजितनाथ', 'संभवनाथ', 'अभिनंदननाथ', 'सुमतिनाथ', 'पद्मप्रभ',
  'सुपार्श्वनाथ', 'चंद्रप्रभ', 'पुष्पदंत', 'शीतलनाथ', 'श्रेयांसनाथ', 'वासुपूज्य',
  'विमलनाथ', 'अनंतनाथ', 'धर्मनाथ', 'शांतिनाथ', 'कुंथुनाथ', 'अरनाथ',
  'मल्लिनाथ', 'मुनिसुव्रतनाथ', 'नमिनाथ', 'नेमिनाथ', 'पार्श्वनाथ', 'महावीर स्वामी'
];

const BHAKTI_CATEGORIES = [
  { id: 'all', en: 'All', hi: 'सभी' },
  { id: 'bhajan', en: 'Bhajan', hi: 'भजन' },
  { id: 'aarti', en: 'Aarti', hi: 'आरती' },
  { id: 'puja', en: 'Puja', hi: 'पूजा' },
  { id: 'paath', en: 'Paath / Stotra', hi: 'पाठ / स्तोत्र' },
  { id: 'sutra', en: 'Sutra', hi: 'सूत्र' },
];

const DEVOTIONAL_TRACKS = [
  {
    id: 'bhaktamar',
    title: 'Bhaktamar Stotra',
    subtitle: 'श्री भक्तामर स्तोत्र · Sanskrit',
    category: 'paath',
    tirthankar: 'आदिनाथ',
    videoId: 'v5RrWYWfpf0',
    lyrics: 'भक्तामर-प्रणत-मौलि-मणि-प्रभाणा\nमुद्योतकं दलित-पाप-तमो-वितानम्।\nसम्यक् प्रणम्य जिन-पाद-युगं युगादौ\nवालम्बनं भव-जले पततां जनानाम्॥',
    note: 'Traditional opening verse. Full stotra has 48 verses.',
  },
];

const BhaktiLibrary: React.FC<{ tradition: JainTradition; language: AppLanguage }> = ({ tradition, language }) => {
  const [activeTradition, setActiveTradition] = useState<'digambar' | 'shwetambar'>(tradition === 'shwetambar' ? 'shwetambar' : 'digambar');
  const [category, setCategory] = useState('all');
  const [tirthankar, setTirthankar] = useState('all');
  const [track, setTrack] = useState(DEVOTIONAL_TRACKS[0]);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerReady, setPlayerReady] = useState(false);
  const playerRef = React.useRef<any>(null);
  const playerHostRef = React.useRef<HTMLDivElement | null>(null);
  const isHi = language === 'hi';
  const visibleTracks = DEVOTIONAL_TRACKS.filter((item) =>
    (category === 'all' || item.category === category) &&
    (tirthankar === 'all' || item.tirthankar === tirthankar)
  );

  useEffect(() => {
    let cancelled = false;
    const createPlayer = () => {
      if (cancelled || !playerHostRef.current || !(window as any).YT?.Player) return;
      if (playerRef.current) {
        playerRef.current.loadVideoById(track.videoId);
        setCurrentTime(0);
        setPlaying(false);
        return;
      }
      playerRef.current = new (window as any).YT.Player(playerHostRef.current, {
        width: '200',
        height: '200',
        videoId: track.videoId,
        playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: window.location.origin },
        events: {
          onReady: (event: any) => {
            event.target.setVolume(80);
            setPlayerReady(true);
            setDuration(event.target.getDuration() || 0);
          },
          onStateChange: (event: any) => {
            const state = event.data;
            setPlaying(state === 1);
            if (state === 0) setCurrentTime(0);
            setDuration(event.target.getDuration() || 0);
          },
          onError: () => {
            setPlaying(false);
            setPlayerReady(false);
          },
        },
      });
    };

    if ((window as any).YT?.Player) {
      createPlayer();
    } else {
      const existing = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
      if (!existing) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(script);
      }
      const previousReady = (window as any).onYouTubeIframeAPIReady;
      (window as any).onYouTubeIframeAPIReady = () => {
        previousReady?.();
        createPlayer();
      };
    }
    return () => { cancelled = true; };
  }, [track.videoId]);

  useEffect(() => {
    if (!playing || !playerReady) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      setCurrentTime(player.getCurrentTime?.() || 0);
      setDuration(player.getDuration?.() || 0);
    }, 500);
    return () => window.clearInterval(timer);
  }, [playing, playerReady]);

  const togglePlay = () => {
    if (!playerReady || !playerRef.current) return;
    if (playing) playerRef.current.pauseVideo();
    else playerRef.current.playVideo();
  };
  const toggleMute = () => {
    if (!playerReady || !playerRef.current) return;
    if (muted) playerRef.current.unMute();
    else playerRef.current.mute();
    setMuted(!muted);
  };
  const seek = (value: number) => {
    setCurrentTime(value);
    playerRef.current?.seekTo(value, true);
  };
  const formatTime = (seconds: number) => {
    if (!Number.isFinite(seconds)) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
    return mins + ':' + secs;
  };

  return (
    <section className="space-y-5 rounded-3xl border border-amber-200 bg-gradient-to-br from-[#fffdf7] to-[#fbf3df] p-4 sm:p-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-800">BHAVYA · DEVOTIONAL LIBRARY</p>
        <h3 className="mt-1 font-display text-2xl font-semibold text-stone-900">{isHi ? 'भक्ति, पूजा एवं पाठ' : 'Bhakti, Puja & Paath'}</h3>
        <p className="mt-1 text-sm text-stone-600">{isHi ? 'ऑडियो और पूरे बोल इसी पेज पर।' : 'Listen and read the lyrics without leaving BHAVYA.'}</p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/70 p-1.5 sm:max-w-md">
        <button type="button" onClick={() => setActiveTradition('digambar')} className={\`rounded-xl px-3 py-3 text-sm font-bold \${activeTradition === 'digambar' ? 'bg-stone-900 text-amber-100' : 'text-stone-600'}\`}>दिगम्बर</button>
        <button type="button" onClick={() => setActiveTradition('shwetambar')} className={\`rounded-xl px-3 py-3 text-sm font-bold \${activeTradition === 'shwetambar' ? 'bg-stone-900 text-amber-100' : 'text-stone-600'}\`}>श्वेताम्बर</button>
      </div>

      <div className="flex flex-wrap gap-2">
        {BHAKTI_CATEGORIES.map((item) => <button key={item.id} type="button" onClick={() => setCategory(item.id)} className={\`rounded-full border px-3 py-2 text-xs font-semibold \${category === item.id ? 'border-amber-700 bg-amber-700 text-white' : 'border-amber-200 bg-white text-stone-700'}\`}>{isHi ? item.hi : item.en}</button>)}
      </div>

      <div className="rounded-2xl border border-amber-200 bg-white/85 p-4">
        <h4 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'तीर्थंकर चुनें' : 'Choose a Tirthankar'}</h4>
        <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          <button type="button" onClick={() => setTirthankar('all')} className={\`rounded-lg border p-2 text-xs \${tirthankar === 'all' ? 'border-amber-600 bg-amber-50 font-bold' : 'border-amber-100'}\`}>{isHi ? 'सभी' : 'All'}</button>
          {TIRTHANKARS.map((name, i) => <button key={name} type="button" onClick={() => setTirthankar(name)} className={\`rounded-lg border p-2 text-xs \${tirthankar === name ? 'border-amber-600 bg-amber-50 font-bold' : 'border-amber-100'}\`}>{i + 1}. {name}</button>)}
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-white p-4">
        <h4 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'सत्यापित रिकॉर्डिंग' : 'Verified recordings'}</h4>
        {visibleTracks.length === 0 ? <p className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-stone-600">{isHi ? 'इस चयन के लिए सत्यापित ऑडियो अभी उपलब्ध नहीं है।' : 'No verified audio-and-lyrics pair is available for this selection yet.'}</p> : visibleTracks.map((item) => (
          <button key={item.id} type="button" onClick={() => { setTrack(item); setPlaying(false); setCurrentTime(0); }} className={\`mt-3 flex w-full items-center justify-between rounded-xl border p-3 text-left \${track.id === item.id ? 'border-amber-500 bg-amber-50' : 'border-amber-100'}\`}>
            <span><strong className="block text-sm text-stone-900">{item.title}</strong><span className="text-xs text-stone-500">{item.subtitle}</span></span>
            <span className="text-xs font-bold text-amber-800">{track.id === item.id && playing ? '♫' : '▶'}</span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-amber-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h4 className="font-semibold text-stone-900">{track.title}</h4><p className="text-xs text-stone-500">{track.subtitle}</p></div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={togglePlay} disabled={!playerReady} className="rounded-full bg-stone-900 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{playing ? 'Ⅱ Pause' : '▶ Play'}</button>
            <button type="button" onClick={toggleMute} disabled={!playerReady} className="rounded-full border border-amber-300 px-4 py-2.5 text-sm font-semibold text-stone-800 disabled:opacity-50">{muted ? 'Unmute' : 'Mute'}</button>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3 text-xs tabular-nums text-stone-500">
          <span className="w-10 text-right">{formatTime(currentTime)}</span>
          <input aria-label="Seek audio" type="range" min="0" max={Math.max(duration, 1)} step="1" value={Math.min(currentTime, duration || 0)} onChange={(e) => seek(Number(e.target.value))} disabled={!playerReady || !duration} className="h-2 min-w-0 flex-1 cursor-pointer accent-amber-700" />
          <span className="w-10">{formatTime(duration)}</span>
        </div>
        <div className="mt-3 flex justify-end">
          <button type="button" onClick={() => { playerRef.current?.setVolume(0); playerRef.current?.mute(); setMuted(true); }} className="text-xs text-stone-500 hover:text-stone-900">Mute audio</button>
        </div>
        <div className="fixed -left-[10000px] top-0 h-[200px] w-[200px] overflow-hidden" aria-hidden="true">
          <div ref={playerHostRef} />
        </div>
        <div className="mt-4 border-t border-amber-100 pt-4">
          <h5 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'पूरे बोल / Lyrics' : 'Lyrics'}</h5>
          <p className="mt-3 whitespace-pre-line text-base leading-8 text-stone-800">{track.lyrics}</p>
          <p className="mt-3 text-xs text-stone-500">{track.note}</p>
        </div>
      </div>
      <p className="text-[10px] leading-relaxed text-stone-500">Audio is streamed from the publisher's YouTube embed; playback controls and lyrics remain on BHAVYA. Only recordings with verified source details are listed.</p>
    </section>
  );
};

export const CommunityAndDevotionalsView: React.FC<Props> = ({
  devotionals,
  tradition,
  language,
  messages,
  wsConnected,
  userUid,
  userName,
  userEmailVerified,
  onRequireAuth,
  onSendChatSocket,
}) => {
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const isHi = language === 'hi';

  const CHANNELS: Array<{ id: ChatChannel; label: string; desc: string }> = isHi
    ? [
        { id: 'general', label: 'संघ सामान्य', desc: 'जय जिनेन्द्र, दैनिक चर्चा एवं मंगल कामना' },
        { id: 'vihar-alerts', label: 'विहार सूचना', desc: 'विहार सेवा और प्रातः दर्शन समन्वय' },
        { id: 'tirth-yatra', label: 'तीर्थ यात्रा', desc: 'धर्मशाला सुझाव और सामूहिक तीर्थ यात्रा' },
        { id: 'sodh-ahar', label: 'आहार व सेवा', desc: 'शहरों में शुद्ध जैन भोजन एवं चौका जानकारी' },
      ]
    : [
        { id: 'general', label: 'Sangha General', desc: 'Daily greetings, Jai Jinendra & discussions' },
        { id: 'vihar-alerts', label: 'Vihar Alerts', desc: 'Coordinate Vihar seva and morning darshan' },
        { id: 'tirth-yatra', label: 'Tirth Yatra', desc: 'Dharamshala tips & group pilgrimage planning' },
        { id: 'sodh-ahar', label: 'Ahara & Seva', desc: 'Share fresh Jain kitchen updates across cities' },
      ];

  const [activeChannel, setActiveChannel] = useState<ChatChannel>('general');
  const [chatText, setChatText] = useState('');
  const [sending, setSending] = useState(false);
  const [selectedDevotional, setSelectedDevotional] = useState<DevotionalItem>(
    devotionals[0]
  );

  useEffect(() => {
    if (
      devotionals.length > 0 &&
      !devotionals.some((d) => d.id === selectedDevotional?.id)
    ) {
      setSelectedDevotional(devotionals[0]);
    }
  }, [devotionals, selectedDevotional?.id]);

  // Add devotional modal/inline toggle
  const [showAddDevotional, setShowAddDevotional] = useState(false);
  const [devTitle, setDevTitle] = useState('');
  const [devSutra, setDevSutra] = useState('');
  const [devMeaning, setDevMeaning] = useState('');

  const channelMessages = messages.filter((m) => m.channel === activeChannel);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    const clean = chatText.trim();
    if (!clean) return;

    setSending(true);
    const id = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const packet: ChatMessage = {
      id,
      channel: activeChannel,
      authorUid: userUid,
      authorName: userName.slice(0, 80),
      text: clean.slice(0, 600),
      createdAtMs: Date.now(),
    };

    onSendChatSocket(packet);
    setChatText('');

    try {
      await setDoc(doc(db, 'chatMessages', id), {
        id,
        channel: activeChannel,
        authorUid: userUid,
        authorName: userName.slice(0, 80),
        text: clean.slice(0, 600),
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chatMessages/${id}`);
    } finally {
      setSending(false);
    }
  };

  const handleShareDevotional = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!devTitle.trim() || !devSutra.trim() || !devMeaning.trim()) return;

    const id = `dev_${Date.now().toString(36)}`;
    try {
      await setDoc(doc(db, 'devotionals', id), {
        id,
        title: devTitle.trim().slice(0, 120),
        category: 'Daily Vani',
        sutraText: devSutra.trim().slice(0, 1200),
        transliteration: devSutra.trim().slice(0, 1200),
        meaning: devMeaning.trim().slice(0, 1200),
        tithiNote: 'Shared by Sangha Member',
        choviharTime: 'Daily Contemplation',
        visibility: 'public',
        createdByUid: userUid,
        createdAt: serverTimestamp(),
      });
      setShowAddDevotional(false);
      setDevTitle('');
      setDevSutra('');
      setDevMeaning('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `devotionals/${id}`);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-amber-200/80 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-amber-800">
            {terms.traditionName} · {t.community.eyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            {t.community.title}
          </h2>
          <p className="text-sm text-stone-600 max-w-2xl">
            {isHi
              ? 'अपने संप्रदाय के दैनिक स्तोत्र, सूत्र व नियम पढ़ें और लाइव संघ कम्युनिटी चैट से जुड़ें।'
              : 'Begin the morning with tradition-authentic sutras and daily rules, then connect directly with the Sangha in real time.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!userUid) {
              onRequireAuth();
              return;
            }
            setShowAddDevotional((v) => !v);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-white border border-amber-300 text-stone-900 rounded-xl hover:bg-amber-50 min-h-[42px] whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-4 h-4 text-amber-700" />
          {t.community.shareVani}
        </button>
      </div>

      {showAddDevotional && (
        <form
          onSubmit={(e) => void handleShareDevotional(e)}
          className="marble-card border border-amber-200 rounded-2xl p-5 space-y-3"
        >
          <h3 className="font-display text-lg font-semibold text-stone-900">
            Share a Devotional Sutra or Quote
          </h3>
          <input
            type="text"
            required
            value={devTitle}
            onChange={(e) => setDevTitle(e.target.value)}
            placeholder="Title (e.g., Samayika Sutra Reflection)"
            className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
          />
          <textarea
            rows={2}
            required
            value={devSutra}
            onChange={(e) => setDevSutra(e.target.value)}
            placeholder="Original Sutra or Verse..."
            className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
          />
          <textarea
            rows={2}
            required
            value={devMeaning}
            onChange={(e) => setDevMeaning(e.target.value)}
            placeholder="Meaning & daily reflection..."
            className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddDevotional(false)}
              className="px-4 py-2 text-xs font-medium bg-white border border-amber-200 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308]"
            >
              Publish Devotional
            </button>
          </div>
        </form>
      )}


      {/* Tradition-wise Bhakti & Paath Library */}
      <BhaktiLibrary tradition={tradition} language={language} />

      {/* Split: Left Daily Devotionals | Right Real-Time Community Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Daily Devotionals */}
        <div className="lg:col-span-5 space-y-4">
          <div className="marble-card border border-amber-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-stone-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                <BookOpen className="w-4 h-4" />
                {isHi
                  ? selectedDevotional.categoryHi || selectedDevotional.category
                  : selectedDevotional.category}
              </span>
              <span>
                {isHi
                  ? selectedDevotional.choviharTimeHi || selectedDevotional.choviharTime
                  : selectedDevotional.choviharTime}
              </span>
            </div>

            <h3 className="font-display text-2xl font-semibold text-stone-900">
              {isHi
                ? selectedDevotional.titleHi || selectedDevotional.title
                : selectedDevotional.title}
            </h3>

            <p className="text-base leading-relaxed text-stone-900 bg-amber-50/60 p-4 rounded-xl border border-amber-200/80">
              {selectedDevotional.sutraText}
            </p>

            <div className="space-y-2 text-sm">
              <p className="text-stone-600 italic">
                {selectedDevotional.transliteration}
              </p>
              <p className="text-stone-800 leading-relaxed">
                {isHi
                  ? selectedDevotional.meaningHi || selectedDevotional.meaning
                  : selectedDevotional.meaning}
              </p>
            </div>

            <div className="pt-2 border-t border-amber-100 text-xs text-stone-500">
              {isHi
                ? selectedDevotional.tithiNoteHi || selectedDevotional.tithiNote
                : selectedDevotional.tithiNote}
            </div>
          </div>

          <div className="space-y-2">
            {devotionals.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedDevotional(item)}
                className={`w-full text-left px-4 py-3 rounded-xl border transition-colors flex items-center justify-between ${
                  selectedDevotional.id === item.id
                    ? 'bg-amber-50/80 border-amber-500 text-stone-900'
                    : 'marble-card border-amber-200/80 text-stone-700 hover:bg-amber-50/40'
                }`}
              >
                <span className="font-medium text-sm truncate">
                  {isHi ? item.titleHi || item.title : item.title}
                </span>
                <span className="text-xs text-amber-800 shrink-0 ml-2">
                  {isHi ? item.categoryHi || item.category : item.category}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Real-Time WebSocket Community Chat */}
        <div className="lg:col-span-7 marble-card border border-amber-200 rounded-2xl flex flex-col h-[560px]">
          <div className="p-4 border-b border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-amber-700" />
              <h3 className="font-display text-lg font-semibold text-stone-900">
                {t.community.chatTitle}
              </h3>
              <span className="text-xs text-stone-500">
                · {wsConnected ? t.community.liveStatus : t.community.reconnecting}
              </span>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              {CHANNELS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveChannel(ch.id)}
                  className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    activeChannel === ch.id
                      ? 'bg-[#FACC15] text-stone-950 border border-amber-400'
                      : 'text-stone-600 hover:bg-amber-50'
                  }`}
                >
                  {ch.label}
                </button>
              ))}
            </div>
          </div>

          <div className="px-4 py-2 bg-amber-50/60 border-b border-amber-100 text-xs text-stone-600">
            {CHANNELS.find((c) => c.id === activeChannel)?.desc}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {channelMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-sm text-stone-500 px-6">
                <p className="font-medium text-stone-700">
                  Jai Jinendra! Start the conversation in{' '}
                  {CHANNELS.find((c) => c.id === activeChannel)?.label}.
                </p>
                <p className="text-xs mt-1">
                  Messages sync in real time over WebSockets across all online Sangha members.
                </p>
              </div>
            ) : (
              channelMessages.map((m) => {
                const isMine = userUid && m.authorUid === userUid;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${
                      isMine ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="text-[11px] text-stone-500 mb-1 px-1">
                      {m.authorName} ·{' '}
                      <span className="font-mono tabular-nums">
                        {new Date(m.createdAtMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <div
                      className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        isMine
                          ? 'bg-[#FEF08A] text-stone-950 border border-amber-300'
                          : 'bg-white border border-amber-200 text-stone-900'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={(e) => void handleSendMessage(e)}
            className="p-3 border-t border-amber-200/80 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={
                userUid
                  ? t.community.chatPlaceholder
                  : t.community.signInPlaceholder
              }
              className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/30"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[42px] shrink-0"
            >
              <Send className="w-4 h-4" />
              {t.community.send}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
