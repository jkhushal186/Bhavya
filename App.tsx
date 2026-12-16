import React, { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Calendar,
  Compass,
  Globe,
  HeartHandshake,
  Home,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Radio,
  Sparkles,
  UserCheck,
  Utensils,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  APP_IMAGES,
  DAILY_DEVOTIONALS,
  getDevotionalsForTradition,
} from './data/devotionals';
import { getTraditionTerms, UI_COPY } from './data/localization';
import { useRealtimeSocket } from './hooks/useRealtimeSocket';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PreferenceGate } from './components/PreferenceGate';
import { GuruViharView } from './components/GuruViharView';
import { TemplesView } from './components/TemplesView';
import { EventsView } from './components/EventsView';
import { FoodFinderView } from './components/FoodFinderView';
import { CommunityAndDevotionalsView } from './components/CommunityAndDevotionalsView';
import { DonationsView } from './components/DonationsView';
import { GoLiveView } from './components/GoLiveView';
import type {
  AccountRole,
  AppLanguage,
  AppSection,
  ChatMessage,
  DevotionalItem,
  DonationReceipt,
  FoodSpot,
  GuruVihar,
  JainEvent,
  JainTradition,
  LiveStreamItem,
  SevaRecipient,
  TempleRecord,
} from './types/bhavya';

const MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const PREF_STORAGE_KEY = 'bhavya_prefs_v1';

interface UserPreferences {
  tradition: JainTradition;
  language: AppLanguage;
  accountRole: AccountRole;
}

