import React, { useEffect, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Camera,
  HeartHandshake,
  MapPin,
  Plus,
  Search,
  Star,
  Upload,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { APP_IMAGES } from '../data/devotionals';
import {
  INDIAN_STATES,
  type AppLanguage,
  type JainTradition,
  type TemplePhoto,
  type TempleRating,
  type TempleRecord,
  type TempleSect,
} from '../types/bhavya';
import { getTraditionTerms, UI_COPY } from '../data/localization';
import {
  PlaceAutocompleteInput,
  type SelectedPlaceResult,
} from './PlaceAutocompleteInput';

interface Props {
  communityTemples: TempleRecord[];
  tradition: JainTradition;
  language: AppLanguage;
  userUid: string | null;
  userName: string;
  userEmailVerified: boolean;
  onRequireAuth: () => void;
  onDonateTemple: (temple: TempleRecord) => void;
}

export async function uploadImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const resp = await fetch('/api/uploads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl }),
  });
  const json = (await resp.json()) as { imageUrl?: string; error?: string };
  if (!resp.ok || !json.imageUrl) {
    throw new Error(json.error || 'Image upload failed');
  }
  return json.imageUrl;
}

export const TemplesView: React.FC<Props> = ({
  communityTemples,
  tradition,
  language,
  userUid,
  userName,
  userEmailVerified,
  onRequireAuth,
  onDonateTemple,
}) => {
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const placesLib = useMapsLibrary('places');
  const [searchTerm, setSearchTerm] = useState('');
  const [stateFilter, setStateFilter] = useState('Gujarat');
  const [googleTemples, setGoogleTemples] = useState<TempleRecord[]>([]);
  const [placesLoading, setPlacesLoading] = useState(false);
  const [selectedTemple, setSelectedTemple] = useState<TempleRecord | null>(
    null
  );
  const [ratings, setRatings] = useState<TempleRating[]>([]);
  const [photos, setPhotos] = useState<TemplePhoto[]>([]);
  const [showAddTemple, setShowAddTemple] = useState(false);

  // Add Temple form
  const [newName, setNewName] = useState('');
  const [newSect, setNewSect] = useState<TempleSect>(
    tradition === 'Digambar' ? 'Digambar' : 'Shwetambar'
  );
  const [newCity, setNewCity] = useState('');
  const [newState, setNewState] = useState('Gujarat');
  const [newAddress, setNewAddress] = useState('');
  const [newTimings, setNewTimings] = useState('6:00 AM – 8:30 PM');
  const [newDesc, setNewDesc] = useState('');
  const [newCoords, setNewCoords] = useState<{ lat: number; lng: number }>({
    lat: 21.5222,
    lng: 71.8277,
  });
  const [newPlaceId, setNewPlaceId] = useState('');
  const [newPhotoFile, setNewPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  // Rating & photo upload for selected community temple
  const [myStars, setMyStars] = useState(5);
  const [myComment, setMyComment] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const lastSearchKeyRef = useRef<string | null>(null);

  // Query live Jain Temples via Google Maps Places API (New) tailored by tradition
  useEffect(() => {
    if (!placesLib) return;
    const regionPart = stateFilter === 'All States' ? 'India' : stateFilter;
    const sectKeyword =
      tradition === 'Digambar' ? 'Digambar Jain Mandir' : 'Shwetambar Jain Temple Derasar';
    const queryStr = searchTerm.trim()
      ? `${searchTerm.trim()} ${sectKeyword} ${regionPart}`
      : `${sectKeyword} ${regionPart}`;
    if (lastSearchKeyRef.current === queryStr) return;
    lastSearchKeyRef.current = queryStr;

    let cancelled = false;
    setPlacesLoading(true);

    placesLib.Place.searchByText({
      textQuery: queryStr,
      fields: [
        'id',
        'displayName',
        'formattedAddress',
        'location',
        'rating',
        'userRatingCount',
        'photos',
      ],
      maxResultCount: 10,
      region: 'in',
    })
      .then((res) => {
        if (cancelled) return;
        const mapped: TempleRecord[] = (res.places || [])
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
            const photoUri =
              p.photos && p.photos.length > 0
                ? p.photos[0].getURI({ maxWidth: 640 })
                : APP_IMAGES.palitana;
            return {
              id: `gp_${p.id}`,
              name: p.displayName || 'Jain Temple',
              sect: 'All Jain',
              city: regionPart,
              state: regionPart,
              address: p.formattedAddress || regionPart,
              lat,
              lng,
              placeId: p.id || '',
              description: 'Discovered via Google Maps Places Directory.',
              timings: 'Check local Darshan timings',
              photoUrl: photoUri,
              avgRating: typeof p.rating === 'number' ? p.rating : 0,
              ratingCount:
                typeof p.userRatingCount === 'number' ? p.userRatingCount : 0,
              verified: true,
              source: 'google_places',
            };
          });
        setGoogleTemples(mapped);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('429') ||
          msg.includes('OVER_QUERY_LIMIT')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Places searchByText failed:', err);
      })
      .finally(() => {
        if (!cancelled) setPlacesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, stateFilter, searchTerm, tradition]);

  const sortedCommunityTemples = [...communityTemples]
    .filter(
      (tItem) =>
        (stateFilter === 'All States' || tItem.state === stateFilter) &&
        (!searchTerm.trim() ||
          tItem.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          tItem.city.toLowerCase().includes(searchTerm.toLowerCase()))
    )
    .sort((a, b) => {
      const aMatch =
        tradition === 'Digambar'
          ? a.sect === 'Digambar'
          : a.sect === 'Shwetambar' || a.sect === 'Sthanak';
      const bMatch =
        tradition === 'Digambar'
          ? b.sect === 'Digambar'
          : b.sect === 'Shwetambar' || b.sect === 'Sthanak';
      return Number(bMatch) - Number(aMatch);
    });

  const mergedTemples = [...sortedCommunityTemples, ...googleTemples];

  const activeTemple = selectedTemple || mergedTemples[0] || null;

  // Load ratings & photos when viewing a community temple
  const activeTempleId = activeTemple?.id ?? '';
  const activeTempleSource = activeTemple?.source ?? 'google_places';

  useEffect(() => {
    if (!activeTempleId || activeTempleSource !== 'community') {
      setRatings([]);
      setPhotos([]);
      return;
    }

    let cancelled = false;
    const loadDetails = async () => {
      try {
        const ratingsSnap = await getDocs(
          query(
            collection(db, `temples/${activeTempleId}/ratings`),
            where('templeId', '==', activeTempleId),
            limit(30)
          )
        );
        const photosSnap = await getDocs(
          query(
            collection(db, `temples/${activeTempleId}/photos`),
            where('templeId', '==', activeTempleId),
            limit(30)
          )
        );
        if (cancelled) return;
        setRatings(
          ratingsSnap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                templeId: String(data.templeId),
                authorUid: String(data.authorUid),
                authorName: String(data.authorName),
                stars: Number(data.stars),
                comment: String(data.comment),
                createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
              };
            })
            .sort((a, b) => b.createdAtMs - a.createdAtMs)
        );
        setPhotos(
          photosSnap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                templeId: String(data.templeId),
                uploaderUid: String(data.uploaderUid),
                uploaderName: String(data.uploaderName),
                imageUrl: String(data.imageUrl),
                caption: String(data.caption),
                createdAtMs: data.createdAt?.toMillis?.() ?? Date.now(),
              };
            })
            .sort((a, b) => b.createdAtMs - a.createdAtMs)
        );
      } catch (err) {
        console.error('Error loading temple details:', err);
      }
    };
    void loadDetails();

    return () => {
      cancelled = true;
    };
  }, [activeTempleId, activeTempleSource]);

  const handleAddTemple = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!newName.trim() || !newAddress.trim() || !newCity.trim()) {
      setFeedback('Please enter temple name, city, and address.');
      return;
    }

    setSaving(true);
    setFeedback(null);
    const id = `temple_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    try {
      let uploadedUrl = APP_IMAGES.heroTemple;
      if (newPhotoFile) {
        uploadedUrl = await uploadImageFile(newPhotoFile);
      }

      const payload = {
        id,
        name: newName.trim().slice(0, 140),
        sect: newSect,
        city: newCity.trim().slice(0, 80),
        state: newState,
        address: newAddress.trim().slice(0, 240),
        lat: newCoords.lat,
        lng: newCoords.lng,
        placeId: newPlaceId.slice(0, 160),
        description: (
          newDesc.trim() || 'Community-discovered Jain Derasar / Tirth.'
        ).slice(0, 600),
        timings: newTimings.trim().slice(0, 120),
        photoUrl: uploadedUrl,
        avgRating: 0,
        ratingCount: 0,
        verified: false,
        visibility: 'public',
        createdByUid: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'temples', id), payload);
      setShowAddTemple(false);
      setNewName('');
      setNewDesc('');
      setNewPhotoFile(null);
      setFeedback('Temple added to BHAVYA community map!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `temples/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const ensureCommunityRecord = async (temple: TempleRecord): Promise<string> => {
    if (temple.source === 'community') return temple.id;
    const id = temple.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    await setDoc(doc(db, 'temples', id), {
      id,
      name: temple.name.slice(0, 140),
      sect: temple.sect,
      city: temple.city.slice(0, 80),
      state: temple.state.slice(0, 60),
      address: temple.address.slice(0, 240),
      lat: temple.lat,
      lng: temple.lng,
      placeId: temple.placeId.slice(0, 160),
      description: temple.description.slice(0, 600),
      timings: temple.timings.slice(0, 120),
      photoUrl: temple.photoUrl.slice(0, 500),
      avgRating: temple.avgRating,
      ratingCount: temple.ratingCount,
      verified: false,
      visibility: 'public',
      createdByUid: userUid!,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!activeTemple || !myComment.trim()) return;

    setSaving(true);
    try {
      const targetId = await ensureCommunityRecord(activeTemple);
      const ratingId = `rat_${Date.now().toString(36)}`;
      await setDoc(doc(db, `temples/${targetId}/ratings`, ratingId), {
        id: ratingId,
        templeId: targetId,
        authorUid: userUid,
        authorName: userName.slice(0, 80),
        stars: myStars,
        comment: myComment.trim().slice(0, 400),
        createdAt: serverTimestamp(),
      });

      const nextCount = activeTemple.ratingCount + 1;
      const nextAvg = Number(
        (
          (activeTemple.avgRating * activeTemple.ratingCount + myStars) /
          nextCount
        ).toFixed(1)
      );
      await updateDoc(doc(db, 'temples', targetId), {
        avgRating: nextAvg,
        ratingCount: nextCount,
        updatedAt: serverTimestamp(),
      });

      setRatings((prev) => [
        {
          id: ratingId,
          templeId: targetId,
          authorUid: userUid,
          authorName: userName,
          stars: myStars,
          comment: myComment.trim(),
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
      setMyComment('');
      setFeedback('Rating submitted. Thank you for helping fellow Yatris.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `temples/${activeTemple.id}/ratings`);
    } finally {
      setSaving(false);
    }
  };

  const handleUploadCommunityPhoto = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !activeTemple) return;
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }

    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const imageUrl = await uploadImageFile(file);
      const targetId = await ensureCommunityRecord(activeTemple);
      const photoId = `pho_${Date.now().toString(36)}`;
      const caption = (photoCaption.trim() || `${activeTemple.name} Darshan`).slice(
        0,
        180
      );

      await setDoc(doc(db, `temples/${targetId}/photos`, photoId), {
        id: photoId,
        templeId: targetId,
        uploaderUid: userUid,
        uploaderName: userName.slice(0, 80),
        imageUrl,
        caption,
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'temples', targetId), {
        photoUrl: imageUrl,
        updatedAt: serverTimestamp(),
      });

      setPhotos((prev) => [
        {
          id: photoId,
          templeId: targetId,
          uploaderUid: userUid,
          uploaderName: userName,
          imageUrl,
          caption,
          createdAtMs: Date.now(),
        },
        ...prev,
      ]);
      setPhotoCaption('');
      setFeedback('Temple photo uploaded and published.');
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to upload photo.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-amber-200/80 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-amber-800">
            {terms.traditionName} · {t.temples.eyebrow}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            {terms.templePlural}
          </h2>
          <p className="text-sm text-stone-600 max-w-2xl">
            {language === 'hi'
              ? `Google Maps पर ${terms.templePlural} खोजें, नए मंदिर जोड़ें, फोटो अपलोड करें और अनुभव साझा करें।`
              : `Explore ${terms.templePlural} on Google Maps, add unknown temples with photos, and share ratings.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!userUid) {
              onRequireAuth();
              return;
            }
            setShowAddTemple(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[42px] whitespace-nowrap shrink-0 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          {t.temples.addTemple}
        </button>
      </div>

      {feedback && (
        <div className="flex items-center justify-between px-4 py-3 text-sm bg-amber-50 border border-amber-200 rounded-xl text-stone-800">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-stone-500 hover:text-stone-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & State Filter */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t.temples.searchPlaceholder}
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-amber-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/30"
          />
        </div>
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="px-4 py-2.5 text-sm bg-white border border-amber-200 rounded-xl min-w-[180px]"
        >
          {INDIAN_STATES.map((st) => (
            <option key={st} value={st}>
              {st === 'All States' ? t.common.allStates : st}
            </option>
          ))}
        </select>
      </div>

      {/* Main Layout: Map + List + Selected Temple Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="h-[420px] rounded-2xl overflow-hidden border border-amber-200 bg-amber-50/40">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              center={
                activeTemple
                  ? { lat: activeTemple.lat, lng: activeTemple.lng }
                  : { lat: 22.9734, lng: 78.6569 }
              }
              zoom={activeTemple ? 11 : 5}
              gestureHandling="greedy"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {mergedTemples.map((t) => (
                <AdvancedMarker
                  key={t.id}
                  position={{ lat: t.lat, lng: t.lng }}
                  onClick={() => setSelectedTemple(t)}
                  title={t.name}
                >
                  <Pin
                    background={
                      activeTemple?.id === t.id
                        ? '#EAB308'
                        : t.source === 'community'
                          ? '#0F766E'
                          : '#44403C'
                    }
                    borderColor="#FFFFFF"
                    glyphColor={activeTemple?.id === t.id ? '#1C1917' : '#FFFFFF'}
                  />
                </AdvancedMarker>
              ))}
            </GoogleMap>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[380px] overflow-y-auto pr-1">
            {placesLoading && mergedTemples.length === 0 && (
              <div className="col-span-2 p-6 text-center text-sm text-stone-500 marble-card border border-amber-200 rounded-2xl">
                Loading temples from Google Maps...
              </div>
            )}
            {mergedTemples.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTemple(t)}
                className={`text-left p-3.5 rounded-2xl border transition-colors flex gap-3 ${
                  activeTemple?.id === t.id
                    ? 'bg-amber-50/70 border-amber-500 ring-1 ring-amber-400/40'
                    : 'marble-card border-amber-200/80 hover:border-amber-300'
                }`}
              >
                <img
                  src={t.photoUrl || APP_IMAGES.heroTemple}
                  alt={t.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-cover rounded-xl shrink-0 bg-amber-50"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs text-stone-500 truncate">
                    {t.source === 'community' ? 'Community Added' : 'Google Maps'}{' '}
                    · {t.sect}
                  </div>
                  <h3 className="font-display text-sm font-semibold text-stone-900 truncate">
                    {t.name}
                  </h3>
                  <p className="text-xs text-stone-600 line-clamp-2">
                    {t.address}
                  </p>
                  <div className="flex items-center gap-1 text-xs font-mono text-stone-700 tabular-nums">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    <span>{t.avgRating > 0 ? t.avgRating.toFixed(1) : 'New'}</span>
                    <span className="text-stone-400">({t.ratingCount})</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Selected Temple Detail, Ratings & Photo Uploads */}
        <div className="lg:col-span-5 marble-card border border-amber-200 rounded-2xl overflow-hidden">
          {activeTemple ? (
            <div>
              <div className="relative h-52 bg-amber-50">
                <img
                  src={activeTemple.photoUrl || APP_IMAGES.palitana}
                  alt={activeTemple.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white">
                  <div className="text-xs text-amber-200">
                    {activeTemple.sect} · {activeTemple.state}
                  </div>
                  <h3 className="font-display text-xl font-semibold">
                    {activeTemple.name}
                  </h3>
                </div>
              </div>

              <div className="p-5 space-y-5">
                <div className="space-y-2 text-sm text-stone-600">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{activeTemple.address}</span>
                  </div>
                  <div className="text-xs text-stone-500">
                    Darshan Timings: {activeTemple.timings}
                  </div>
                  <p className="text-sm text-stone-700 leading-relaxed">
                    {activeTemple.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onDonateTemple(activeTemple)}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[42px]"
                  >
                    <HeartHandshake className="w-4 h-4" />
                    {t.common.donateDirect}
                  </button>
                  <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-white border border-amber-200 text-stone-800 rounded-xl hover:bg-amber-50 cursor-pointer transition-colors min-h-[42px]">
                    <Camera className="w-4 h-4 text-amber-700" />
                    <span>{uploadingPhoto ? t.common.loading : t.temples.uploadPhoto}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handleUploadCommunityPhoto(e)}
                    />
                  </label>
                </div>

                {/* Community Photo Strip */}
                {photos.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-stone-700">
                      {t.temples.photosTitle}
                    </h4>
                    <div className="grid grid-cols-3 gap-2">
                      {photos.slice(0, 6).map((p) => (
                        <img
                          key={p.id}
                          src={p.imageUrl}
                          alt={p.caption}
                          referrerPolicy="no-referrer"
                          className="w-full h-20 object-cover rounded-lg border border-amber-200"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* User-Generated Rating Form */}
                <form
                  onSubmit={(e) => void handleSubmitRating(e)}
                  className="pt-4 border-t border-stone-100 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-semibold text-stone-800">
                      Rate &amp; Review This Temple
                    </h4>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setMyStars(star)}
                          className="p-0.5"
                          aria-label={`Rate ${star} stars`}
                        >
                          <Star
                            className={`w-4 h-4 ${
                              star <= myStars
                                ? 'text-amber-500 fill-amber-500'
                                : 'text-stone-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={myComment}
                      onChange={(e) => setMyComment(e.target.value)}
                      placeholder="Share darshan experience, Dharamshala, or cleanliness..."
                      className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-xl"
                    />
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-3.5 py-2 text-xs font-medium bg-stone-900 text-white rounded-xl hover:bg-stone-800 disabled:opacity-50"
                    >
                      Post
                    </button>
                  </div>
                </form>

                {/* Community Reviews */}
                {ratings.length > 0 && (
                  <div className="space-y-2.5 max-h-44 overflow-y-auto pt-2">
                    {ratings.map((r) => (
                      <div
                        key={r.id}
                        className="p-3 bg-stone-50 rounded-xl space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-stone-900">
                            {r.authorName}
                          </span>
                          <span className="font-mono text-amber-700 tabular-nums">
                            {r.stars} / 5
                          </span>
                        </div>
                        <p className="text-xs text-stone-600">{r.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-sm text-stone-500">
              Select a temple pin on Google Maps to view details, upload photos, or donate.
            </div>
          )}
        </div>
      </div>

      {/* Add Unknown Temple Modal */}
      {showAddTemple && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg marble-card rounded-2xl border border-amber-200 p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                Add a Jain Temple to the Map
              </h3>
              <button
                type="button"
                onClick={() => setShowAddTemple(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleAddTemple(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Locate Nearest Area or Place (Google Places)
                </label>
                <PlaceAutocompleteInput
                  placeholder="Search town, landmark, or street..."
                  onSelect={(p) => {
                    setNewAddress(p.address);
                    setNewCoords({ lat: p.lat, lng: p.lng });
                    setNewPlaceId(p.placeId);
                    if (!newCity) setNewCity(p.name);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Temple / Derasar Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Shri Parshwanath Jain Derasar"
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Tradition
                  </label>
                  <select
                    value={newSect}
                    onChange={(e) => setNewSect(e.target.value as TempleSect)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
                  >
                    <option value="Shwetambar">Shwetambar</option>
                    <option value="Digambar">Digambar</option>
                    <option value="Sthanak">Sthanak</option>
                    <option value="All Jain">All Jain</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    State
                  </label>
                  <select
                    value={newState}
                    onChange={(e) => setNewState(e.target.value)}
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
                    City / Village
                  </label>
                  <input
                    type="text"
                    required
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Darshan Timings
                  </label>
                  <input
                    type="text"
                    required
                    value={newTimings}
                    onChange={(e) => setNewTimings(e.target.value)}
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
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  History / Mulnayak Details
                </label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Describe the Mulnayak Bhagwan, Dharamshala, or Bhojanalaya..."
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Upload Temple Photo (JPEG, PNG, WebP)
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-amber-300 bg-amber-50/40 rounded-xl cursor-pointer hover:bg-amber-50 text-xs text-stone-700">
                  <Upload className="w-4 h-4 text-amber-800" />
                  <span>
                    {newPhotoFile ? newPhotoFile.name : 'Choose photo from device'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) =>
                      setNewPhotoFile(e.target.files?.[0] || null)
                    }
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddTemple(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-amber-200 rounded-xl hover:bg-amber-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] disabled:opacity-50"
                >
                  {saving ? 'Adding...' : 'Add Temple to Map'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
