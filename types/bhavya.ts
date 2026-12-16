export const INDIAN_STATES = [
  'All States',
  'Gujarat',
  'Rajasthan',
  'Maharashtra',
  'Madhya Pradesh',
  'Karnataka',
  'Delhi',
  'Uttar Pradesh',
  'Jharkhand',
  'Tamil Nadu',
  'Bihar',
] as const;

export type JainTradition = 'Digambar' | 'Shwetambar';
export type AppLanguage = 'en' | 'hi';
export type AccountRole = 'devotee' | 'organizer';

export type AppSection =
  | 'discover'
  | 'gurus'
  | 'temples'
  | 'events'
  | 'food'
  | 'community'
  | 'donate'
  | 'live';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  homeState?: string;
  accountRole?: AccountRole;
  notifyGuruVihar: boolean;
  notifyEvents: boolean;
}

export type GuruSect = 'Shwetambar Murtipujak' | 'Sthanakvasi' | 'Terapanth' | 'Digambar';
export type GuruStatus = 'Walking Vihar' | 'Chaturmas Stay' | 'Pravachan Halt' | 'Rest Stop';

export interface GuruVihar {
  id: string;
  name: string;
  title: string;
  sect: GuruSect;
  currentCity: string;
  currentState: string;
  nextDestination: string;
  currentLat: number;
  currentLng: number;
  destLat: number;
  destLng: number;
  headingDeg: number;
  viharPaceKmDay: number;
  sanghaSize: number;
  status: GuruStatus;
  lastUpdateNote: string;
  createdByUid: string;
  updatedAtMs?: number;
}

export type TempleSect = 'Shwetambar' | 'Digambar' | 'Sthanak' | 'All Jain';

export interface TempleRecord {
  id: string;
  name: string;
  sect: TempleSect;
  city: string;
  state: string;
  address: string;
  lat: number;
  lng: number;
  placeId: string;
  description: string;
  timings: string;
  photoUrl: string;
  avgRating: number;
  ratingCount: number;
  verified: boolean;
  source: 'community' | 'google_places';
  createdByUid?: string;
}

export interface TempleRating {
  id: string;
  templeId: string;
  authorUid: string;
  authorName: string;
  stars: number;
  comment: string;
  createdAtMs: number;
}

export interface TemplePhoto {
  id: string;
  templeId: string;
  uploaderUid: string;
  uploaderName: string;
  imageUrl: string;
  caption: string;
  createdAtMs: number;
}

export type EventCategory =
  | 'Pravachan'
  | 'Panch Kalyanak'
  | 'Yatra'
  | 'Chaturmas'
  | 'Puja & Bhakti'
  | 'Seva';

export interface JainEvent {
  id: string;
  title: string;
  category: EventCategory;
  state: string;
  city: string;
  venue: string;
  startDate: string;
  endDate: string;
  organizer: string;
  description: string;
  rsvpCount: number;
  isLiveNow: boolean;
  createdByUid: string;
}

export type FoodKind =
  | 'Sodh Ahar Kitchen'
  | 'Jain Bhojanalaya'
  | 'Pure Veg Restaurant'
  | 'Tiffin Seva';

export interface FoodSpot {
  id: string;
  name: string;
  kind: FoodKind;
  state: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  sodhAharCertified: boolean;
  noRootVeg: boolean;
  chauviharAvailable: boolean;
  timings: string;
  priceRange: string;
  contactPhone: string;
  photoUrl: string;
  avgRating: number;
  source: 'community' | 'google_places';
  createdByUid?: string;
}

export interface DevotionalItem {
  id: string;
  tradition?: JainTradition | 'All';
  title: string;
  titleHi?: string;
  category: 'Mantra' | 'Stavan' | 'Sutra' | 'Pachkhan' | 'Daily Vani';
  categoryHi?: string;
  sutraText: string;
  transliteration: string;
  meaning: string;
  meaningHi?: string;
  tithiNote: string;
  tithiNoteHi?: string;
  choviharTime: string;
  choviharTimeHi?: string;
}

export type ChatChannel = 'general' | 'vihar-alerts' | 'tirth-yatra' | 'sodh-ahar';

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  authorUid: string;
  authorName: string;
  text: string;
  createdAtMs: number;
}

export interface SevaRecipient {
  id: string;
  ownerUid: string;
  ownerName: string;
  entityType: 'trust' | 'temple' | 'event';
  name: string;
  state: string;
  city: string;
  upiId: string;
  bankAccountHolder: string;
  bankInfo: string;
  reg80G: string;
  description: string;
  totalReceivedInr: number;
  createdAtMs: number;
}

export interface DonationReceipt {
  id: string;
  donorUid: string;
  donorName: string;
  targetType: 'temple' | 'event' | 'trust';
  targetId: string;
  targetName: string;
  recipientOwnerUid?: string;
  amountInr: number;
  paymentMethod: 'UPI' | 'Card' | 'NetBanking';
  paymentStatus: 'paid';
  gatewayOrderId: string;
  receiptCode: string;
  createdAtMs: number;
}

export interface LiveStreamItem {
  id: string;
  title: string;
  category: 'Temple Aarti' | 'Snatra Puja' | 'Guru Pravachan' | 'Community Event';
  templeOrVenue: string;
  state: string;
  hostUid: string;
  hostName: string;
  status: 'live' | 'ended';
  viewerCount: number;
  thumbnailUrl: string;
  latestFrameDataUrl?: string | null;
  startedAtMs: number;
}