function loadSavedPreferences(): UserPreferences | null {
  try {
    const raw = window.localStorage.getItem(PREF_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    if (
      (parsed.tradition === 'Digambar' || parsed.tradition === 'Shwetambar') &&
      (parsed.language === 'en' || parsed.language === 'hi')
    ) {
      return {
        tradition: parsed.tradition,
        language: parsed.language,
        accountRole:
          parsed.accountRole === 'organizer' ? 'organizer' : 'devotee',
      };
    }
    return null;
  } catch {
    return null;
  }
}

type TopGroupId =
  | 'discover'
  | 'gurus'
  | 'temples-food'
  | 'events-live'
  | 'community-seva';

function getTopGroup(section: AppSection): TopGroupId {
  if (section === 'discover') return 'discover';
  if (section === 'gurus') return 'gurus';
  if (section === 'temples' || section === 'food') return 'temples-food';
  if (section === 'events' || section === 'live') return 'events-live';
  return 'community-seva';
}

export default function App() {
  const [prefs, setPrefs] = useState<UserPreferences | null>(() =>
    loadSavedPreferences()
  );
  const [showPrefGate, setShowPrefGate] = useState<boolean>(
    () => loadSavedPreferences() === null
  );

  const tradition: JainTradition = prefs?.tradition ?? 'Shwetambar';
  const language: AppLanguage = prefs?.language ?? 'en';
  const accountRole: AccountRole = prefs?.accountRole ?? 'devotee';
  const t = UI_COPY[language];
  const terms = getTraditionTerms(tradition, language);
  const isHi = language === 'hi';

  const [section, setSection] = useState<AppSection>('discover');
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  // Auth & Profile state (declared early so preference/role sync can reference user)
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [notifyGuruVihar, setNotifyGuruVihar] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [loginRoleChoice, setLoginRoleChoice] = useState<AccountRole>(accountRole);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Sync HTML lang attribute
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const persistPrefs = useCallback(
    (next: UserPreferences) => {
      setPrefs(next);
      setLoginRoleChoice(next.accountRole);
      try {
        window.localStorage.setItem(PREF_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage restrictions
      }
    },
    []
  );

  const handleConfirmPreferences = useCallback(
    (
      nextTradition: JainTradition,
      nextLanguage: AppLanguage,
      nextRole: AccountRole = accountRole
    ) => {
      const next: UserPreferences = {
        tradition: nextTradition,
        language: nextLanguage,
        accountRole: nextRole,
      };
      persistPrefs(next);
      setShowPrefGate(false);
      if (nextRole === 'organizer') {
        setSection((prev) => (prev === 'discover' ? 'donate' : prev));
      }
    },
    [accountRole, persistPrefs]
  );

  const handleSwitchAccountRole = useCallback(
    async (nextRole: AccountRole) => {
      const next: UserPreferences = {
        tradition,
        language,
        accountRole: nextRole,
      };
      persistPrefs(next);
      if (user && user.emailVerified) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            accountRole: nextRole,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // non-fatal
        }
      }
    },
    [language, persistPrefs, tradition, user]
  );

  // Firestore collections state
  const [gurus, setGurus] = useState<GuruVihar[]>([]);
  const [temples, setTemples] = useState<TempleRecord[]>([]);
  const [events, setEvents] = useState<JainEvent[]>([]);
  const [foodSpots, setFoodSpots] = useState<FoodSpot[]>([]);
  const [devotionals, setDevotionals] = useState<DevotionalItem[]>(DAILY_DEVOTIONALS);
  const [firestoreChat, setFirestoreChat] = useState<ChatMessage[]>([]);
  const [firestoreStreams, setFirestoreStreams] = useState<LiveStreamItem[]>([]);
  const [sevaRecipients, setSevaRecipients] = useState<SevaRecipient[]>([]);
  const [donations, setDonations] = useState<DonationReceipt[]>([]);
  const [receivedDonations, setReceivedDonations] = useState<DonationReceipt[]>([]);

  // Donation preselection & real-time toast
  const [donationTarget, setDonationTarget] = useState<{
    targetType: 'temple' | 'event' | 'trust';
    targetId: string;
    targetName: string;
    recipientOwnerUid?: string;
    recipient?: SevaRecipient;
  } | null>(null);
  const [toastAlert, setToastAlert] = useState<string | null>(null);

  // Case A Google Maps Quota Defense listener
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Auth listener & private user profile sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (nextUser && nextUser.emailVerified) {
        try {
          const userRef = doc(db, 'users', nextUser.uid);
          const snap = await getDoc(userRef);
          const savedPrefs = loadSavedPreferences();
          const chosenRole: AccountRole = savedPrefs?.accountRole || 'devotee';
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: nextUser.uid,
              email: nextUser.email || 'devotee@bhavya.app',
              displayName: (nextUser.displayName || 'Jain Devotee').slice(0, 80),
              homeState: 'Gujarat',
              accountRole: chosenRole,
              notifyGuruVihar: false,
              notifyEvents: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setNotifyGuruVihar(false);
          } else {
            const data = snap.data();
            setNotifyGuruVihar(Boolean(data.notifyGuruVihar));
            if (
              (data.accountRole === 'organizer' || data.accountRole === 'devotee') &&
              savedPrefs &&
              savedPrefs.accountRole !== data.accountRole
            ) {
              await updateDoc(userRef, {
                accountRole: savedPrefs.accountRole,
                updatedAt: serverTimestamp(),
              });
            }
          }
        } catch (err) {
          console.error('Profile sync failed:', err);
        }
      } else {
        setNotifyGuruVihar(false);
        setDonations([]);
        setReceivedDonations([]);
      }
    });
    return () => unsub();
  }, []);

  // Realtime WebSocket for instant chat, Guru Vihar push alerts, and Go Live frames
  const showToast = useCallback((msg: string) => {
    setToastAlert(msg);
    window.setTimeout(() => {
      setToastAlert((prev) => (prev === msg ? null : prev));
    }, 5500);
  }, []);

  const {
    isConnected: wsConnected,
    liveChatFeed,
    activeStreams,
    streamFrames,
    streamComments,
    sendPacket,
  } = useRealtimeSocket({
    notifyGuruVihar,
    onGuruAlert: (g) => {
      showToast(
        `Guru Vihar Update: ${g.name || 'Sangha'} now near ${g.currentCity || ''} -> ${g.nextDestination || ''}`
      );
    },
    onEventAlert: (ev) => {
      showToast(`New Event Update: ${ev.title || 'Community Event'} (${ev.state || ''})`);
    },
  });

  // Public Firestore listeners (gated on authReady + visibility == 'public')
  useEffect(() => {
    if (!authReady) return;

    const safeError = (err: unknown, path: string) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Logged structured Firestore error; keep UI alive
      }
    };

    const unsubGurus = onSnapshot(
      query(
        collection(db, 'gurus'),
        where('visibility', '==', 'public'),
        limit(50)
      ),
      (snap) => {
        const list: GuruVihar[] = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              name: String(x.name || ''),
              title: String(x.title || ''),
              sect: x.sect,
              currentCity: String(x.currentCity || ''),
              currentState: String(x.currentState || ''),
              nextDestination: String(x.nextDestination || ''),
              currentLat: Number(x.currentLat || 23.0225),
              currentLng: Number(x.currentLng || 72.5714),
              destLat: Number(x.destLat || 21.5222),
              destLng: Number(x.destLng || 71.8328),
              headingDeg: Number(x.headingDeg || 0),
              viharPaceKmDay: Number(x.viharPaceKmDay || 14),
              sanghaSize: Number(x.sanghaSize || 5),
              status: x.status,
              lastUpdateNote: String(x.lastUpdateNote || ''),
              createdByUid: String(x.createdByUid || ''),
              updatedAtMs: x.updatedAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        setGurus(list);
      },
      (err) => safeError(err, 'gurus')
    );

    const unsubTemples = onSnapshot(
      query(
        collection(db, 'temples'),
        where('visibility', '==', 'public'),
        limit(50)
      ),
      (snap) => {
        const list: TempleRecord[] = snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            name: String(x.name || ''),
            sect: x.sect,
            city: String(x.city || ''),
            state: String(x.state || ''),
            address: String(x.address || ''),
            lat: Number(x.lat || 23.0225),
            lng: Number(x.lng || 72.5714),
            placeId: String(x.placeId || ''),
            description: String(x.description || ''),
            timings: String(x.timings || ''),
            photoUrl: String(x.photoUrl || ''),
            avgRating: Number(x.avgRating || 0),
            ratingCount: Number(x.ratingCount || 0),
            verified: Boolean(x.verified),
            source: 'community',
            createdByUid: String(x.createdByUid || ''),
          };
        });
        setTemples(list);
      },
      (err) => safeError(err, 'temples')
    );

    const unsubEvents = onSnapshot(
      query(
        collection(db, 'events'),
        where('visibility', '==', 'public'),
        limit(50)
      ),
      (snap) => {
        const list: JainEvent[] = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              title: String(x.title || ''),
              category: x.category,
              state: String(x.state || ''),
              city: String(x.city || ''),
              venue: String(x.venue || ''),
              startDate: String(x.startDate || ''),
              endDate: String(x.endDate || ''),
              organizer: String(x.organizer || ''),
              description: String(x.description || ''),
              rsvpCount: Number(x.rsvpCount || 0),
              isLiveNow: Boolean(x.isLiveNow),
              createdByUid: String(x.createdByUid || ''),
            };
          })
          .sort((a, b) => a.startDate.localeCompare(b.startDate));
        setEvents(list);
      },
      (err) => safeError(err, 'events')
    );

    const unsubFood = onSnapshot(
      query(
        collection(db, 'foodSpots'),
        where('visibility', '==', 'public'),
        limit(50)
      ),
      (snap) => {
        const list: FoodSpot[] = snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            name: String(x.name || ''),
            kind: x.kind,
            state: String(x.state || ''),
            city: String(x.city || ''),
            address: String(x.address || ''),
            lat: Number(x.lat || 23.0225),
            lng: Number(x.lng || 72.5714),
            sodhAharCertified: Boolean(x.sodhAharCertified),
            noRootVeg: Boolean(x.noRootVeg),
            chauviharAvailable: Boolean(x.chauviharAvailable),
            timings: String(x.timings || ''),
            priceRange: String(x.priceRange || ''),
            contactPhone: String(x.contactPhone || ''),
            photoUrl: String(x.photoUrl || ''),
            avgRating: Number(x.avgRating || 5),
            source: 'community',
            createdByUid: String(x.createdByUid || ''),
          };
        });
        setFoodSpots(list);
      },
      (err) => safeError(err, 'foodSpots')
    );

    const unsubDevotionals = onSnapshot(
      query(
        collection(db, 'devotionals'),
        where('visibility', '==', 'public'),
        limit(40)
      ),
      (snap) => {
        if (snap.empty) {
          setDevotionals(DAILY_DEVOTIONALS);
          return;
        }
        const fromDb: DevotionalItem[] = snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            title: String(x.title || ''),
            category: x.category,
            sutraText: String(x.sutraText || ''),
            transliteration: String(x.transliteration || ''),
            meaning: String(x.meaning || ''),
            tithiNote: String(x.tithiNote || ''),
            choviharTime: String(x.choviharTime || ''),
          };
        });
        setDevotionals([...DAILY_DEVOTIONALS, ...fromDb]);
      },
      (err) => safeError(err, 'devotionals')
    );

    const unsubChat = onSnapshot(
      query(
        collection(db, 'chatMessages'),
        where('visibility', '==', 'public'),
        limit(80)
      ),
      (snap) => {
        const list: ChatMessage[] = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              channel: x.channel,
              authorUid: String(x.authorUid || ''),
              authorName: String(x.authorName || 'Devotee'),
              text: String(x.text || ''),
              createdAtMs: x.createdAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setFirestoreChat(list);
      },
      (err) => safeError(err, 'chatMessages')
    );

    const unsubStreams = onSnapshot(
      query(
        collection(db, 'liveStreams'),
        where('visibility', '==', 'public'),
        limit(30)
      ),
      (snap) => {
        const list: LiveStreamItem[] = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              title: String(x.title || ''),
              category: x.category,
              templeOrVenue: String(x.templeOrVenue || ''),
              state: String(x.state || ''),
              hostUid: String(x.hostUid || ''),
              hostName: String(x.hostName || 'Devotee'),
              status: (x.status === 'ended' ? 'ended' : 'live') as LiveStreamItem['status'],
              viewerCount: Number(x.viewerCount || 0),
              thumbnailUrl: String(x.thumbnailUrl || ''),
              startedAtMs: x.startedAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => b.startedAtMs - a.startedAtMs);
        setFirestoreStreams(list);
      },
      (err) => safeError(err, 'liveStreams')
    );

    const unsubRecipients = onSnapshot(
      query(
        collection(db, 'sevaRecipients'),
        where('visibility', '==', 'public'),
        limit(50)
      ),
      (snap) => {
        const list: SevaRecipient[] = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              ownerUid: String(x.ownerUid || ''),
              ownerName: String(x.ownerName || ''),
              entityType: (x.entityType === 'temple' || x.entityType === 'event'
                ? x.entityType
                : 'trust') as SevaRecipient['entityType'],
              name: String(x.name || ''),
              state: String(x.state || ''),
              city: String(x.city || ''),
              upiId: String(x.upiId || ''),
              bankAccountHolder: String(x.bankAccountHolder || ''),
              bankInfo: String(x.bankInfo || ''),
              reg80G: String(x.reg80G || ''),
              description: String(x.description || ''),
              totalReceivedInr: Number(x.totalReceivedInr || 0),
              createdAtMs: x.createdAt?.toMillis?.() ?? Date.now(),
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setSevaRecipients(list);
      },
      (err) => safeError(err, 'sevaRecipients')
    );

    return () => {
      unsubGurus();
      unsubTemples();
      unsubEvents();
      unsubFood();
      unsubDevotionals();
      unsubChat();
      unsubStreams();
      unsubRecipients();
    };
  }, [authReady]);

  // Private donations ledger listeners (donor's own receipts + organizer's received payments)
  useEffect(() => {
    if (!authReady || !user) {
      setDonations([]);
      setReceivedDonations([]);
      return;
    }

    const mapDonationDoc = (d: { id: string; data: () => Record<string, unknown> }): DonationReceipt => {
      const x = d.data();
      const tt = x.targetType === 'event' ? 'event' : x.targetType === 'trust' ? 'trust' : 'temple';
      return {
        id: d.id,
        donorUid: String(x.donorUid || ''),
        donorName: String(x.donorName || ''),
        targetType: tt as DonationReceipt['targetType'],
        targetId: String(x.targetId || ''),
        targetName: String(x.targetName || ''),
        recipientOwnerUid: x.recipientOwnerUid ? String(x.recipientOwnerUid) : undefined,
        amountInr: Number(x.amountInr || 0),
        paymentMethod: x.paymentMethod as DonationReceipt['paymentMethod'],
        paymentStatus: 'paid' as const,
        gatewayOrderId: String(x.gatewayOrderId || ''),
        receiptCode: String(x.receiptCode || ''),
        createdAtMs: (x.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? Date.now(),
      };
    };

    const unsubDonations = onSnapshot(
      query(
        collection(db, 'donations'),
        where('donorUid', '==', user.uid),
        limit(50)
      ),
      (snap) => {
        setDonations(
          snap.docs.map(mapDonationDoc).sort((a, b) => b.createdAtMs - a.createdAtMs)
        );
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'donations');
        } catch {
          // handled
        }
      }
    );

    const unsubReceived = onSnapshot(
      query(
        collection(db, 'donations'),
        where('recipientOwnerUid', '==', user.uid),
        limit(50)
      ),
      (snap) => {
        setReceivedDonations(
          snap.docs.map(mapDonationDoc).sort((a, b) => b.createdAtMs - a.createdAtMs)
        );
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'donations');
        } catch {
          // handled
        }
      }
    );

    return () => {
      unsubDonations();
      unsubReceived();
    };
  }, [authReady, user]);

  // Merge Firestore chat + live WebSocket chat deduplicated
  const mergedChat: ChatMessage[] = React.useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of firestoreChat) map.set(m.id, m);
    for (const m of liveChatFeed) map.set(m.id, m);
    return Array.from(map.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
  }, [firestoreChat, liveChatFeed]);

  const handleRequireAuth = useCallback(() => {
    setAuthError(null);
    setLoginRoleChoice(accountRole);
    setShowAuthModal(true);
  }, [accountRole]);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      // Save chosen login role first so auth sync picks it up immediately
      persistPrefs({
        tradition,
        language,
        accountRole: loginRoleChoice,
      });
      await signInWithGoogle();
      setShowAuthModal(false);
      if (loginRoleChoice === 'organizer') {
        setSection('donate');
      }
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleToggleNotifications = async () => {
    if (!user || !user.emailVerified) {
      handleRequireAuth();
      return;
    }

    const nextValue = !notifyGuruVihar;
    if (nextValue && typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        showToast('Please enable browser notifications to receive live Guru Vihar alerts.');
        return;
      }
    }

    setNotifyGuruVihar(nextValue);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        notifyGuruVihar: nextValue,
        updatedAt: serverTimestamp(),
      });
      showToast(
        nextValue
          ? 'Guru Vihar push notifications enabled.'
          : 'Guru Vihar push notifications paused.'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleSelectTopGroup = (groupId: TopGroupId) => {
    if (groupId === 'discover') setSection('discover');
    else if (groupId === 'gurus') setSection('gurus');
    else if (groupId === 'temples-food') {
      setSection((prev) => (prev === 'food' ? 'food' : 'temples'));
    } else if (groupId === 'events-live') {
      setSection((prev) => (prev === 'live' ? 'live' : 'events'));
    } else {
      setSection((prev) => (prev === 'donate' ? 'donate' : 'community'));
    }
  };

  const currentTopGroup = getTopGroup(section);
  const liveCount = activeStreams.length > 0
    ? activeStreams.length
    : firestoreStreams.filter((s) => s.status === 'live').length;

  const userName = user?.displayName || (isHi ? 'जैन श्रद्धालु' : 'Jain Devotee');
  const userEmailVerified = Boolean(user?.emailVerified);
  const traditionDevotionals = React.useMemo(
    () => getDevotionalsForTradition(devotionals, tradition),
    [devotionals, tradition]
  );

  const TOP_GROUPS: Array<{ id: TopGroupId; label: string }> = [
    { id: 'discover', label: t.nav.discover },
    { id: 'gurus', label: t.nav.gurus },
    { id: 'temples-food', label: t.nav.templesFood },
    { id: 'events-live', label: t.nav.eventsLive },
    { id: 'community-seva', label: t.nav.sanghaSeva },
  ];

  // Show Digambar / Shwetambar, Hindi / English & Account Role selector on startup or when switching
  if (showPrefGate || !prefs) {
    return (
      <PreferenceGate
        initialTradition={tradition}
        initialLanguage={language}
        initialRole={accountRole}
        onConfirm={handleConfirmPreferences}
      />
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
      <div className="min-h-screen flex flex-col marble-canvas text-stone-900 pb-20 md:pb-0">
        {/* Case A Google Maps Quota Exhausted Sticky Banner */}
        {quotaExceeded && (
          <div className="sticky top-0 z-50 w-full bg-amber-100 border-b border-amber-300 px-4 py-2.5 text-amber-950 text-xs sm:text-sm flex items-center justify-center gap-2 text-center">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              The demo Google Maps API key has reached its request quota. See{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold hover:text-amber-800"
              >
                Quota Exceeded Troubleshooting
              </a>
              .
            </span>
          </div>
        )}

        {/* Strict 3-Zone Header: Brand Wordmark | 5 Single-Line Nav Links | 1 Primary CTA */}
        <header className="sticky top-0 z-40 h-16 bg-white/90 backdrop-blur border-b border-amber-200/80">
          <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
            {/* Zone 1: Brand Wordmark */}
            <button
              type="button"
              onClick={() => setSection('discover')}
              className="flex items-center gap-2.5 text-left shrink-0"
            >
              <span className="w-8 h-8 rounded-lg bg-[#FACC15] text-stone-950 border border-amber-400 flex items-center justify-center font-display text-lg font-bold shadow-xs">
                भ
              </span>
              <span className="flex flex-col leading-none">
                <span className="font-display text-xl font-bold tracking-tight text-stone-900">
                  BHAVYA
                </span>
                <span className="text-[10px] font-semibold tracking-[0.14em] uppercase text-amber-800">
                  {terms.traditionName}
                </span>
              </span>
            </button>

            {/* Zone 2: 5 Single-Line Navigation Links */}
            <nav
              aria-label="Primary Navigation"
              className="hidden md:flex items-center gap-1"
            >
              {TOP_GROUPS.map((group) => {
                const active = currentTopGroup === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => handleSelectTopGroup(group.id)}
                    className={`px-3.5 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'text-stone-950 bg-[#FEF08A] border border-amber-300'
                        : 'text-stone-700 hover:text-stone-950 hover:bg-yellow-50'
                    }`}
                  >
                    {group.label}
                  </button>
                );
              })}
            </nav>

            {/* Zone 3: 1 Primary CTA / Auth Button */}
            <div className="shrink-0">
              {user ? (
                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  title={`Signed in as ${user.email || userName}. Click to sign out.`}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-semibold bg-white border border-amber-200 text-stone-900 rounded-xl hover:bg-yellow-50 transition-colors min-h-[40px]"
                >
                  <span className="max-w-[120px] truncate">{userName}</span>
                  <LogOut className="w-3.5 h-3.5 text-amber-700" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRequireAuth}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[40px] shadow-xs"
                >
                  <LogIn className="w-4 h-4" />
                  {t.nav.signIn}
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Active Tradition, Account Mode & Language Bar + Contextual Paired-Module Sub-Bar */}
        <div className="bg-white/95 border-b border-amber-200/70">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 overflow-x-auto">
            <div className="flex items-center gap-2">
              {(section === 'temples' || section === 'food') && (
                <>
                  <button
                    type="button"
                    onClick={() => setSection('temples')}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap min-h-[34px] ${
                      section === 'temples'
                        ? 'bg-[#FACC15] text-stone-950 border border-amber-400'
                        : 'text-stone-700 hover:bg-yellow-50'
                    }`}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {t.nav.templesSub}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('food')}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap min-h-[34px] ${
                      section === 'food'
                        ? 'bg-[#FACC15] text-stone-950 border border-amber-400'
                        : 'text-stone-700 hover:bg-yellow-50'
                    }`}
                  >
                    <Utensils className="w-3.5 h-3.5" />
                    {t.nav.foodSub}
                  </button>
                </>
              )}

              {(section === 'events' || section === 'live') && (
                <>
                  <button
                    type="button"
                    onClick={() => setSection('events')}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap min-h-[34px] ${
                      section === 'events'
                        ? 'bg-[#FACC15] text-stone-950 border border-amber-400'
                        : 'text-stone-700 hover:bg-yellow-50'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    {t.nav.eventsSub}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('live')}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap min-h-[34px] ${
                      section === 'live'
                        ? 'bg-red-700 text-white'
                        : 'text-stone-700 hover:bg-yellow-50'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    {t.nav.liveSub} ({liveCount})
                  </button>
                </>
              )}

              {(section === 'community' || section === 'donate') && (
                <>
                  <button
                    type="button"
                    onClick={() => setSection('community')}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap min-h-[34px] ${
                      section === 'community'
                        ? 'bg-[#FACC15] text-stone-950 border border-amber-400'
                        : 'text-stone-700 hover:bg-yellow-50'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {t.nav.communitySub}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('donate')}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap min-h-[34px] ${
                      section === 'donate'
                        ? 'bg-[#FACC15] text-stone-950 border border-amber-400'
                        : 'text-stone-700 hover:bg-yellow-50'
                    }`}
                  >
                    <HeartHandshake className="w-3.5 h-3.5" />
                    {accountRole === 'organizer'
                      ? isHi
                        ? 'दान स्वीकार पोर्टल'
                        : 'Accept Seva Portal'
                      : t.nav.donateSub}
                  </button>
                </>
              )}

              {(section === 'discover' || section === 'gurus') && (
                <span className="text-xs text-stone-700 font-medium whitespace-nowrap">
                  {terms.traditionName} · {isHi ? 'हिन्दी' : 'English'} ·{' '}
                  <span className="text-amber-800 font-semibold">
                    {accountRole === 'organizer'
                      ? t.common.roleOrganizerTitle
                      : t.common.roleDevoteeTitle}
                  </span>
                </span>
              )}
            </div>

            {/* Quick Tradition & Language Switcher */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex items-center rounded-lg border border-amber-200 bg-yellow-50/70 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleConfirmPreferences('Digambar', language, accountRole)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    tradition === 'Digambar'
                      ? 'bg-[#FACC15] text-stone-950 shadow-xs'
                      : 'text-stone-700 hover:text-stone-950'
                  }`}
                >
                  {t.prefBar.digambar}
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmPreferences('Shwetambar', language, accountRole)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    tradition === 'Shwetambar'
                      ? 'bg-[#FACC15] text-stone-950 shadow-xs'
                      : 'text-stone-700 hover:text-stone-950'
                  }`}
                >
                  {t.prefBar.shwetambar}
                </button>
              </div>

              <div className="inline-flex items-center rounded-lg border border-amber-200 bg-yellow-50/70 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => handleConfirmPreferences(tradition, 'en', accountRole)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    language === 'en'
                      ? 'bg-white text-stone-950 shadow-xs border border-amber-200'
                      : 'text-stone-700 hover:text-stone-950'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => handleConfirmPreferences(tradition, 'hi', accountRole)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    language === 'hi'
                      ? 'bg-white text-stone-950 shadow-xs border border-amber-200'
                      : 'text-stone-700 hover:text-stone-950'
                  }`}
                >
                  हिन्दी
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowPrefGate(true)}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:underline"
                title={t.prefBar.change}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{t.prefBar.change}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main View Canvas */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {section === 'discover' && (
            <div className="space-y-8">
              {/* Hero Card (White Marble & Gold Veil) */}
              <section className="relative overflow-hidden rounded-3xl border border-amber-300/80 bg-white shadow-md">
                <img
                  src={APP_IMAGES.heroTemple}
                  alt="BHAVYA Marble Jain Temple Courtyard"
                  className="absolute inset-0 w-full h-full object-cover opacity-30"
                />
                <div className="relative z-10 bg-gradient-to-r from-white/95 via-[#FFFDF5]/92 to-yellow-50/65 p-6 sm:p-10 lg:p-14 max-w-3xl space-y-5">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-800">
                    {terms.traditionName} · {t.discover.kicker}
                  </p>
                  <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight leading-[1.08] text-stone-950">
                    {t.discover.heroTitle}
                  </h1>
                  <p className="text-sm sm:text-base text-stone-700 leading-relaxed max-w-xl">
                    {t.discover.heroBody}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setSection('gurus')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[44px] shadow-xs"
                    >
                      <Compass className="w-4 h-4" />
                      {t.discover.ctaVihar}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('live')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-white border border-amber-200 text-stone-900 rounded-xl hover:bg-yellow-50 transition-colors min-h-[44px]"
                    >
                      <Radio className="w-4 h-4 text-red-600" />
                      {t.discover.ctaLive} ({liveCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('donate')}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold bg-stone-900 text-[#FEF08A] rounded-xl hover:bg-stone-800 transition-colors min-h-[44px]"
                    >
                      <HeartHandshake className="w-4 h-4" />
                      {accountRole === 'organizer'
                        ? t.donate.organizerTitle
                        : t.discover.ctaDonate}
                    </button>
                    <PWAInstallButton />
                  </div>
                </div>
              </section>

              {/* 7-Feature Launch Grid */}
              <section aria-label="BHAVYA Services" className="space-y-4">
                <div className="flex items-end justify-between">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-stone-900">
                      {t.discover.gridTitle}
                    </h2>
                    <p className="text-sm text-stone-600">
                      {t.discover.gridSubtitle}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <button
                    type="button"
                    onClick={() => setSection('gurus')}
                    className="group text-left marble-card border border-amber-200/80 rounded-2xl p-5 hover:border-amber-400 hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <Compass className="w-6 h-6 text-amber-700" />
                      <span className="text-xs font-mono tabular-nums text-stone-500">
                        {gurus.length}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-stone-900 group-hover:text-amber-800">
                        {terms.viharTitle}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {t.discover.modules.viharDesc}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSection('temples')}
                    className="group text-left marble-card border border-amber-200/80 rounded-2xl p-5 hover:border-amber-400 hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <MapPin className="w-6 h-6 text-amber-700" />
                      <span className="text-xs font-mono tabular-nums text-stone-500">
                        {temples.length}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-stone-900 group-hover:text-amber-800">
                        {terms.templePlural}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {t.discover.modules.templesDesc}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSection('food')}
                    className="group text-left marble-card border border-amber-200/80 rounded-2xl p-5 hover:border-amber-400 hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <Utensils className="w-6 h-6 text-amber-700" />
                      <span className="text-xs font-mono tabular-nums text-stone-500">
                        {foodSpots.length}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-stone-900 group-hover:text-amber-800">
                        {terms.foodNoun}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {terms.foodDesc}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSection('events')}
                    className="group text-left marble-card border border-amber-200/80 rounded-2xl p-5 hover:border-amber-400 hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <Calendar className="w-6 h-6 text-amber-700" />
                      <span className="text-xs font-mono tabular-nums text-stone-500">
                        {events.length}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-stone-900 group-hover:text-amber-800">
                        {t.discover.modules.eventsTitle}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {terms.eventFocus}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSection('community')}
                    className="group text-left marble-card border border-amber-200/80 rounded-2xl p-5 hover:border-amber-400 hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <BookOpen className="w-6 h-6 text-amber-700" />
                      <span className="text-xs font-mono tabular-nums text-stone-500">
                        {traditionDevotionals.length}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-stone-900 group-hover:text-amber-800">
                        {t.discover.modules.devotionalsTitle}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {t.discover.modules.devotionalsDesc}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSection('community')}
                    className="group text-left marble-card border border-amber-200/80 rounded-2xl p-5 hover:border-amber-400 hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <MessageSquare className="w-6 h-6 text-amber-700" />
                      <span className="text-xs font-semibold text-emerald-700">
                        {wsConnected ? t.community.liveStatus : t.community.reconnecting}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-stone-900 group-hover:text-amber-800">
                        {t.discover.modules.chatTitle}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {t.discover.modules.chatDesc}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSection('donate')}
                    className="group text-left marble-card border border-amber-200/80 rounded-2xl p-5 hover:border-amber-400 hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <HeartHandshake className="w-6 h-6 text-amber-700" />
                      <span className="text-xs font-medium text-amber-800">
                        {accountRole === 'organizer'
                          ? isHi
                            ? 'स्वीकार मोड'
                            : 'Accept Only'
                          : 'UPI · Card'}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-stone-900 group-hover:text-amber-800">
                        {accountRole === 'organizer'
                          ? t.donate.organizerTitle
                          : terms.sevaLabel}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {accountRole === 'organizer'
                          ? t.donate.organizerSubtitle
                          : t.discover.modules.donateDesc}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSection('live')}
                    className="group text-left marble-card border border-amber-200/80 rounded-2xl p-5 hover:border-red-500/60 hover:shadow-md transition-all space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <Radio className="w-6 h-6 text-red-700" />
                      <span className="text-xs font-mono tabular-nums text-red-700 font-semibold">
                        {liveCount} {t.community.liveStatus}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-semibold text-stone-900 group-hover:text-red-700">
                        {t.discover.modules.liveTitle}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                        {terms.liveRitualHint}
                      </p>
                    </div>
                  </button>
                </div>
              </section>

              {/* Editorial Bento Preview: Tradition-Matched Sutra + Food Card */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 marble-card border border-amber-200/80 rounded-2xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 shadow-xs">
                  <div className="h-52 sm:h-auto">
                    <img
                      src={APP_IMAGES.guruVihar}
                      alt="Jain Guru Vihar Morning Walk"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-amber-800">
                        {t.discover.dailySutraKicker} · {terms.traditionName}
                      </p>
                      <h3 className="font-display text-2xl font-semibold text-stone-900">
                        {isHi
                          ? traditionDevotionals[1]?.titleHi ||
                            traditionDevotionals[0]?.titleHi ||
                            traditionDevotionals[0]?.title
                          : traditionDevotionals[1]?.title ||
                            traditionDevotionals[0]?.title}
                      </h3>
                      <p className="text-sm text-stone-700 whitespace-pre-line leading-relaxed line-clamp-5">
                        {traditionDevotionals[1]?.sutraText ||
                          traditionDevotionals[0]?.sutraText}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-amber-200/60 flex items-center justify-between gap-2">
                      <span className="text-xs text-stone-600">
                        {isHi
                          ? traditionDevotionals[1]?.choviharTimeHi ||
                            traditionDevotionals[0]?.choviharTimeHi
                          : traditionDevotionals[1]?.choviharTime ||
                            traditionDevotionals[0]?.choviharTime}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSection('community')}
                        className="text-xs font-bold text-amber-800 hover:underline"
                      >
                        {t.discover.readMore}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 marble-card border border-amber-200/80 rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs">
                  <div className="h-44 relative">
                    <img
                      src={APP_IMAGES.sodhAhar}
                      alt="Pure Jain Ahara Thali"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-5">
                      <div className="text-white">
                        <p className="text-xs uppercase tracking-wider text-yellow-300 font-semibold">
                          {terms.foodNoun}
                        </p>
                        <h3 className="font-display text-xl font-semibold">
                          {t.discover.foodCardTitle}
                        </h3>
                      </div>
                    </div>
                  </div>
                  <div className="p-5 flex items-center justify-between gap-4">
                    <p className="text-xs text-stone-700 leading-relaxed">
                      {t.discover.foodCardBody}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSection('food')}
                      className="shrink-0 px-4 py-2 text-xs font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] transition-colors min-h-[38px]"
                    >
                      {t.discover.openFood}
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}

          {section === 'gurus' && (
            <GuruViharView
              gurus={gurus}
              tradition={tradition}
              language={language}
              userUid={user?.uid ?? null}
              userEmailVerified={userEmailVerified}
              notifyEnabled={notifyGuruVihar}
              onToggleNotifications={handleToggleNotifications}
              onRequireAuth={handleRequireAuth}
              onBroadcastGuruUpdate={(g) =>
                sendPacket({ type: 'guru:update', guru: g })
              }
            />
          )}

          {section === 'temples' && (
            <TemplesView
              communityTemples={temples}
              tradition={tradition}
              language={language}
              userUid={user?.uid ?? null}
              userName={userName}
              userEmailVerified={userEmailVerified}
              onRequireAuth={handleRequireAuth}
              onDonateTemple={(temple) => {
                setDonationTarget({
                  targetType: 'temple',
                  targetId: temple.id,
                  targetName: temple.name,
                });
                setSection('donate');
              }}
            />
          )}

          {section === 'events' && (
            <EventsView
              events={events}
              sevaRecipients={sevaRecipients}
              tradition={tradition}
              language={language}
              userUid={user?.uid ?? null}
              userEmailVerified={userEmailVerified}
              onRequireAuth={handleRequireAuth}
              onDonateEvent={(ev, linkedRecipient) => {
                setDonationTarget({
                  targetType: 'event',
                  targetId: ev.id,
                  targetName: `${ev.title} (${ev.city})`,
                  recipientOwnerUid: linkedRecipient?.ownerUid || ev.createdByUid,
                  recipient: linkedRecipient,
                });
                setSection('donate');
              }}
              onBroadcastEvent={(ev) =>
                sendPacket({ type: 'event:update', event: ev })
              }
            />
          )}

          {section === 'food' && (
            <FoodFinderView
              communityFoodSpots={foodSpots}
              tradition={tradition}
              language={language}
              userUid={user?.uid ?? null}
              userEmailVerified={userEmailVerified}
              onRequireAuth={handleRequireAuth}
            />
          )}

          {section === 'community' && (
            <CommunityAndDevotionalsView
              devotionals={traditionDevotionals}
              tradition={tradition}
              language={language}
              messages={mergedChat}
              wsConnected={wsConnected}
              userUid={user?.uid ?? null}
              userName={userName}
              userEmailVerified={userEmailVerified}
              onRequireAuth={handleRequireAuth}
              onSendChatSocket={(msg) =>
                sendPacket({ type: 'chat:message', message: msg })
              }
            />
          )}

          {section === 'donate' && (
            <DonationsView
              key={`${accountRole}_${donationTarget ? `${donationTarget.targetType}_${donationTarget.targetId}` : 'default_donate'}`}
              temples={temples}
              events={events}
              sevaRecipients={sevaRecipients}
              donations={donations}
              receivedDonations={receivedDonations}
              accountRole={accountRole}
              tradition={tradition}
              language={language}
              preselectedTarget={donationTarget}
              userUid={user?.uid ?? null}
              userName={userName}
              userEmailVerified={userEmailVerified}
              onRequireAuth={handleRequireAuth}
              onSwitchAccountRole={(nextRole) => void handleSwitchAccountRole(nextRole)}
            />
          )}

          {section === 'live' && (
            <GoLiveView
              activeStreams={activeStreams}
              firestoreStreams={firestoreStreams}
              streamFrames={streamFrames}
              streamComments={streamComments}
              tradition={tradition}
              language={language}
              userUid={user?.uid ?? null}
              userName={userName}
              userEmailVerified={userEmailVerified}
              onRequireAuth={handleRequireAuth}
              sendPacket={sendPacket}
            />
          )}
        </main>

        {/* Mobile Bottom Tab Bar (<=15% screen height, 44px+ targets) */}
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-amber-200 pb-safe"
        >
          <div className="grid grid-cols-6 h-16">
            <button
              type="button"
              onClick={() => setSection('discover')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                section === 'discover' ? 'text-amber-800' : 'text-stone-500'
              }`}
            >
              <Home className="w-5 h-5" />
              <span>{t.mobile.home}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('gurus')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                section === 'gurus' ? 'text-amber-800' : 'text-stone-500'
              }`}
            >
              <Compass className="w-5 h-5" />
              <span>{t.mobile.vihar}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('temples')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                section === 'temples' ? 'text-amber-800' : 'text-stone-500'
              }`}
            >
              <MapPin className="w-5 h-5" />
              <span>{t.mobile.temples}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('food')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                section === 'food' ? 'text-amber-800' : 'text-stone-500'
              }`}
            >
              <Utensils className="w-5 h-5" />
              <span>{t.mobile.food}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('events')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                section === 'events' || section === 'live'
                  ? 'text-amber-800'
                  : 'text-stone-500'
              }`}
            >
              <Calendar className="w-5 h-5" />
              <span>{t.mobile.events}</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('community')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                section === 'community' || section === 'donate'
                  ? 'text-amber-800'
                  : 'text-stone-500'
              }`}
            >
              <Sparkles className="w-5 h-5" />
              <span>{t.mobile.sangha}</span>
            </button>
          </div>
        </nav>

        {/* Non-blocking Live Toast */}
        {toastAlert && (
          <div className="fixed bottom-20 md:bottom-6 right-4 z-50 max-w-sm bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-amber-400/40 flex items-start gap-3 text-xs">
            <Sparkles className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <span className="flex-1 leading-relaxed">{toastAlert}</span>
            <button
              type="button"
              onClick={() => setToastAlert(null)}
              className="text-stone-400 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Offline PWA Status Indicator */}
        <OfflineIndicator />

        {/* Google Sign-In Modal (Includes Devotee vs Trust/Temple/Event Role Selector) */}
        {showAuthModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-md marble-card border border-amber-200 rounded-2xl p-6 shadow-2xl space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-800">
                    {t.common.verifiedAccess}
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-stone-900 mt-1">
                    {t.common.signInRequiredTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  className="p-2 text-stone-400 hover:text-stone-700 rounded-lg min-h-[44px] min-w-[44px] flex items-center justify-center"
                  aria-label="Close sign in dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-sm text-stone-600 leading-relaxed">
                {t.common.signInRequiredBody}
              </p>

              {/* Choose Role When Logging In */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-800">
                  {t.common.roleSectionTitle}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setLoginRoleChoice('devotee')}
                    className={`p-3 rounded-xl border text-left transition-all space-y-1 ${
                      loginRoleChoice === 'devotee'
                        ? 'border-amber-500 bg-[#FEF08A] text-stone-950 shadow-xs'
                        : 'border-amber-200 bg-white text-stone-700 hover:bg-yellow-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <UserCheck className="w-4 h-4 text-amber-800" />
                      <span>{t.common.roleDevoteeTitle}</span>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-snug">
                      {t.common.roleDevoteeDesc}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLoginRoleChoice('organizer')}
                    className={`p-3 rounded-xl border text-left transition-all space-y-1 ${
                      loginRoleChoice === 'organizer'
                        ? 'border-amber-500 bg-[#FEF08A] text-stone-950 shadow-xs'
                        : 'border-amber-200 bg-white text-stone-700 hover:bg-yellow-50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <Building2 className="w-4 h-4 text-amber-800" />
                      <span>{t.common.roleOrganizerTitle}</span>
                    </div>
                    <p className="text-[11px] text-stone-600 leading-snug">
                      {t.common.roleOrganizerDesc}
                    </p>
                  </button>
                </div>
              </div>

              {authError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                  {authError}
                </div>
              )}

              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleGoogleLogin()}
                className="w-full inline-flex items-center justify-center gap-3 px-5 py-3 text-sm font-bold bg-[#FACC15] text-stone-950 border border-amber-400 rounded-xl hover:bg-[#EAB308] disabled:opacity-60 transition-colors min-h-[48px] shadow-xs"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? t.common.signingIn : t.common.continueGoogle}
              </button>
            </div>
          </div>
        )}
      </div>
    </APIProvider>
  );
}
