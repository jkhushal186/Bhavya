import React, { useEffect, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Bell,
  BellRing,
  Compass,
  Navigation,
  Plus,
  Route as RouteIcon,
  Users,
  X,
} from 'lucide-react';
import {
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useRouteCalculator } from '../hooks/useAutocompleteSuggestions';
import { APP_IMAGES } from '../data/devotionals';
import {
  INDIAN_STATES,
  type AppLanguage,
  type GuruSect,
  type GuruStatus,
  type GuruVihar,
  type JainTradition,
} from '../types/bhavya';
import { getTraditionTerms, UI_COPY } from '../data/localization';
import {
  PlaceAutocompleteInput,
  type SelectedPlaceResult,
} from './PlaceAutocompleteInput';

interface Props {
  gurus: GuruVihar[];
  tradition: JainTradition;
  language: AppLanguage;
  userUid: string | null;
  userEmailVerified: boolean;
  notifyEnabled: boolean;
  onToggleNotifications: () => Promise<void>;
  onRequireAuth: () => void;
  onBroadcastGuruUpdate: (guru: Partial<GuruVihar>) => void;
}

const RoutePolylineOverlay: React.FC<{
  route: google.maps.routes.Route | null;
}> = ({ route }) => {
  const map = useMap();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (!map || !route) return;

    const lines = route.createPolylines();
    lines.forEach((polyline) => {
      polyline.setOptions({
        strokeColor: '#CA8A04',
        strokeWeight: 5,
        strokeOpacity: 0.92,
      });
      polyline.setMap(map);
    });
    polylinesRef.current = lines;

    if (route.viewport) {
      map.fitBounds(route.viewport);
    }

    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, route]);

  return null;
};

