import "server-only";
import { createHash, randomUUID } from "node:crypto";
import {
  blurCoordinates,
  DEFAULT_PRIVACY_RADIUS_METERS,
} from "@/lib/security/location-privacy";
import { CURRENT_KVKK_POLICY_VERSION } from "@/lib/validations/auth";
import type {
  BorrowRequestStatusValue,
  ItemCategoryValue,
  ItemConditionValue,
  ItemSharingTypeValue,
  ItemStatusValue,
  VerificationLevelValue,
} from "@/lib/validations/enums";

export interface LocalUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  verificationLevel: VerificationLevelValue;
  trustScore: number;
  completedSharesCount: number;
  avgResponseMinutes: number | null;
  neighborhoodName: string | null;
  districtName: string | null;
  cityName: string | null;
  approxLat: number | null;
  approxLng: number | null;
  approxRadiusMeters: number;
  emailVerifiedAt: Date | null;
  onboardingCompletedAt: Date | null;
  kvkkAcceptedAt: Date | null;
  explicitConsentAt: Date | null;
  kvkkPolicyVersion: string;
  emailVerificationToken: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalItemImageRecord {
  id: string;
  storagePath: string;
  publicUrl: string;
  altText: string;
  mimeType: "image/webp" | "image/jpeg" | "image/png" | "image/avif";
  sizeBytes: number;
  width: number | null;
  height: number | null;
}

export interface LocalSharedItemSummary {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: ItemCategoryValue;
  condition: ItemConditionValue;
  sharingType: ItemSharingTypeValue;
  status: ItemStatusValue;
  maxBorrowDays: number;
  depositNote?: string | null;
  aiGeneratedTags?: string[];
  aiConfidence?: number | null;
  neighborhoodName: string | null;
  districtName?: string | null;
  cityName?: string | null;
  approxLat?: number;
  approxLng?: number;
  approxRadiusMeters?: number;
  embedding?: number[] | null;
  primaryImage?: LocalItemImageRecord | null;
  createdAt: Date;
  updatedAt?: Date;
}

export interface LocalBorrowHistoryEntry {
  id: string;
  itemId: string;
  itemTitle: string;
  itemCategory: ItemCategoryValue;
  role: "LENDER" | "BORROWER";
  counterpartId: string;
  counterpartDisplayName: string;
  status: BorrowRequestStatusValue;
  startDate: Date;
  endDate: Date;
  returnedAt: Date | null;
  reviewRating: number | null;
  reviewComment: string | null;
}

export interface LocalReviewSummary {
  id: string;
  authorId: string;
  authorDisplayName: string;
  targetUserId: string;
  itemTitle: string;
  rating: number;
  comment: string | null;
  isOnTime: boolean;
  isItemClean: boolean;
  createdAt: Date;
}

interface LocalDevState {
  users: Map<string, LocalUserRecord>;
  items: Map<string, LocalSharedItemSummary>;
  borrowHistoryByUser: Map<string, LocalBorrowHistoryEntry[]>;
  reviewsByTargetUser: Map<string, LocalReviewSummary[]>;
}

const DEMO_USER_AYSE_ID = "11111111-1111-4111-8111-111111111111";
const DEMO_USER_BURAK_ID = "22222222-2222-4222-8222-222222222222";

export function hashPasswordForLocalDev(password: string): string {
  return createHash("sha256").update(`komsu-local:${password}`).digest("hex");
}

