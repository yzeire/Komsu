import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { buildDeterministicSemanticVector768 } from "@/lib/ai/gemini-item-service";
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
  NeedRequestStatusValue,
  NeedUrgencyValue,
  NotificationTypeValue,
  ReportReasonValue,
  ReportStatusValue,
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
  reviewsCount: number;
  completedSharesCount: number;
  isModerator: boolean;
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
  borrowRequestId?: string;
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

export interface LocalReportRecord {
  id: string;
  reporterId: string;
  reportedUserId: string | null;
  reportedItemId: string | null;
  borrowRequestId: string | null;
  reportedMessageId: string | null;
  reason: ReportReasonValue;
  details: string;
  status: ReportStatusValue;
  resolutionNote: string | null;
  resolvedById: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalBorrowRequestRecord {
  id: string;
  itemId: string;
  borrowerId: string;
  lenderId: string;
  status: BorrowRequestStatusValue;
  startDate: Date;
  endDate: Date;
  requestNote: string | null;
  responseNote: string | null;
  handoverCodeHash: string | null;
  handedOverAt: Date | null;
  returnedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalMessageRecord {
  id: string;
  borrowRequestId: string;
  senderId: string;
  content: string;
  isSystemMessage: boolean;
  readAt: Date | null;
  createdAt: Date;
}

export interface LocalNotificationRecord {
  id: string;
  userId: string;
  type: NotificationTypeValue;
  title: string;
  body: string;
  href: string | null;
  borrowRequestId: string | null;
  isRead: boolean;
  readAt: Date | null;
  emailSentAt: Date | null;
  createdAt: Date;
}

export interface LocalNeedRequestRecord {
  id: string;
  requesterId: string;
  title: string;
  description: string;
  category: ItemCategoryValue;
  urgency: NeedUrgencyValue;
  status: NeedRequestStatusValue;
  neededFrom: Date | null;
  neededUntil: Date | null;
  neighborhoodName: string | null;
  districtName: string | null;
  cityName: string | null;
  approxLat: number;
  approxLng: number;
  approxRadiusMeters: number;
  embedding: number[];
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LocalNeedOfferRecord {
  id: string;
  needRequestId: string;
  helperId: string;
  itemId: string | null;
  message: string | null;
  createdAt: Date;
}

interface LocalDevState {
  users: Map<string, LocalUserRecord>;
  items: Map<string, LocalSharedItemSummary>;
  borrowRequests: Map<string, LocalBorrowRequestRecord>;
  messages: Map<string, LocalMessageRecord>;
  notifications: Map<string, LocalNotificationRecord>;
  needRequests: Map<string, LocalNeedRequestRecord>;
  needOffers: Map<string, LocalNeedOfferRecord>;
  borrowHistoryByUser: Map<string, LocalBorrowHistoryEntry[]>;
  reviewsByTargetUser: Map<string, LocalReviewSummary[]>;
  reports: Map<string, LocalReportRecord>;
}

const DEMO_USER_AYSE_ID = "11111111-1111-4111-8111-111111111111";
const DEMO_USER_BURAK_ID = "22222222-2222-4222-8222-222222222222";
const DEMO_USER_SELIN_ID = "33333333-3333-4333-8333-333333333333";
const DEMO_USER_KEREM_ID = "44444444-4444-4444-8444-444444444444";

export function hashPasswordForLocalDev(password: string): string {
  return createHash("sha256").update(`komsu-local:${password}`).digest("hex");
}

function createInitialSeedState(): LocalDevState {
  const users = new Map<string, LocalUserRecord>();
  const items = new Map<string, LocalSharedItemSummary>();
  const borrowRequests = new Map<string, LocalBorrowRequestRecord>();
  const messages = new Map<string, LocalMessageRecord>();
  const notifications = new Map<string, LocalNotificationRecord>();
  const needRequests = new Map<string, LocalNeedRequestRecord>();
  const needOffers = new Map<string, LocalNeedOfferRecord>();
  const borrowHistoryByUser = new Map<string, LocalBorrowHistoryEntry[]>();
  const reviewsByTargetUser = new Map<string, LocalReviewSummary[]>();
  const reports = new Map<string, LocalReportRecord>();

  const caferagaBlurred = blurCoordinates(
    { lat: 40.9879, lng: 29.0268 },
    DEFAULT_PRIVACY_RADIUS_METERS,
  );
  const modaBlurred = blurCoordinates(
    { lat: 40.9834, lng: 29.0285 },
    DEFAULT_PRIVACY_RADIUS_METERS,
  );
  const rasimpasaBlurred = blurCoordinates(
    { lat: 40.9951, lng: 29.0309 },
    DEFAULT_PRIVACY_RADIUS_METERS,
  );
  const abbasagaBlurred = blurCoordinates(
    { lat: 41.0468, lng: 29.0056 },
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
    reviewsCount: 2,
    completedSharesCount: 12,
    isModerator: true,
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
    reviewsCount: 0,
    completedSharesCount: 4,
    isModerator: false,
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

  const selin: LocalUserRecord = {
    id: DEMO_USER_SELIN_ID,
    email: "selin@komsu.local",
    passwordHash: hashPasswordForLocalDev("Komsu2026!"),
    fullName: "Selin Arslan",
    displayName: "Selin A.",
    avatarUrl: null,
    bio: "Rasimpaşa'da kitap, kamp matı ve küçük mutfak aletlerimi komşularla paylaşıyorum.",
    verificationLevel: "NEIGHBORHOOD_VERIFIED",
    trustScore: 4.9,
    reviewsCount: 0,
    completedSharesCount: 9,
    isModerator: false,
    avgResponseMinutes: 18,
    neighborhoodName: "Rasimpaşa",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: rasimpasaBlurred.approxLat,
    approxLng: rasimpasaBlurred.approxLng,
    approxRadiusMeters: rasimpasaBlurred.approxRadiusMeters,
    emailVerifiedAt: new Date("2026-09-20T10:00:00Z"),
    onboardingCompletedAt: new Date("2026-09-20T10:15:00Z"),
    kvkkAcceptedAt: new Date("2026-09-20T09:50:00Z"),
    explicitConsentAt: new Date("2026-09-20T09:50:00Z"),
    kvkkPolicyVersion: CURRENT_KVKK_POLICY_VERSION,
    emailVerificationToken: null,
    createdAt: new Date("2026-09-20T09:50:00Z"),
    updatedAt: new Date("2026-12-08T10:00:00Z"),
  };

  const kerem: LocalUserRecord = {
    id: DEMO_USER_KEREM_ID,
    email: "kerem@komsu.local",
    passwordHash: hashPasswordForLocalDev("Komsu2026!"),
    fullName: "Kerem Demir",
    displayName: "Kerem D.",
    avatarUrl: null,
    bio: "Beşiktaş Abbasağa'da film geceleri için projektör ve doğa sporları ekipmanlarımı ödünç veriyorum.",
    verificationLevel: "PHONE_VERIFIED",
    trustScore: 4.85,
    reviewsCount: 0,
    completedSharesCount: 6,
    isModerator: false,
    avgResponseMinutes: 25,
    neighborhoodName: "Abbasağa",
    districtName: "Beşiktaş",
    cityName: "İstanbul",
    approxLat: abbasagaBlurred.approxLat,
    approxLng: abbasagaBlurred.approxLng,
    approxRadiusMeters: abbasagaBlurred.approxRadiusMeters,
    emailVerifiedAt: new Date("2026-10-18T12:00:00Z"),
    onboardingCompletedAt: new Date("2026-10-18T12:10:00Z"),
    kvkkAcceptedAt: new Date("2026-10-18T11:55:00Z"),
    explicitConsentAt: new Date("2026-10-18T11:55:00Z"),
    kvkkPolicyVersion: CURRENT_KVKK_POLICY_VERSION,
    emailVerificationToken: null,
    createdAt: new Date("2026-10-18T11:55:00Z"),
    updatedAt: new Date("2026-12-10T11:00:00Z"),
  };

  users.set(selin.id, selin);
  users.set(kerem.id, kerem);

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
    aiGeneratedTags: ["matkap", "tamirat", "el-aleti", "montaj"],
    neighborhoodName: "Caferağa",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: caferagaBlurred.approxLat,
    approxLng: caferagaBlurred.approxLng,
    approxRadiusMeters: caferagaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      "Bosch Darbeli Matkap ve Uç Seti Duvar ahşap metal uçlarıyla çantalı darbeli matkap raf perde montajı tamirat el-aleti",
    ),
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
    aiGeneratedTags: ["merdiven", "tamirat", "ev-bakimi", "katlanir"],
    neighborhoodName: "Caferağa",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: caferagaBlurred.approxLat,
    approxLng: caferagaBlurred.approxLng,
    approxRadiusMeters: caferagaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      "4 Basamaklı Katlanır Ev Merdiveni alüminyum kaymaz basamaklı merdiven perde asma boya işleri tamirat",
    ),
    createdAt: new Date("2026-11-03T11:15:00Z"),
  };

  const tentItem: LocalSharedItemSummary = {
    id: "bbbbbbbb-1111-4111-8111-111111111111",
    ownerId: burak.id,
    title: "3 Kişilik Su Geçirmez Kamp Çadırı",
    description:
      "Kurulumu kolay, çift tenteli hafta sonu doğa yürüyüşleri ve bahar/yaz kampı için su geçirmez kamp çadırı.",
    category: "CAMPING",
    condition: "LIKE_NEW",
    sharingType: "BORROW",
    status: "AVAILABLE",
    maxBorrowDays: 7,
    aiGeneratedTags: ["kamp", "çadır", "hafta-sonu", "doga", "outdoor"],
    neighborhoodName: "Moda",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: modaBlurred.approxLat,
    approxLng: modaBlurred.approxLng,
    approxRadiusMeters: modaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      "3 Kişilik Su Geçirmez Kamp Çadırı hafta sonu kamp için çadır doğa yürüyüşü outdoor çift tenteli",
    ),
    createdAt: new Date("2026-11-10T17:00:00Z"),
  };

