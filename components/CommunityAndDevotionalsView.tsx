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
  'Rishabhanatha (Adinath)', 'Ajitanatha', 'Sambhavnath', 'Abhinandannath',
  'Sumatinath', 'Padmaprabha', 'Suparshvanath', 'Chandraprabha',
  'Pushpadanta (Suvidhinath)', 'Sheetalnath', 'Sh्रेyansnath', 'Vasupujya',
  'Vimalnath', 'Anantnath', 'Dharmanath', 'Shantinath',
  'Kunthunath', 'Aranath', 'Mallinath', 'Munisuvratnath',
  'Naminath', 'Neminath', 'Parshvanath', 'Mahavira'
];

const BHAKTI_CATEGORIES = [
  { id: 'all', en: 'All', hi: 'सभी' },
  { id: 'bhajan', en: 'Bhajan', hi: 'भजन' },
  { id: 'aarti', en: 'Aarti & Stuti', hi: 'आरती व स्तुति' },
  { id: 'puja', en: 'Puja / Vidhan', hi: 'पूजा / विधान' },
  { id: 'paath', en: 'Paath / Stotra', hi: 'पाठ / स्तोत्र' },
  { id: 'sutra', en: 'Sutra / Pratikraman', hi: 'सूत्र / प्रतिक्रमण' },
  { id: 'stavan', en: 'Stavan / Stotra', hi: 'स्तवन / स्तोत्र' },
];

const BHAKTI_SOURCES = {
  digambar: {
    title: 'Digambar Bhakti & Poojan',
    description: 'A dedicated Digambar collection with bhakti, aarti, stuti, poojan, vidhan, gatha paath and audio shastra.',
    main: 'https://vitragelibrary.org/',
    audio: 'https://jainism.info/sutras',
    lyrics: 'https://jainbhakti.com/',
    label: 'Vitrag e-Library · 1,300+ audio entries',
  },
  shwetambar: {
    title: 'Shwetambar Sutra & Bhakti',
    description: 'Sutra recitations, Pratikraman, stotras, puja and aarti recordings, with source-provided playback.',
    main: 'https://www.jainism.info/public/sutras',
    audio: 'https://jainism.info/sutras',
    lyrics: 'https://jainbhakti.com/',
    label: 'Jainism.info · 119 recordings',
  },
};

