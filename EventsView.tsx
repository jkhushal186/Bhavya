import React, { useState } from 'react';
import {
  Calendar,
  Check,
  HeartHandshake,
  MapPin,
  Plus,
  Radio,
  Users,
  X,
} from 'lucide-react';
import {
  doc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  INDIAN_STATES,
  type AppLanguage,
  type EventCategory,
  type JainEvent,
  type JainTradition,
  type SevaRecipient,
} from '../types/bhavya';
import { getTraditionTerms, UI_COPY } from '../data/localization';

interface Props {
  events: JainEvent[];
  sevaRecipients?: SevaRecipient[];
  tradition: JainTradition;
  language: AppLanguage;
  userUid: string | null;
  userEmailVerified: boolean;
  onRequireAuth: () => void;
  onDonateEvent: (ev: JainEvent, linkedRecipient?: SevaRecipient) => void;
  onBroadcastEvent: (ev: Partial<JainEvent>) => void;
}

export const EventsView: React.FC<Props> = ({
  events,
  sevaRecipients = [],
  tradition,
  language,
  userUid,
  userEmailVerified,
  onRequireAuth,
  onDonateEvent,
  onBroadcastEvent,
}) => {
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const [selectedState, setSelectedState] = useState<string>('All States');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [rsvpedIds, setRsvpedIds] = useState<Record<string, boolean>>({});
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<EventCategory>('Pravachan');
  const [state, setState] = useState('Gujarat');
  const [city, setCity] = useState('');
  const [venue, setVenue] = useState('');
  const [startDate, setStartDate] = useState('2026-12-20');
  const [endDate, setEndDate] = useState('2026-12-20');
  const [organizer, setOrganizer] = useState('');
  const [description, setDescription] = useState('');
  const [isLiveNow, setIsLiveNow] = useState(false);

  const categories: Array<'All' | EventCategory> = [
    'All',
    'Pravachan',
    'Panch Kalyanak',
    'Yatra',
    'Chaturmas',
    'Puja & Bhakti',
    'Seva',
  ];

  const filtered = events.filter(
    (ev) =>
      (selectedState === 'All States' || ev.state === selectedState) &&
      (selectedCategory === 'All' || ev.category === selectedCategory)
  );

  const handleRsvp = async (ev: JainEvent) => {
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (rsvpedIds[ev.id]) return;

    setRsvpedIds((prev) => ({ ...prev, [ev.id]: true }));
    try {
      await updateDoc(doc(db, 'events', ev.id), {
        rsvpCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setRsvpedIds((prev) => ({ ...prev, [ev.id]: false }));
      handleFirestoreError(err, OperationType.UPDATE, `events/${ev.id}`);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!title.trim() || !city.trim() || !venue.trim() || !organizer.trim()) {
      return;
    }

    setSaving(true);
    const id = `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      const payload = {
        id,
        title: title.trim().slice(0, 140),
        category,
        state,
        city: city.trim().slice(0, 80),
        venue: venue.trim().slice(0, 160),
        startDate,
        endDate,
        organizer: organizer.trim().slice(0, 120),
        description: (
          description.trim() || 'Community Sangha gathering and devotional program.'
        ).slice(0, 600),
        rsvpCount: 1,
        isLiveNow,
        visibility: 'public',
        createdByUid: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'events', id), payload);
      onBroadcastEvent({
        id,
        title: payload.title,
        state: payload.state,
        city: payload.city,
      });
      setShowCreateModal(false);
      setTitle('');
      setCity('');
      setVenue('');
      setOrganizer('');
      setDescription('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `events/${id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-amber-200/80 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-amber-800">
            {terms.traditionName} · {t.events.eyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            {t.events.title}
          </h2>
          <p className="text-sm text-stone-600 max-w-2xl">
            {terms.eventFocus}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!userUid) {
              onRequireAuth();
              return;
            }
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[42px] whitespace-nowrap shrink-0 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          {t.events.announceEvent}
        </button>
      </div>

      {/* State & Category Filters */}
      <div className="space-y-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {INDIAN_STATES.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setSelectedState(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                selectedState === st
                  ? 'bg-stone-900 text-[#FEF08A]'
                  : 'bg-white border border-amber-200/80 text-stone-700 hover:bg-yellow-50'
              }`}
            >
              {st === 'All States' ? t.common.allStates : st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-[#FEF08A] text-stone-950 border border-amber-400'
                  : 'text-stone-600 hover:text-stone-900 hover:bg-yellow-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Events List — Each card sits beside a prominent Donate to Event panel */}
      {filtered.length === 0 ? (
        <div className="marble-card border border-amber-200/80 rounded-2xl p-10 text-center space-y-3 shadow-xs">
          <Calendar className="w-8 h-8 text-amber-700 mx-auto" />
          <h3 className="font-display text-lg font-semibold text-stone-900">
            {t.events.emptyTitle}
          </h3>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            {t.events.emptyBody}
          </p>
          <button
            type="button"
            onClick={() => {
              if (!userUid) {
                onRequireAuth();
                return;
              }
              setShowCreateModal(true);
            }}
            className="px-4 py-2.5 text-xs font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308]"
          >
            {t.events.announceEvent}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((ev) => {
            const linkedRecipient = sevaRecipients.find(
              (r) =>
                r.ownerUid === ev.createdByUid ||
                r.name.toLowerCase().includes(ev.title.toLowerCase()) ||
                r.name.toLowerCase().includes(ev.organizer.toLowerCase())
            );

            return (
              <article
                key={ev.id}
                className="marble-card border border-amber-200/90 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
                {/* Left: Event Information */}
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-stone-600">
                    <span className="font-semibold text-amber-800">
                      {ev.state} · {ev.category}
                    </span>
                    {ev.isLiveNow && (
                      <span className="inline-flex items-center gap-1 font-bold text-red-700">
                        <Radio className="w-3.5 h-3.5" />
                        {t.events.liveNow}
                      </span>
                    )}
                    {linkedRecipient && (
                      <span className="text-xs font-mono text-amber-800 bg-yellow-100 border border-amber-300 px-2 py-0.5 rounded-md">
                        UPI: {linkedRecipient.upiId}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display text-xl sm:text-2xl font-semibold text-stone-900">
                    {ev.title}
                  </h3>

                  <p className="text-sm text-stone-700 leading-relaxed max-w-3xl">
                    {ev.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-stone-600">
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      {ev.startDate}
                      {ev.endDate !== ev.startDate ? ` → ${ev.endDate}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      {ev.venue}, {ev.city}
                    </span>
                    <span className="text-stone-500">
                      {language === 'hi' ? 'आयोजक:' : 'Hosted by'} {ev.organizer}
                    </span>
                  </div>
                </div>

                {/* Right (Next to Event): Direct Donate to Event + RSVP Action Panel */}
                <div className="shrink-0 flex flex-row md:flex-col items-stretch justify-end gap-2.5 md:w-56 md:border-l md:border-amber-200/80 md:pl-5">
                  <button
                    type="button"
                    onClick={() => onDonateEvent(ev, linkedRecipient)}
                    className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-3 text-xs sm:text-sm font-bold bg-[#FACC15] text-stone-950 border border-amber-400 hover:bg-[#EAB308] rounded-xl transition-colors min-h-[44px] shadow-xs"
                  >
                    <HeartHandshake className="w-4 h-4 shrink-0" />
                    <span>{t.events.donateToEvent}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleRsvp(ev)}
                    disabled={!!rsvpedIds[ev.id]}
                    className={`flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl border transition-colors min-h-[40px] ${
                      rsvpedIds[ev.id]
                        ? 'bg-stone-900 text-[#FEF08A] border-stone-900'
                        : 'bg-white text-stone-800 border-amber-200 hover:bg-yellow-50'
                    }`}
                  >
                    {rsvpedIds[ev.id] ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Users className="w-3.5 h-3.5 text-amber-700" />
                    )}
                    <span className="tabular-nums">
                      {rsvpedIds[ev.id] ? t.events.rsvped : t.events.rsvp} (
                      {ev.rsvpCount})
                    </span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Announce Event Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg marble-card rounded-2xl border border-amber-200 p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                {t.events.announceEvent}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleCreateEvent(e)}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="E.g. Shri Shatrunjaya Chaitya Paripati Yatra"
                  className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as EventCategory)
                    }
                    className="w-full px-3 py-2 text-sm border border-amber-200 rounded-xl bg-white"
                  >
                    <option value="Pravachan">Pravachan</option>
                    <option value="Panch Kalyanak">Panch Kalyanak</option>
                    <option value="Yatra">Yatra</option>
                    <option value="Chaturmas">Chaturmas</option>
                    <option value="Puja & Bhakti">Puja &amp; Bhakti</option>
                    <option value="Seva">Seva</option>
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Organizer / Sangh
                  </label>
                  <input
                    type="text"
                    required
                    value={organizer}
                    onChange={(e) => setOrganizer(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Venue / Upashray / Derasar
                </label>
                <input
                  type="text"
                  required
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Schedule &amp; Details
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-amber-200 rounded-xl"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isLiveNow}
                  onChange={(e) => setIsLiveNow(e.target.checked)}
                />
                Mark as Happening Now (real-time alert)
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-amber-200 rounded-xl"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] disabled:opacity-50"
                >
                  {saving ? t.common.saving : 'Publish Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