  const campMatItem: LocalSharedItemSummary = {
    id: "bbbbbbbb-2222-4222-8222-222222222222",
    ownerId: selin.id,
    title: "Isı Yalıtımlı Katlanır Kamp Matı ve Uyku Tulumu",
    description:
      "Hafta sonu kampı ve çadır konaklaması için hafif, su geçirmez alüminyum tabanlı kamp matı ve 3 mevsim uyku tulumu.",
    category: "CAMPING",
    condition: "LIKE_NEW",
    sharingType: "BORROW",
    status: "AVAILABLE",
    maxBorrowDays: 5,
    aiGeneratedTags: ["kamp", "mat", "uyku-tulumu", "çadır", "hafta-sonu"],
    neighborhoodName: "Rasimpaşa",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: rasimpasaBlurred.approxLat,
    approxLng: rasimpasaBlurred.approxLng,
    approxRadiusMeters: rasimpasaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      "Isı Yalıtımlı Katlanır Kamp Matı ve Uyku Tulumu hafta sonu kamp için mat ve çadır konaklama doğa",
    ),
    createdAt: new Date("2026-11-18T14:20:00Z"),
  };

  const coffeeItem: LocalSharedItemSummary = {
    id: "bbbbbbbb-3333-4333-8333-333333333333",
    ownerId: selin.id,
    title: "Filtre Kahve Makinesi ve French Press Seti",
    description:
      "Kalabalık misafirler veya ev toplantıları için 10 fincan kapasiteli filtre kahve makinesi ve cam french press.",
    category: "KITCHEN",
    condition: "GOOD",
    sharingType: "BORROW",
    status: "AVAILABLE",
    maxBorrowDays: 4,
    aiGeneratedTags: ["kahve", "mutfak", "filtre-kahve", "misafir"],
    neighborhoodName: "Rasimpaşa",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: rasimpasaBlurred.approxLat,
    approxLng: rasimpasaBlurred.approxLng,
    approxRadiusMeters: rasimpasaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      "Filtre Kahve Makinesi ve French Press Seti mutfak kahve misafir toplantı ikram",
    ),
    createdAt: new Date("2026-11-24T09:00:00Z"),
  };

  const gardenItem: LocalSharedItemSummary = {
    id: "bbbbbbbb-4444-4444-8444-444444444444",
    ownerId: selin.id,
    title: "Balkon Saksı Değişimi ve Budama Makası Seti",
    description:
      "Çiçek bakımı, saksı toprağı yenileme ve küçük dalları budama için paslanmaz çelik bahçe el aletleri seti.",
    category: "GARDEN",
    condition: "GOOD",
    sharingType: "BOTH",
    status: "AVAILABLE",
    maxBorrowDays: 7,
    aiGeneratedTags: ["bahçe", "balkon", "budama", "bitki"],
    neighborhoodName: "Rasimpaşa",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: rasimpasaBlurred.approxLat,
    approxLng: rasimpasaBlurred.approxLng,
    approxRadiusMeters: rasimpasaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      "Balkon Saksı Değişimi ve Budama Makası Seti bahçe balkon bitki çiçek bakımı budama",
    ),
    createdAt: new Date("2026-12-01T13:45:00Z"),
  };

  const projectorItem: LocalSharedItemSummary = {
    id: "bbbbbbbb-5555-4555-8555-555555555555",
    ownerId: kerem.id,
    title: "Taşınabilir Mini HD Projeksiyon Cihazı",
    description:
      "Açık hava sineması, sunumlar veya arkadaş buluşmaları için HDMI ve kablosuz bağlantılı taşınabilir projeksiyon.",
    category: "ELECTRONICS",
    condition: "LIKE_NEW",
    sharingType: "BORROW",
    status: "AVAILABLE",
    maxBorrowDays: 3,
    aiGeneratedTags: ["projeksiyon", "sinema", "elektronik", "sunum"],
    neighborhoodName: "Abbasağa",
    districtName: "Beşiktaş",
    cityName: "İstanbul",
    approxLat: abbasagaBlurred.approxLat,
    approxLng: abbasagaBlurred.approxLng,
    approxRadiusMeters: abbasagaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      "Taşınabilir Mini HD Projeksiyon Cihazı sinema film gecesi sunum elektronik HDMI",
    ),
    createdAt: new Date("2026-12-05T18:10:00Z"),
  };

  items.set(drillItem.id, drillItem);
  items.set(ladderItem.id, ladderItem);
  items.set(tentItem.id, tentItem);
  items.set(campMatItem.id, campMatItem);
  items.set(coffeeItem.id, coffeeItem);
  items.set(gardenItem.id, gardenItem);
  items.set(projectorItem.id, projectorItem);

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

  const nowSeed = new Date();
  const futureStart = new Date(
    Date.UTC(
      nowSeed.getUTCFullYear(),
      nowSeed.getUTCMonth(),
      nowSeed.getUTCDate() + 4,
    ),
  );
  const futureEnd = new Date(
    Date.UTC(
      nowSeed.getUTCFullYear(),
      nowSeed.getUTCMonth(),
      nowSeed.getUTCDate() + 6,
    ),
  );
  const pendingStart = new Date(
    Date.UTC(
      nowSeed.getUTCFullYear(),
      nowSeed.getUTCMonth(),
      nowSeed.getUTCDate() + 9,
    ),
  );
  const pendingEnd = new Date(
    Date.UTC(
      nowSeed.getUTCFullYear(),
      nowSeed.getUTCMonth(),
      nowSeed.getUTCDate() + 11,
    ),
  );

  // Örnek Faz 7 ödünç talepleri (yerel geliştirme & demo akışı)
  borrowRequests.set("eeeeeeee-1111-4111-8111-111111111111", {
    id: "eeeeeeee-1111-4111-8111-111111111111",
    itemId: drillItem.id,
    borrowerId: burak.id,
    lenderId: ayse.id,
    status: "PENDING",
    startDate: pendingStart,
    endDate: pendingEnd,
    requestNote:
      "Merhaba Ayşe komşum, hafta sonu kitaplık montajı için matkabı 3 günlüğüne ödünç alabilir miyim?",
    responseNote: null,
    handoverCodeHash: null,
    handedOverAt: null,
    returnedAt: null,
    createdAt: new Date(nowSeed.getTime() - 2 * 60 * 60 * 1000),
    updatedAt: new Date(nowSeed.getTime() - 2 * 60 * 60 * 1000),
  });

  borrowRequests.set("eeeeeeee-2222-4222-8222-222222222222", {
    id: "eeeeeeee-2222-4222-8222-222222222222",
    itemId: tentItem.id,
    borrowerId: ayse.id,
    lenderId: burak.id,
    status: "APPROVED",
    startDate: futureStart,
    endDate: futureEnd,
    requestNote: "Cumartesi sabahı Şile kampı için çadırı kullanabilir miyim?",
    responseNote: "Memnuniyetle! Cuma akşamı Moda sahil girişinde buluşabiliriz.",
    handoverCodeHash: null,
    handedOverAt: null,
    returnedAt: null,
    createdAt: new Date(nowSeed.getTime() - 24 * 60 * 60 * 1000),
    updatedAt: new Date(nowSeed.getTime() - 18 * 60 * 60 * 1000),
  });

  // Örnek Faz 8 sohbet mesajları ve uygulama içi bildirimler
  messages.set("ffffffff-1111-4111-8111-111111111111", {
    id: "ffffffff-1111-4111-8111-111111111111",
    borrowRequestId: "eeeeeeee-2222-4222-8222-222222222222",
    senderId: ayse.id,
    content:
      "Merhaba Burak komşum! Kamp çadırını Cuma akşamı 18:00 gibi teslim alabilir miyim?",
    isSystemMessage: false,
    readAt: new Date(nowSeed.getTime() - 17 * 60 * 60 * 1000),
    createdAt: new Date(nowSeed.getTime() - 18 * 60 * 60 * 1000),
  });

  messages.set("ffffffff-2222-4222-8222-222222222222", {
    id: "ffffffff-2222-4222-8222-222222222222",
    borrowRequestId: "eeeeeeee-2222-4222-8222-222222222222",
    senderId: burak.id,
    content:
      "Tabii Ayşe komşum, 18:00 benim için harika. Moda sahil girişinde buluşabiliriz.",
    isSystemMessage: false,
    readAt: null,
    createdAt: new Date(nowSeed.getTime() - 16 * 60 * 60 * 1000),
  });

  notifications.set("99999999-1111-4111-8111-111111111111", {
    id: "99999999-1111-4111-8111-111111111111",
    userId: ayse.id,
    type: "BORROW_REQUEST_CREATED",
    title: "Yeni ödünç talebi geldi",
    body: "Burak D., Bosch 18V Darbeli Akülü Matkap Seti için ödünç talebi gönderdi.",
    href: "/talepler",
    borrowRequestId: "eeeeeeee-1111-4111-8111-111111111111",
    isRead: false,
    readAt: null,
    emailSentAt: new Date(nowSeed.getTime() - 2 * 60 * 60 * 1000),
    createdAt: new Date(nowSeed.getTime() - 2 * 60 * 60 * 1000),
  });

  notifications.set("99999999-2222-4222-8222-222222222222", {
    id: "99999999-2222-4222-8222-222222222222",
    userId: ayse.id,
    type: "NEW_MESSAGE",
    title: "Burak D. size mesaj gönderdi",
    body: "Tabii Ayşe komşum, 18:00 benim için harika. Moda sahil girişinde buluşabiliriz.",
    href: "/mesajlar/eeeeeeee-2222-4222-8222-222222222222",
    borrowRequestId: "eeeeeeee-2222-4222-8222-222222222222",
    isRead: false,
    readAt: null,
    emailSentAt: null,
    createdAt: new Date(nowSeed.getTime() - 16 * 60 * 60 * 1000),
  });

  const seedNeed1Title = "Bu hafta sonu kitaplık montajı için matkap lazım";
  const seedNeed1Desc =
    "Cumartesi öğleden sonra 2 duvar rafı ve kitaplık sabitleyeceğim. 1 günlüğüne darbeli matkap ve 6mm duvar ucu ödünç verebilecek komşu var mı?";
  needRequests.set("77777777-1111-4111-8111-111111111111", {
    id: "77777777-1111-4111-8111-111111111111",
    requesterId: DEMO_USER_SELIN_ID,
    title: seedNeed1Title,
    description: seedNeed1Desc,
    category: "TOOLS",
    urgency: "HIGH",
    status: "OPEN",
    neededFrom: new Date(nowSeed.getTime() + 24 * 60 * 60 * 1000),
    neededUntil: new Date(nowSeed.getTime() + 48 * 60 * 60 * 1000),
    neighborhoodName: "Rasimpaşa",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: rasimpasaBlurred.approxLat,
    approxLng: rasimpasaBlurred.approxLng,
    approxRadiusMeters: rasimpasaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      `${seedNeed1Title} TOOLS Tamirat & El Aletleri ${seedNeed1Desc}`,
    ),
    expiresAt: new Date(nowSeed.getTime() + 7 * 24 * 60 * 60 * 1000),
    createdAt: new Date(nowSeed.getTime() - 3 * 60 * 60 * 1000),
    updatedAt: new Date(nowSeed.getTime() - 3 * 60 * 60 * 1000),
  });

  const seedNeed2Title = "Perde asmak için 4-5 basamaklı katlanır merdiven";
  const seedNeed2Desc =
    "Salon perdelerini yıkayıp tekrar takacağım, birkaç saatliğine güvenli bir ev merdiveni ödünç alabilir miyim?";
  needRequests.set("77777777-2222-4222-8222-222222222222", {
    id: "77777777-2222-4222-8222-222222222222",
    requesterId: DEMO_USER_BURAK_ID,
    title: seedNeed2Title,
    description: seedNeed2Desc,
    category: "TOOLS",
    urgency: "MEDIUM",
    status: "OPEN",
    neededFrom: new Date(nowSeed.getTime() + 2 * 24 * 60 * 60 * 1000),
    neededUntil: new Date(nowSeed.getTime() + 3 * 24 * 60 * 60 * 1000),
    neighborhoodName: "Moda",
    districtName: "Kadıköy",
    cityName: "İstanbul",
    approxLat: modaBlurred.approxLat,
    approxLng: modaBlurred.approxLng,
    approxRadiusMeters: modaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      `${seedNeed2Title} TOOLS Tamirat & El Aletleri ${seedNeed2Desc}`,
    ),
    expiresAt: new Date(nowSeed.getTime() + 7 * 24 * 60 * 60 * 1000),
    createdAt: new Date(nowSeed.getTime() - 8 * 60 * 60 * 1000),
    updatedAt: new Date(nowSeed.getTime() - 8 * 60 * 60 * 1000),
  });

  const seedNeed3Title = "Film gecesi için taşınabilir projektör arıyorum";
  const seedNeed3Desc =
    "Pazar akşamı terasta küçük bir belgesel gösterimi yapacağız. HDMI girişli projektörünü 1 gece paylaşabilecek Beşiktaşlı komşumuz var mı?";
  needRequests.set("77777777-3333-4333-8333-333333333333", {
    id: "77777777-3333-4333-8333-333333333333",
    requesterId: DEMO_USER_KEREM_ID,
    title: seedNeed3Title,
    description: seedNeed3Desc,
    category: "ELECTRONICS",
    urgency: "LOW",
    status: "OPEN",
    neededFrom: new Date(nowSeed.getTime() + 4 * 24 * 60 * 60 * 1000),
    neededUntil: new Date(nowSeed.getTime() + 5 * 24 * 60 * 60 * 1000),
    neighborhoodName: "Abbasağa",
    districtName: "Beşiktaş",
    cityName: "İstanbul",
    approxLat: abbasagaBlurred.approxLat,
    approxLng: abbasagaBlurred.approxLng,
    approxRadiusMeters: abbasagaBlurred.approxRadiusMeters,
    embedding: buildDeterministicSemanticVector768(
      `${seedNeed3Title} ELECTRONICS Elektronik ${seedNeed3Desc}`,
    ),
    expiresAt: new Date(nowSeed.getTime() + 10 * 24 * 60 * 60 * 1000),
    createdAt: new Date(nowSeed.getTime() - 12 * 60 * 60 * 1000),
    updatedAt: new Date(nowSeed.getTime() - 12 * 60 * 60 * 1000),
  });

  const seedReportId = "eeee0001-1111-4111-8111-111111111111";
  reports.set(seedReportId, {
    id: seedReportId,
    reporterId: burak.id,
    reportedUserId: kerem.id,
    reportedItemId: null,
    borrowRequestId: null,
    reportedMessageId: null,
    reason: "NO_SHOW",
    details:
      "Planlanan buluşma saatinde komşumuzla irtibat kuramadık, takvim hatırlatması konusunda incelenmesini rica ederim.",
    status: "OPEN",
    resolutionNote: null,
    resolvedById: null,
    resolvedAt: null,
    createdAt: new Date(nowSeed.getTime() - 4 * 60 * 60 * 1000),
    updatedAt: new Date(nowSeed.getTime() - 4 * 60 * 60 * 1000),
  });

  return {
    users,
    items,
    borrowRequests,
    messages,
    notifications,
    needRequests,
    needOffers,
    borrowHistoryByUser,
    reviewsByTargetUser,
    reports,
  };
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
    reviewsCount: 0,
    completedSharesCount: 0,
    isModerator: false,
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