function createInitialSeedState(): LocalDevState {
  const users = new Map<string, LocalUserRecord>();
  const items = new Map<string, LocalSharedItemSummary>();
  const borrowHistoryByUser = new Map<string, LocalBorrowHistoryEntry[]>();
  const reviewsByTargetUser = new Map<string, LocalReviewSummary[]>();

  const caferagaBlurred = blurCoordinates(
    { lat: 40.9879, lng: 29.0268 },
    DEFAULT_PRIVACY_RADIUS_METERS,
  );
  const modaBlurred = blurCoordinates(
    { lat: 40.9834, lng: 29.0285 },
    DEFAULT_PRIVACY_RADIUS_METERS,
  );

  const ayse: LocalUserRecord = {
    id: DEMO_USER_AYSE_ID,
    email: "ayse@komsu.local",
    passwordHash: hashPasswordForLocalDev("Komsu2026!"),
    fullName: "Ayşe Yılmaz",
    displayName: "Ayşe Y.",
    avatarUrl: null,
    bio: "Hafta sonları ahşap tamiratı ve balkonda bitki bakımıyla ilgileniyorum. El aletlerimi mahalledeki komşularla paylaşmaktan mutluluk duyarım.",
    verificationLevel: "NEIGHBORHOOD_VERIFIED",
    trustScore: 4.95,
    completedSharesCount: 12,
    avgResponseMinutes: 14,
    neighborhoodName: "Caferağa",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: caferagaBlurred.approxLat,
    approxLng: caferagaBlurred.approxLng,
    approxRadiusMeters: caferagaBlurred.approxRadiusMeters,
    emailVerifiedAt: new Date("2026-10-05T10:00:00Z"),
    onboardingCompletedAt: new Date("2026-10-05T10:05:00Z"),
    kvkkAcceptedAt: new Date("2026-10-05T09:58:00Z"),
    explicitConsentAt: new Date("2026-10-05T09:58:00Z"),
    kvkkPolicyVersion: CURRENT_KVKK_POLICY_VERSION,
    emailVerificationToken: null,
    createdAt: new Date("2026-10-05T09:58:00Z"),
    updatedAt: new Date("2026-12-01T12:00:00Z"),
  };

  const burak: LocalUserRecord = {
    id: DEMO_USER_BURAK_ID,
    email: "burak@komsu.local",
    passwordHash: hashPasswordForLocalDev("Komsu2026!"),
    fullName: "Burak Kaya",
    displayName: "Burak K.",
    avatarUrl: null,
    bio: "Kamp ve doğa yürüyüşü ekipmanlarımı yılın büyük kısmında ödünç verebilirim.",
    verificationLevel: "EMAIL_VERIFIED",
    trustScore: 4.8,
    completedSharesCount: 4,
    avgResponseMinutes: 22,
    neighborhoodName: "Moda",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: modaBlurred.approxLat,
    approxLng: modaBlurred.approxLng,
    approxRadiusMeters: modaBlurred.approxRadiusMeters,
    emailVerifiedAt: new Date("2026-11-01T14:00:00Z"),
    onboardingCompletedAt: new Date("2026-11-01T14:10:00Z"),
    kvkkAcceptedAt: new Date("2026-11-01T13:55:00Z"),
    explicitConsentAt: new Date("2026-11-01T13:55:00Z"),
    kvkkPolicyVersion: CURRENT_KVKK_POLICY_VERSION,
    emailVerificationToken: null,
    createdAt: new Date("2026-11-01T13:55:00Z"),
    updatedAt: new Date("2026-12-05T16:00:00Z"),
  };

  users.set(ayse.id, ayse);
  users.set(burak.id, burak);

  const drillItem: LocalSharedItemSummary = {
    id: "aaaaaaaa-1111-4111-8111-111111111111",
    ownerId: ayse.id,
    title: "Bosch Darbeli Matkap ve Uç Seti",
    description:
      "Duvar, ahşap ve metal uçlarıyla birlikte çantalı darbeli matkap. Raf ve perde montajı için idealdir.",
    category: "TOOLS",
    condition: "LIKE_NEW",
    sharingType: "BORROW",
    status: "AVAILABLE",
    maxBorrowDays: 5,
    neighborhoodName: "Caferağa",
    createdAt: new Date("2026-10-12T09:30:00Z"),
  };

  const ladderItem: LocalSharedItemSummary = {
    id: "aaaaaaaa-2222-4222-8222-222222222222",
    ownerId: ayse.id,
    title: "4 Basamaklı Katlanır Ev Merdiveni",
    description:
      "Hafif alüminyum gövdeli, kaymaz basamaklı merdiven. Perde asma ve boya işleri için pratik.",
    category: "TOOLS",
    condition: "GOOD",
    sharingType: "BORROW",
    status: "BORROWED",
    maxBorrowDays: 3,
    neighborhoodName: "Caferağa",
    createdAt: new Date("2026-11-03T11:15:00Z"),
  };

  const tentItem: LocalSharedItemSummary = {
    id: "bbbbbbbb-1111-4111-8111-111111111111",
    ownerId: burak.id,
    title: "3 Kişilik Su Geçirmez Kamp Çadırı",
    description: "Kurulumu kolay, çift tenteli bahar/yaz kamp çadırı.",
    category: "CAMPING",
    condition: "LIKE_NEW",
    sharingType: "BORROW",
    status: "AVAILABLE",
    maxBorrowDays: 7,
    neighborhoodName: "Moda",
    createdAt: new Date("2026-11-10T17:00:00Z"),
  };

  items.set(drillItem.id, drillItem);
  items.set(ladderItem.id, ladderItem);
  items.set(tentItem.id, tentItem);

  borrowHistoryByUser.set(ayse.id, [
    {
      id: "cccccccc-1111-4111-8111-111111111111",
      itemId: drillItem.id,
      itemTitle: drillItem.title,
      itemCategory: drillItem.category,
      role: "LENDER",
      counterpartId: burak.id,
      counterpartDisplayName: burak.displayName,
      status: "RETURNED",
      startDate: new Date("2026-11-20T10:00:00Z"),
      endDate: new Date("2026-11-22T18:00:00Z"),
      returnedAt: new Date("2026-11-22T17:30:00Z"),
      reviewRating: 5,
      reviewComment:
        "Zamanında ve tertemiz teslim aldım, komşuluk dayanışması harikaydı.",
    },
    {
      id: "cccccccc-2222-4222-8222-222222222222",
      itemId: tentItem.id,
      itemTitle: tentItem.title,
      itemCategory: tentItem.category,
      role: "BORROWER",
      counterpartId: burak.id,
      counterpartDisplayName: burak.displayName,
      status: "RETURNED",
      startDate: new Date("2026-11-28T09:00:00Z"),
      endDate: new Date("2026-11-30T20:00:00Z"),
      returnedAt: new Date("2026-11-30T19:15:00Z"),
      reviewRating: 5,
      reviewComment:
        "Hafta sonu kampı için çadır sıfır gibiydi, çok teşekkürler!",
    },
  ]);

  reviewsByTargetUser.set(ayse.id, [
    {
      id: "dddddddd-1111-4111-8111-111111111111",
      authorId: burak.id,
      authorDisplayName: burak.displayName,
      targetUserId: ayse.id,
      itemTitle: drillItem.title,
      rating: 5,
      comment:
        "Ayşe komşum 10 dakika içinde yanıt verdi, matkap tüm uçlarıyla eksiksizdi. Çok teşekkür ederim!",
      isOnTime: true,
      isItemClean: true,
      createdAt: new Date("2026-11-22T18:00:00Z"),
    },
  ]);

  reviewsByTargetUser.set(burak.id, [
    {
      id: "dddddddd-2222-4222-8222-222222222222",
      authorId: ayse.id,
      authorDisplayName: ayse.displayName,
      targetUserId: burak.id,
      itemTitle: drillItem.title,
      rating: 5,
      comment: "Söz verdiği saatte tertemiz şekilde iade etti.",
      isOnTime: true,
      isItemClean: true,
      createdAt: new Date("2026-11-22T18:10:00Z"),
    },
  ]);

  return { users, items, borrowHistoryByUser, reviewsByTargetUser };
}