const BhaktiLibrary: React.FC<{ tradition: JainTradition; language: AppLanguage }> = ({ tradition, language }) => {
  const [activeTradition, setActiveTradition] = useState<'digambar' | 'shwetambar'>(tradition === 'shwetambar' ? 'shwetambar' : 'digambar');
  const [category, setCategory] = useState('all');
  const [tirthankar, setTirthankar] = useState('all');
  const [showPlayer, setShowPlayer] = useState(true);
  const [showLyrics, setShowLyrics] = useState(false);
  const isHi = language === 'hi';
  const source = BHAKTI_SOURCES[activeTradition];
  const filteredCategories = BHAKTI_CATEGORIES.filter((item) => category === 'all' || item.id === category);

  return (
    <section className="space-y-5 rounded-3xl border border-amber-200 bg-gradient-to-br from-[#fffdf7] to-[#fbf3df] p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-800">BHAVYA · DEVOTIONAL LIBRARY</p>
          <h3 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-stone-900">{isHi ? 'भक्ति, पूजा एवं पाठ संग्रह' : 'Bhakti, Puja & Paath'}</h3>
          <p className="mt-1 max-w-2xl text-sm text-stone-600">{isHi ? 'संप्रदाय के अनुसार भजन, आरती, पूजा, स्तोत्र और जिनवाणी सुनें व पढ़ें।' : 'Explore bhajans, aartis, puja, stotras and Jain scripture recitations, organised by tradition.'}</p>
        </div>
        <span className="rounded-full border border-amber-300 bg-white/80 px-3 py-1.5 text-xs font-semibold text-amber-900">{source.label}</span>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/70 p-1.5 sm:max-w-md">
        <button type="button" onClick={() => { setActiveTradition('digambar'); setShowPlayer(false); }} className={`rounded-xl px-3 py-3 text-sm font-bold transition ${activeTradition === 'digambar' ? 'bg-stone-900 text-amber-100 shadow' : 'text-stone-600 hover:bg-amber-50'}`}>दिगम्बर · Digambar</button>
        <button type="button" onClick={() => { setActiveTradition('shwetambar'); setShowPlayer(false); }} className={`rounded-xl px-3 py-3 text-sm font-bold transition ${activeTradition === 'shwetambar' ? 'bg-stone-900 text-amber-100 shadow' : 'text-stone-600 hover:bg-amber-50'}`}>श्वेताम्बर · Shwetambar</button>
      </div>

      <div className="flex flex-wrap gap-2">
        {BHAKTI_CATEGORIES.map((item) => (
          <button key={item.id} type="button" onClick={() => setCategory(item.id)} className={`rounded-full border px-3 py-2 text-xs font-semibold transition ${category === item.id ? 'border-amber-700 bg-amber-700 text-white' : 'border-amber-200 bg-white text-stone-700 hover:bg-amber-50'}`}>
            {isHi ? item.hi : item.en}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="rounded-2xl border border-amber-200 bg-white/85 p-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-amber-700" />
            <h4 className="font-display text-lg font-semibold text-stone-900">{source.title}</h4>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-stone-600">{source.description}</p>
          <div className="mt-4 grid gap-2">
            <button type="button" onClick={() => setShowPlayer(true)} className="flex w-full items-center justify-between rounded-xl bg-amber-50 px-3 py-3 text-left text-sm font-semibold text-stone-900 hover:bg-amber-100">
              <span>♫ {isHi ? 'BHAVYA में ऑडियो सुनें' : 'Listen to audio inside BHAVYA'}</span><span>▶</span>
            </button>
            <button type="button" onClick={() => setShowLyrics((v) => !v)} className="flex w-full items-center justify-between rounded-xl border border-amber-200 px-3 py-3 text-left text-sm font-semibold text-stone-800 hover:bg-amber-50">
              <span>▤ {isHi ? 'BHAVYA में गीत व स्तुति के बोल' : 'Lyrics & devotional texts inside BHAVYA'}</span><span>{showLyrics ? '−' : '+'}</span>
            </button>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-stone-500">{isHi ? 'ऑडियो और बोल मूल स्रोत पर उपलब्ध हैं। प्ले, पॉज़ और म्यूट नियंत्रण स्रोत के अपने प्लेयर में मिलेंगे।' : 'Audio and lyrics remain hosted by their original publishers. Use the source player for play, pause and mute controls.'}</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white/85 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h4 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'तीर्थंकर अनुसार पाठ' : 'Paath by Tirthankar'}</h4>
            <select value={tirthankar} onChange={(e) => setTirthankar(e.target.value)} className="max-w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-stone-800">
              <option value="all">{isHi ? 'सभी 24 तीर्थंकर' : 'All 24 Tirthankars'}</option>
              {TIRTHANKARS.map((name, index) => <option key={name} value={name}>{index + 1}. {name}</option>)}
            </select>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {TIRTHANKARS.filter((name) => tirthankar === 'all' || tirthankar === name).map((name, index) => (
              <a key={name} href={activeTradition === 'digambar' ? source.main : source.audio} target="_blank" rel="noreferrer" className="rounded-xl border border-amber-100 bg-[#fffdf8] p-2.5 text-xs font-medium text-stone-700 hover:border-amber-400 hover:bg-amber-50">
                <span className="block text-[10px] text-amber-700">{TIRTHANKARS.indexOf(name) + 1} / 24</span>{name}
                <span className="mt-1 block text-[10px] text-stone-500">{isHi ? 'पाठ व स्तुति खोजें ↗' : 'Find paath & stuti ↗'}</span>
              </a>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-white/80 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="font-display text-lg font-semibold text-stone-900">{isHi ? 'सुनें — मूल ऑडियो प्लेयर' : 'Listen — source audio player'}</h4>
            <p className="text-xs text-stone-500">{isHi ? 'प्ले / पॉज़ / म्यूट नियंत्रण रिकॉर्डिंग के साथ उपलब्ध हैं।' : 'Play, pause and mute controls are provided by the recording player.'}</p>
          </div>
          <button type="button" onClick={() => setShowPlayer((v) => !v)} className="rounded-xl bg-stone-900 px-4 py-2.5 text-xs font-bold text-amber-100 hover:bg-stone-700">{showPlayer ? (isHi ? 'प्लेयर बंद करें' : 'Hide player') : (isHi ? 'प्लेयर खोलें' : 'Open player')}</button>
        </div>
        {showPlayer && <div className="mt-3 overflow-hidden rounded-xl border border-amber-100 bg-stone-50">
          <iframe title={source.title + ' audio library'} src={source.audio} className="h-[650px] w-full" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" />
        </div>}
        {showLyrics && <div className="mt-3 overflow-hidden rounded-xl border border-amber-100 bg-stone-50">
          <iframe title="Jain devotional lyrics library" src={source.lyrics} className="h-[650px] w-full" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
        </div>}
      </div>
      <p className="text-[10px] leading-relaxed text-stone-500">Content and recordings are provided by third-party Jain libraries. BHAVYA does not rehost audio or claim ownership; availability and playback depend on the original publisher.</p>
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
