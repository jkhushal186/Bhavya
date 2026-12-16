import React, { useEffect, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Plus,
  Search,
  Star,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { APP_IMAGES } from '../data/devotionals';
import {
  INDIAN_STATES,
  type AppLanguage,
  type FoodKind,
  type FoodSpot,
  type JainTradition,
} from '../types/bhavya';
import { getTraditionTerms, UI_COPY } from '../data/localization';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';
import { uploadImageFile } from './TemplesView';

interface Props {
  communityFoodSpots: FoodSpot[];
  tradition: JainTradition;
  language: AppLanguage;
  userUid: string | null;
  userEmailVerified: boolean;
  onRequireAuth: () => void;
}

export const FoodFinderView: React.FC<Props> = ({
  communityFoodSpots,
  tradition,
  language,
  userUid,
  userEmailVerified,
  onRequireAuth,
}) => {
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const placesLib = useMapsLibrary('places');
  const [cityQuery, setCityQuery] = useState('Ahmedabad');
  const [onlySodhAhar, setOnlySodhAhar] = useState(false);
  const [onlyChauvihar, setOnlyChauvihar] = useState(false);
  const [googleRestaurants, setGoogleRestaurants] = useState<FoodSpot[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<FoodSpot | null>(null);
  const [showAddSpot, setShowAddSpot] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add Sodh Ahar form state
  const [name, setName] = useState('');
  const [kind, setKind] = useState<FoodKind>('Sodh Ahar Kitchen');
  const [state, setState] = useState('Gujarat');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: 23.0225,
    lng: 72.5714,
  });
  const [sodhAharCertified, setSodhAharCertified] = useState(true);
  const [noRootVeg, setNoRootVeg] = useState(true);
  const [chauviharAvailable, setChauviharAvailable] = useState(true);
  const [timings, setTimings] = useState('10:30 AM – 2:00 PM · 4:30 PM – 6:15 PM');
  const [priceRange, setPriceRange] = useState('₹120 – ₹250');
  const [contactPhone, setContactPhone] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);

  const lastQueryRef = useRef<string | null>(null);

  useEffect(() => {
    if (!placesLib) return;
    const cleanCity = cityQuery.trim() || 'India';
    const textQuery = `pure vegetarian Jain restaurant in ${cleanCity}`;
    if (lastQueryRef.current === textQuery) return;
    lastQueryRef.current = textQuery;

    let cancelled = false;
    placesLib.Place.searchByText({
      textQuery,
      fields: [
        'id',
        'displayName',
        'formattedAddress',
        'location',
        'rating',
        'photos',
      ],
      maxResultCount: 10,
      region: 'in',
    })
      .then((res) => {
        if (cancelled) return;
        const mapped: FoodSpot[] = (res.places || [])
          .filter((p) => p.location)
          .map((p) => {
            const loc = p.location!;
            const lat =
              typeof loc.lat === 'function'
                ? loc.lat()
                : (loc.lat as unknown as number);
            const lng =
              typeof loc.lng === 'function'
                ? loc.lng()
                : (loc.lng as unknown as number);
            return {
              id: `gpf_${p.id}`,
              name: p.displayName || 'Pure Veg Restaurant',
              kind: 'Pure Veg Restaurant',
              state: cleanCity,
              city: cleanCity,
              address: p.formattedAddress || cleanCity,
              lat,
              lng,
              sodhAharCertified: false,
              noRootVeg: true,
              chauviharAvailable: false,
              timings: 'Check local restaurant hours',
              priceRange: 'Varies',
              contactPhone: '',
              photoUrl:
                p.photos && p.photos.length > 0
                  ? p.photos[0].getURI({ maxWidth: 640 })
                  : APP_IMAGES.sodhAhar,
              avgRating: typeof p.rating === 'number' ? p.rating : 0,
              source: 'google_places',
            };
          });
        setGoogleRestaurants(mapped);
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('429') ||
          msg.includes('OVER_QUERY_LIMIT')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Food Places search error:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, cityQuery]);

  const mergedSpots = [
    ...communityFoodSpots.filter(
      (s) =>
        (!cityQuery.trim() ||
          s.city.toLowerCase().includes(cityQuery.toLowerCase()) ||
          s.state.toLowerCase().includes(cityQuery.toLowerCase())) &&
        (!onlySodhAhar || s.sodhAharCertified) &&
        (!onlyChauvihar || s.chauviharAvailable)
    ),
    ...googleRestaurants.filter(
      (s) =>
        (!onlySodhAhar || s.sodhAharCertified) &&
        (!onlyChauvihar || s.chauviharAvailable)
    ),
  ];

  const activeSpot = selectedSpot || mergedSpots[0] || null;

  const handleAddSpot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!name.trim() || !city.trim() || !address.trim()) return;

    setSaving(true);
    setFeedback(null);
    const id = `food_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    try {
      let photoUrl = APP_IMAGES.sodhAhar;
      if (photoFile) {
        photoUrl = await uploadImageFile(photoFile);
      }

      const payload = {
        id,
        name: name.trim().slice(0, 140),
        kind,
        state,
        city: city.trim().slice(0, 80),
        address: address.trim().slice(0, 240),
        lat: coords.lat,
        lng: coords.lng,
        sodhAharCertified,
        noRootVeg,
        chauviharAvailable,
        timings: timings.trim().slice(0, 120),
        priceRange: priceRange.trim().slice(0, 40),
        contactPhone: contactPhone.trim().slice(0, 30),
        photoUrl,
        avgRating: 5,
        visibility: 'public',
        createdByUid: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'foodSpots', id), payload);
      setShowAddSpot(false);
      setName('');
      setAddress('');
      setContactPhone('');
      setPhotoFile(null);
      setFeedback('Sodh Ahar / Jain dining listing added to the directory.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `foodSpots/${id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-amber-200/80 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-amber-800">
            {terms.traditionName} · {t.food.eyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            {terms.foodNoun}
          </h2>
          <p className="text-sm text-stone-600 max-w-2xl">
            {terms.foodDesc}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!userUid) {
              onRequireAuth();
              return;
            }
            setShowAddSpot(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[42px] whitespace-nowrap shrink-0 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          {t.food.addKitchen}
        </button>
      </div>

      {feedback && (
        <div className="flex items-center justify-between px-4 py-3 text-sm bg-amber-50 border border-amber-200 rounded-xl text-stone-800">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4 text-stone-500" />
          </button>
        </div>
      )}

      {/* Search & Dietary Toggles */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder={t.food.cityPlaceholder}
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/30"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setOnlySodhAhar((v) => !v)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors min-h-[40px] ${
              onlySodhAhar
                ? 'bg-[#FACC15] text-stone-950 border-amber-400'
                : 'bg-white text-stone-700 border-amber-200 hover:bg-amber-50'
            }`}
          >
            {t.food.onlySodh}
          </button>
          <button
            type="button"
            onClick={() => setOnlyChauvihar((v) => !v)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors min-h-[40px] ${
              onlyChauvihar
                ? 'bg-stone-900 text-amber-300 border-stone-900'
                : 'bg-white text-stone-700 border-amber-200 hover:bg-amber-50'
            }`}
          >
            {t.food.onlyChauvihar}
          </button>
        </div>
      </div>

      {/* Map + Listings Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-3 max-h-[560px] overflow-y-auto pr-1">
          {mergedSpots.length === 0 ? (
            <div className="marble-card border border-amber-200 rounded-2xl p-6 text-center space-y-3">
              <Utensils className="w-7 h-7 text-amber-600 mx-auto" />
              <p className="text-sm text-stone-600">
                No Sodh Ahar providers matched that filter yet. Providers can add their kitchen directly.
              </p>
            </div>
          ) : (
            mergedSpots.map((spot) => (
              <button
                key={spot.id}
                type="button"
                onClick={() => setSelectedSpot(spot)}
                className={`w-full text-left p-4 rounded-2xl border transition-colors flex gap-3.5 ${
                  activeSpot?.id === spot.id
                    ? 'bg-amber-50/70 border-amber-500 ring-1 ring-amber-400/40'
                    : 'marble-card border-amber-200/80 hover:border-amber-300'
                }`}
              >
                <img
                  src={spot.photoUrl || APP_IMAGES.sodhAhar}
                  alt={spot.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-cover rounded-xl shrink-0 bg-amber-50"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-stone-500">
                    <span className="font-semibold text-amber-800">
                      {spot.kind}
                    </span>
                    {spot.sodhAharCertified && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 font-medium">
                          Sodh Ahar
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="font-display text-base font-semibold text-stone-900 truncate">
                    {spot.name}
                  </h3>
                  <p className="text-xs text-stone-600 line-clamp-2">
                    {spot.address}
                  </p>
                  <div className="flex items-center gap-3 text-xs text-stone-500 pt-0.5 tabular-nums">
                    <span className="inline-flex items-center gap-1 text-stone-700">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                      {spot.avgRating > 0 ? spot.avgRating.toFixed(1) : 'New'}
                    </span>
                    {spot.chauviharAvailable && <span>Chauvihar</span>}
                    {spot.noRootVeg && <span>No Root Veg</span>}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="h-[380px] rounded-2xl overflow-hidden border border-amber-200 bg-amber-50/40">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              center={
                activeSpot
                  ? { lat: activeSpot.lat, lng: activeSpot.lng }
                  : { lat: 23.0225, lng: 72.5714 }
              }
              zoom={activeSpot ? 12 : 6}
              gestureHandling="greedy"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {mergedSpots.map((spot) => (
                <AdvancedMarker
                  key={spot.id}
                  position={{ lat: spot.lat, lng: spot.lng }}
                  onClick={() => setSelectedSpot(spot)}
                  title={spot.name}
                >
                  <Pin
                    background={
                      activeSpot?.id === spot.id
                        ? '#EAB308'
                        : spot.sodhAharCertified
                          ? '#0F766E'
                          : '#44403C'
                    }
                    borderColor="#FFFFFF"
                    glyphColor={activeSpot?.id === spot.id ? '#1C1917' : '#FFFFFF'}
                  />
                </AdvancedMarker>
              ))}
            </GoogleMap>
          </div>

          {activeSpot && (
            <div className="marble-card border border-amber-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-amber-800 font-semibold">
                    {activeSpot.kind} · {activeSpot.city}
                  </div>
                  <h3 className="font-display text-xl font-semibold text-stone-900">
                    {activeSpot.name}
                  </h3>
                </div>
                {activeSpot.sodhAharCertified && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    Sodh Ahar Verified
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-stone-600">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>{activeSpot.address}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>{activeSpot.timings}</span>
                </div>
                {activeSpot.contactPhone && (
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <Phone className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>{activeSpot.contactPhone}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add Sodh Ahar Modal */}
      {showAddSpot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg marble-card rounded-2xl border border-amber-200 p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                Add Sodh Ahar Kitchen or Pure Veg Spot
              </h3>
              <button
                type="button"
                onClick={() => setShowAddSpot(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleAddSpot(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Search Address on Google Places
                </label>
                <PlaceAutocompleteInput
                  placeholder="Enter street, area, or market..."
                  onSelect={(p) => {
                    setAddress(p.address);
                    setCoords({ lat: p.lat, lng: p.lng });
                    if (!city) setCity(p.name);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Kitchen / Bhojanalaya / Restaurant Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="E.g. Shri Navkar Sodh Ahar Bhojanalaya"
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Provider Type
                  </label>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as FoodKind)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
                  >
                    <option value="Sodh Ahar Kitchen">Sodh Ahar Kitchen</option>
                    <option value="Jain Bhojanalaya">Jain Bhojanalaya</option>
                    <option value="Pure Veg Restaurant">Pure Veg Restaurant</option>
                    <option value="Tiffin Seva">Tiffin Seva</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    State
                  </label>
                  <select
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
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
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Full Address
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Meal Timings
                  </label>
                  <input
                    type="text"
                    required
                    value={timings}
                    onChange={(e) => setTimings(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Thali / Price Range
                  </label>
                  <input
                    type="text"
                    required
                    value={priceRange}
                    onChange={(e) => setPriceRange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1 text-xs text-stone-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sodhAharCertified}
                    onChange={(e) => setSodhAharCertified(e.target.checked)}
                  />
                  Prepared following strict Sodh Ahar (boiled water, fresh daily spices, clean kitchen)
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noRootVeg}
                    onChange={(e) => setNoRootVeg(e.target.checked)}
                  />
                  100% Free of onion, garlic, potato, and root vegetables
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chauviharAvailable}
                    onChange={(e) => setChauviharAvailable(e.target.checked)}
                  />
                  Evening dinner served before sunset (Chauvihar friendly)
                </label>
              </div>

              <div>
                <label className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-amber-300 bg-amber-50/40 rounded-xl cursor-pointer hover:bg-amber-50 text-xs text-stone-700">
                  <Upload className="w-4 h-4 text-amber-800" />
                  <span>
                    {photoFile ? photoFile.name : 'Upload kitchen or thali photo'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      setPhotoFile(e.target.files?.[0] || null)
                    }
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSpot(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-amber-200 rounded-xl hover:bg-amber-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] disabled:opacity-50"
                >
                  {saving ? 'Adding...' : 'Publish Food Spot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