const globalForLocalStore = globalThis as unknown as {
  komsuLocalDevState?: LocalDevState;
};

export function getLocalDevState(): LocalDevState {
  if (!globalForLocalStore.komsuLocalDevState) {
    globalForLocalStore.komsuLocalDevState = createInitialSeedState();
  }
  return globalForLocalStore.komsuLocalDevState;
}

export function resetLocalDevStateForTest(): void {
  globalForLocalStore.komsuLocalDevState = createInitialSeedState();
}

export function findLocalUserByEmail(email: string): LocalUserRecord | null {
  const normalized = email.trim().toLowerCase();
  for (const user of getLocalDevState().users.values()) {
    if (user.email.toLowerCase() === normalized) {
      return user;
    }
  }
  return null;
}

export function createLocalUserAccount(params: {
  email: string;
  password: string;
  fullName: string;
  displayName: string;
  kvkkAccepted: boolean;
  explicitConsent: boolean;
  autoVerifyEmail?: boolean;
}): { user: LocalUserRecord; verificationToken: string } {
  const state = getLocalDevState();
  const existing = findLocalUserByEmail(params.email);
  if (existing) {
    const err = new Error("User already registered") as Error & {
      code?: string;
    };
    err.code = "user_already_exists";
    throw err;
  }

  const now = new Date();
  const verificationToken = randomUUID();
  const isVerified = Boolean(params.autoVerifyEmail);

  const user: LocalUserRecord = {
    id: randomUUID(),
    email: params.email.trim().toLowerCase(),
    passwordHash: hashPasswordForLocalDev(params.password),
    fullName: params.fullName.trim(),
    displayName: params.displayName.trim(),
    avatarUrl: null,
    bio: null,
    verificationLevel: isVerified ? "EMAIL_VERIFIED" : "UNVERIFIED",
    trustScore: 5.0,
    completedSharesCount: 0,
    avgResponseMinutes: null,
    neighborhoodName: null,
    districtName: null,
    cityName: null,
    approxLat: null,
    approxLng: null,
    approxRadiusMeters: DEFAULT_PRIVACY_RADIUS_METERS,
    emailVerifiedAt: isVerified ? now : null,
    onboardingCompletedAt: null,
    kvkkAcceptedAt: params.kvkkAccepted ? now : null,
    explicitConsentAt: params.explicitConsent ? now : null,
    kvkkPolicyVersion: CURRENT_KVKK_POLICY_VERSION,
    emailVerificationToken: isVerified ? null : verificationToken,
    createdAt: now,
    updatedAt: now,
  };

  state.users.set(user.id, user);
  return { user, verificationToken };
}

export function verifyLocalUserEmailByToken(
  token: string,
): LocalUserRecord | null {
  const state = getLocalDevState();
  for (const user of state.users.values()) {
    if (user.emailVerificationToken && user.emailVerificationToken === token) {
      user.emailVerifiedAt = new Date();
      user.emailVerificationToken = null;
      if (user.verificationLevel === "UNVERIFIED") {
        user.verificationLevel = "EMAIL_VERIFIED";
      }
      user.updatedAt = new Date();
      return user;
    }
  }
  return null;
}