export const GuruViharView: React.FC<Props> = ({
  gurus,
  tradition,
  language,
  userUid,
  userEmailVerified,
  notifyEnabled,
  onToggleNotifications,
  onRequireAuth,
  onBroadcastGuruUpdate,
}) => {
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const [selectedGuruId, setSelectedGuruId] = useState<string | null>(
    gurus[0]?.id ?? null
  );
  const [traditionScope, setTraditionScope] = useState<'mine' | 'all'>('mine');
  const [travelMode, setTravelMode] =
    useState<google.maps.TravelModeString>('WALKING');
  const [userCoords, setUserCoords] = useState<google.maps.LatLngLiteral | null>(
    null
  );
  const [routeFromUser, setRouteFromUser] = useState(false);
  const [stateFilter, setStateFilter] = useState<string>('All States');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add Guru Vihar Form State
  const [newName, setNewName] = useState('');
  const [newTitle, setNewTitle] = useState(
    tradition === 'Digambar' ? 'Acharya / Muni Shri' : 'Acharya Bhagwant'
  );
  const [newSect, setNewSect] = useState<GuruSect>(
    tradition === 'Digambar' ? 'Digambar' : 'Shwetambar Murtipujak'
  );
  const [newStatus, setNewStatus] = useState<GuruStatus>('Walking Vihar');
  const [newSanghaSize, setNewSanghaSize] = useState(8);
  const [newPace, setNewPace] = useState(14);
  const [newNote, setNewNote] = useState('');
  const [originPlace, setOriginPlace] = useState<SelectedPlaceResult | null>(
    null
  );
  const [destPlace, setDestPlace] = useState<SelectedPlaceResult | null>(null);

  // Update Location Form State
  const [updPlace, setUpdPlace] = useState<SelectedPlaceResult | null>(null);
  const [updDestPlace, setUpdDestPlace] = useState<SelectedPlaceResult | null>(
    null
  );
  const [updStatus, setUpdStatus] = useState<GuruStatus>('Walking Vihar');
  const [updNote, setUpdNote] = useState('');

  const matchesTradition = (sect: GuruSect) =>
    tradition === 'Digambar' ? sect === 'Digambar' : sect !== 'Digambar';

  const filteredGurus = gurus.filter(
    (g) =>
      (stateFilter === 'All States' || g.currentState === stateFilter) &&
      (traditionScope === 'all' || matchesTradition(g.sect))
  );
  const activeGuru =
    filteredGurus.find((g) => g.id === selectedGuruId) ||
    filteredGurus[0] ||
    null;

  const {
    computeRoute,
    result: routeResult,
    isLoading: routeLoading,
    error: routeError,
    isReady: routesReady,
    retry: retryRoute,
  } = useRouteCalculator();

  // Recompute route whenever active guru, mode, or origin preference changes
  const activeId = activeGuru?.id ?? '';
  const activeCurLat = activeGuru?.currentLat ?? 0;
  const activeCurLng = activeGuru?.currentLng ?? 0;
  const activeDestLat = activeGuru?.destLat ?? 0;
  const activeDestLng = activeGuru?.destLng ?? 0;
  const userLat = userCoords?.lat ?? 0;
  const userLng = userCoords?.lng ?? 0;

  useEffect(() => {
    if (!routesReady || !activeId) return;
    if (routeFromUser && userLat !== 0 && userLng !== 0) {
      void computeRoute(
        { lat: userLat, lng: userLng },
        { lat: activeCurLat, lng: activeCurLng },
        travelMode
      );
    } else if (activeCurLat !== 0 && activeDestLat !== 0) {
      void computeRoute(
        { lat: activeCurLat, lng: activeCurLng },
        { lat: activeDestLat, lng: activeDestLng },
        travelMode
      );
    }
  }, [
    routesReady,
    activeId,
    activeCurLat,
    activeCurLng,
    activeDestLat,
    activeDestLng,
    routeFromUser,
    userLat,
    userLng,
    travelMode,
    computeRoute,
  ]);

  const handlePlanFromMyLocation = () => {
    if (!navigator.geolocation) {
      setFeedback('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
        setTravelMode('DRIVING');
        setRouteFromUser(true);
      },
      () => {
        setFeedback('Please allow location access to route from your position.');
      }
    );
  };

  const handleCreateGuru = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!originPlace || !destPlace || !newName.trim()) {
      setFeedback('Please provide Guru name, current location, and next destination.');
      return;
    }

    setSaving(true);
    setFeedback(null);
    const id = `guru_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const dLng = ((destPlace.lng - originPlace.lng) * Math.PI) / 180;
    const lat1 = (originPlace.lat * Math.PI) / 180;
    const lat2 = (destPlace.lat * Math.PI) / 180;
    const y = Math.sin(dLng) * Math.cos(lat2);
    const x =
      Math.cos(lat1) * Math.sin(lat2) -
      Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
    const headingDeg = Math.round(((Math.atan2(y, x) * 180) / Math.PI + 360) % 360);

    const detectedState =
      INDIAN_STATES.find(
        (st) => st !== 'All States' && originPlace.address.includes(st)
      ) || 'Gujarat';

    try {
      const payload = {
        id,
        name: newName.trim().slice(0, 140),
        title: newTitle.trim().slice(0, 80),
        sect: newSect,
        currentCity: originPlace.name.slice(0, 80),
        currentState: detectedState,
        nextDestination: destPlace.name.slice(0, 140),
        currentLat: originPlace.lat,
        currentLng: originPlace.lng,
        destLat: destPlace.lat,
        destLng: destPlace.lng,
        headingDeg,
        viharPaceKmDay: Number(newPace),
        sanghaSize: Math.max(1, Math.round(Number(newSanghaSize))),
        status: newStatus,
        lastUpdateNote: (
          newNote.trim() || `Vihar progressing toward ${destPlace.name}`
        ).slice(0, 400),
        visibility: 'public',
        createdByUid: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'gurus', id), payload);
      onBroadcastGuruUpdate({
        id,
        name: payload.name,
        currentCity: payload.currentCity,
        nextDestination: payload.nextDestination,
      });
      setSelectedGuruId(id);
      setShowAddModal(false);
      setNewName('');
      setNewNote('');
      setFeedback('Guru Vihar Sangha registered and shared with the community.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `gurus/${id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateVihar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !userEmailVerified) {
      onRequireAuth();
      return;
    }
    if (!activeGuru) return;

    setSaving(true);
    setFeedback(null);
    const nextLat = updPlace?.lat ?? activeGuru.currentLat;
    const nextLng = updPlace?.lng ?? activeGuru.currentLng;
    const nextCity = updPlace?.name ?? activeGuru.currentCity;
    const nextDestLat = updDestPlace?.lat ?? activeGuru.destLat;
    const nextDestLng = updDestPlace?.lng ?? activeGuru.destLng;
    const nextDest = updDestPlace?.name ?? activeGuru.nextDestination;
    const detectedState =
      (updPlace &&
        INDIAN_STATES.find(
          (st) => st !== 'All States' && updPlace.address.includes(st)
        )) ||
      activeGuru.currentState;

    try {
      await updateDoc(doc(db, 'gurus', activeGuru.id), {
        currentCity: nextCity.slice(0, 80),
        currentState: detectedState,
        nextDestination: nextDest.slice(0, 140),
        currentLat: nextLat,
        currentLng: nextLng,
        destLat: nextDestLat,
        destLng: nextDestLng,
        status: updStatus,
        lastUpdateNote: (
          updNote.trim() || `Updated Vihar location at ${nextCity}`
        ).slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      onBroadcastGuruUpdate({
        id: activeGuru.id,
        name: activeGuru.name,
        currentCity: nextCity,
        nextDestination: nextDest,
      });
      setShowUpdateModal(false);
      setUpdNote('');
      setFeedback('Live Vihar location updated & push alerts sent.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `gurus/${activeGuru.id}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-amber-200/80 pb-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-amber-800">
            {terms.traditionName} · {t.guru.routeToDest}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
            {terms.viharTitle}
          </h2>
          <p className="text-sm text-stone-600 max-w-2xl">
            {terms.viharSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void onToggleNotifications()}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border transition-colors min-h-[42px] whitespace-nowrap shrink-0 ${
              notifyEnabled
                ? 'bg-amber-100 border-amber-300 text-amber-950'
                : 'bg-white border-amber-200 text-stone-800 hover:bg-amber-50'
            }`}
          >
            {notifyEnabled ? (
              <BellRing className="w-4 h-4 text-amber-800" />
            ) : (
              <Bell className="w-4 h-4 text-stone-500" />
            )}
            {notifyEnabled ? t.guru.alertsOn : t.guru.enableAlerts}
          </button>

          <button
            type="button"
            onClick={() => {
              if (!userUid) {
                onRequireAuth();
                return;
              }
              setShowAddModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[42px] whitespace-nowrap shrink-0 shadow-xs"
          >
            <Plus className="w-4 h-4" />
            {t.guru.addGuru}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="flex items-center justify-between px-4 py-3 text-sm bg-amber-50 border border-amber-200 rounded-xl text-stone-800">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-stone-500 hover:text-stone-800 p-1"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tradition Scope + State Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTraditionScope('mine')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors min-h-[36px] ${
            traditionScope === 'mine'
              ? 'bg-[#FACC15] text-stone-950 border-amber-400'
              : 'bg-white border-amber-200 text-stone-700 hover:bg-amber-50'
          }`}
        >
          {t.common.traditionOnly} ({tradition})
        </button>
        <button
          type="button"
          onClick={() => setTraditionScope('all')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors min-h-[36px] ${
            traditionScope === 'all'
              ? 'bg-[#FACC15] text-stone-950 border-amber-400'
              : 'bg-white border-amber-200 text-stone-700 hover:bg-amber-50'
          }`}
        >
          {t.common.allTraditions}
        </button>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {INDIAN_STATES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStateFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              stateFilter === st
                ? 'bg-stone-900 text-amber-300 border-stone-900'
                : 'bg-white border-amber-200 text-stone-700 hover:bg-amber-50 hover:text-stone-900'
            }`}
          >
            {st === 'All States' ? t.common.allStates : st}
          </button>
        ))}
      </div>

      {/* Main Split: Left Guru List + Route Controls | Right Live Google Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 flex flex-col gap-4">
          {filteredGurus.length === 0 ? (
            <div className="marble-card border border-amber-200 rounded-2xl p-6 text-center space-y-3">
              <img
                src={APP_IMAGES.guruVihar}
                alt="Jain ascetics on morning Vihar"
                referrerPolicy="no-referrer"
                className="w-full h-40 object-cover rounded-xl"
              />
              <h3 className="font-display text-lg font-semibold text-stone-900">
                {t.guru.noGurusTitle}
              </h3>
              <p className="text-sm text-stone-600">
                {t.guru.noGurusBody}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (!userUid) {
                    onRequireAuth();
                    return;
                  }
                  setShowAddModal(true);
                }}
                className="px-4 py-2 text-xs font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308]"
              >
                {t.guru.addGuru}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredGurus.map((guru) => {
                const isSelected = activeGuru?.id === guru.id;
                return (
                  <button
                    key={guru.id}
                    type="button"
                    onClick={() => {
                      setSelectedGuruId(guru.id);
                      setInfoOpen(true);
                    }}
                    className={`w-full text-left p-4 rounded-2xl border transition-colors ${
                      isSelected
                        ? 'bg-amber-50/70 border-amber-500 ring-1 ring-amber-400/40'
                        : 'marble-card border-amber-200/80 hover:border-amber-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-stone-500">
                          <span>{guru.sect}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-amber-800">
                            {guru.status}
                          </span>
                        </div>
                        <h3 className="font-display text-lg font-semibold text-stone-900">
                          {guru.title} {guru.name}
                        </h3>
                        <p className="text-sm text-stone-700">
                          At <span className="font-medium">{guru.currentCity}</span> → Heading toward{' '}
                          <span className="font-medium">{guru.nextDestination}</span>
                        </p>
                      </div>
                      <span className="font-mono text-xs text-stone-500 tabular-nums shrink-0">
                        {guru.headingDeg}°
                      </span>
                    </div>

                    <div className="mt-3 pt-3 border-t border-amber-100 flex flex-wrap items-center gap-4 text-xs text-stone-500 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {guru.sanghaSize} Sangha
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Compass className="w-3.5 h-3.5" />
                        {guru.viharPaceKmDay} km/day
                      </span>
                      <span>{guru.currentState}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Route Summary Card */}
          {activeGuru && (
            <div className="marble-card border border-amber-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-display text-base font-semibold text-stone-900">
                  {t.guru.routeToDest}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    if (!userUid) {
                      onRequireAuth();
                      return;
                    }
                    setUpdStatus(activeGuru.status);
                    setUpdNote(activeGuru.lastUpdateNote);
                    setShowUpdateModal(true);
                  }}
                  className="text-xs font-semibold text-amber-800 hover:underline"
                >
                  {t.guru.updateLocation}
                </button>
              </div>

              <p className="text-sm text-stone-600 leading-relaxed">
                {activeGuru.lastUpdateNote}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setRouteFromUser(false);
                    setTravelMode('WALKING');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    !routeFromUser && travelMode === 'WALKING'
                      ? 'bg-[#FACC15] text-stone-950 border-amber-400'
                      : 'bg-white text-stone-700 border-amber-200 hover:bg-amber-50'
                  }`}
                >
                  {t.guru.walking}
                </button>
                <button
                  type="button"
                  onClick={handlePlanFromMyLocation}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                    routeFromUser
                      ? 'bg-[#FACC15] text-stone-950 border-amber-400'
                      : 'bg-white text-stone-700 border-amber-200 hover:bg-amber-50'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  {t.guru.routeFromMe}
                </button>
              </div>

              <div className="pt-3 border-t border-amber-100">
                {routeLoading && (
                  <p className="text-xs text-stone-500">
                    Computing live Google Maps route...
                  </p>
                )}
                {routeError && (
                  <div className="flex items-center justify-between text-xs text-red-700">
                    <span>{routeError}</span>
                    <button
                      type="button"
                      onClick={retryRoute}
                      className="underline font-medium"
                    >
                      Retry
                    </button>
                  </div>
                )}
                {routeResult && !routeLoading && (
                  <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
                    <div className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl">
                      <div className="text-stone-500">Route Distance</div>
                      <div className="text-base font-semibold text-stone-900 mt-0.5">
                        {(routeResult.distanceMeters / 1000).toFixed(1)} km
                      </div>
                    </div>
                    <div className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl">
                      <div className="text-stone-500">Estimated Time</div>
                      <div className="text-base font-semibold text-stone-900 mt-0.5">
                        {Math.max(1, Math.round(routeResult.durationMillis / 60000))} mins
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Interactive Google Map */}
        <div className="lg:col-span-7 min-h-[460px] lg:min-h-[580px] rounded-2xl overflow-hidden border border-amber-200 bg-amber-50/40 relative">
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={
              activeGuru
                ? { lat: activeGuru.currentLat, lng: activeGuru.currentLng }
                : { lat: 22.9734, lng: 78.6569 }
            }
            defaultZoom={activeGuru ? 8 : 5}
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%', minHeight: '460px' }}
          >
            {filteredGurus.map((guru) => (
              <AdvancedMarker
                key={guru.id}
                position={{ lat: guru.currentLat, lng: guru.currentLng }}
                onClick={() => {
                  setSelectedGuruId(guru.id);
                  setInfoOpen(true);
                }}
              >
                <Pin
                  background={activeGuru?.id === guru.id ? '#EAB308' : '#44403C'}
                  borderColor="#FFFFFF"
                  glyphColor={activeGuru?.id === guru.id ? '#1C1917' : '#FFFFFF'}
                />
              </AdvancedMarker>
            ))}

            {activeGuru && (
              <AdvancedMarker
                position={{ lat: activeGuru.destLat, lng: activeGuru.destLng }}
                title={`Next Destination: ${activeGuru.nextDestination}`}
              >
                <div className="px-2.5 py-1 rounded-lg bg-stone-900 text-white text-xs font-medium shadow-md border border-amber-300 flex items-center gap-1">
                  <RouteIcon className="w-3 h-3 text-amber-400" />
                  <span>{activeGuru.nextDestination}</span>
                </div>
              </AdvancedMarker>
            )}

            {userCoords && (
              <AdvancedMarker position={userCoords} title="Your Location">
                <Pin
                  background="#1D4ED8"
                  borderColor="#FFFFFF"
                  glyphColor="#FFFFFF"
                />
              </AdvancedMarker>
            )}

            <RoutePolylineOverlay route={routeResult?.route ?? null} />

            {infoOpen && activeGuru && (
              <InfoWindow
                position={{ lat: activeGuru.currentLat, lng: activeGuru.currentLng }}
                pixelOffset={[0, -34]}
                onCloseClick={() => setInfoOpen(false)}
              >
                <div className="p-1 max-w-xs space-y-1">
                  <div className="text-xs font-semibold text-amber-800">
                    {activeGuru.status}
                  </div>
                  <div className="font-semibold text-stone-900 text-sm">
                    {activeGuru.title} {activeGuru.name}
                  </div>
                  <div className="text-xs text-stone-600">
                    {activeGuru.currentCity} → {activeGuru.nextDestination}
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </div>
      </div>

      {/* Add Guru Vihar Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg marble-card rounded-2xl border border-amber-200 p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-stone-900">
                Register Guru Vihar &amp; Route
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-lg"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreateGuru(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Title / Padvi
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Acharya / Muni / Sadhvi"
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Guru Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Shri ..."
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Tradition
                  </label>
                  <select
                    value={newSect}
                    onChange={(e) => setNewSect(e.target.value as GuruSect)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
                  >
                    <option value="Shwetambar Murtipujak">Shwetambar Murtipujak</option>
                    <option value="Sthanakvasi">Sthanakvasi</option>
                    <option value="Terapanth">Terapanth</option>
                    <option value="Digambar">Digambar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Current Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as GuruStatus)}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
                  >
                    <option value="Walking Vihar">Walking Vihar</option>
                    <option value="Pravachan Halt">Pravachan Halt</option>
                    <option value="Rest Stop">Rest Stop</option>
                    <option value="Chaturmas Stay">Chaturmas Stay</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Current Location (Google Places)
                </label>
                <PlaceAutocompleteInput
                  placeholder="Search current town or Derasar..."
                  onSelect={(p) => setOriginPlace(p)}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Next Destination (Google Places)
                </label>
                <PlaceAutocompleteInput
                  placeholder="Search next destination town..."
                  onSelect={(p) => setDestPlace(p)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Sangha Count
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={newSanghaSize}
                    onChange={(e) => setNewSanghaSize(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">
                    Vihar Pace (km/day)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={newPace}
                    onChange={(e) => setNewPace(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Vihar Note &amp; Morning Timing
                </label>
                <textarea
                  rows={2}
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="E.g. Morning Vihar departs 6:15 AM toward Palitana..."
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-amber-200 rounded-xl hover:bg-amber-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Publish Live Vihar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Guru Vihar Location Modal */}
      {showUpdateModal && activeGuru && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md marble-card rounded-2xl border border-amber-200 p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-stone-900">
                Update Vihar: {activeGuru.name}
              </h3>
              <button
                type="button"
                onClick={() => setShowUpdateModal(false)}
                className="p-2 text-stone-400 hover:text-stone-700 rounded-lg"
                aria-label="Close update modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleUpdateVihar(e)} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  New Current Location (Optional)
                </label>
                <PlaceAutocompleteInput
                  placeholder={activeGuru.currentCity}
                  onSelect={(p) => setUpdPlace(p)}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  New Next Destination (Optional)
                </label>
                <PlaceAutocompleteInput
                  placeholder={activeGuru.nextDestination}
                  onSelect={(p) => setUpdDestPlace(p)}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Vihar Status
                </label>
                <select
                  value={updStatus}
                  onChange={(e) => setUpdStatus(e.target.value as GuruStatus)}
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl bg-white"
                >
                  <option value="Walking Vihar">Walking Vihar</option>
                  <option value="Pravachan Halt">Pravachan Halt</option>
                  <option value="Rest Stop">Rest Stop</option>
                  <option value="Chaturmas Stay">Chaturmas Stay</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Sangha Update Note
                </label>
                <textarea
                  rows={2}
                  value={updNote}
                  onChange={(e) => setUpdNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowUpdateModal(false)}
                  className="px-4 py-2 text-sm font-medium text-stone-700 bg-white border border-amber-200 rounded-xl hover:bg-amber-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-semibold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] disabled:opacity-50"
                >
                  {saving ? 'Updating...' : 'Broadcast Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
