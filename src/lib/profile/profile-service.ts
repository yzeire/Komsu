import "server-only";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import {
  getLocalDevState,
  type LocalBorrowHistoryEntry,
  type LocalReviewSummary,
  type LocalSharedItemSummary,
} from "@/lib/auth/local-dev-store";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_PRIVACY_RADIUS_METERS,
  prepareNeighborhoodStoragePayload,
} from "@/lib/security/location-privacy";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  isDatabaseConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/server";
import {
  type PublicNeighborProfile,
  sanitizePublicNeighborProfile,
} from "@/lib/trust/trust-badges";
import {
  CURRENT_KVKK_POLICY_VERSION,
  type CompleteOnboardingInput,
  type ProfileEditFormInput,
} from "@/lib/validations/auth";
import type { VerificationLevelValue } from "@/lib/validations/enums";

export interface ProfileSharedItemCardData {
  id: string;
  title: string;
  description: string;
  category: LocalSharedItemSummary["category"];
  condition: LocalSharedItemSummary["condition"];
  sharingType: LocalSharedItemSummary["sharingType"];
  status: LocalSharedItemSummary["status"];
  maxBorrowDays: number;
  depositNote?: string | null;
  aiGeneratedTags?: string[];
  primaryImageUrl?: string | null;
  primaryImageAlt?: string | null;
  neighborhoodName: string | null;
  createdAtIso: string;
}

export interface ProfileBorrowHistoryCardData {
  id: string;
  itemId: string;
  itemTitle: string;
  itemCategory: LocalBorrowHistoryEntry["itemCategory"];
  role: "LENDER" | "BORROWER";
  counterpartId: string;
  counterpartDisplayName: string;
  status: LocalBorrowHistoryEntry["status"];
  startDateIso: string;
  endDateIso: string;
  returnedAtIso: string | null;
  reviewRating: number | null;
  reviewComment: string | null;
}

export interface ProfileReviewCardData {
  id: string;
  authorId: string;
  authorDisplayName: string;
  itemTitle: string;
  rating: number;
  comment: string | null;
  isOnTime: boolean;
  isItemClean: boolean;
  createdAtIso: string;
}

export interface OwnAccountPrivateMeta {
  email: string;
  fullName: string;
  emailVerifiedAtIso: string | null;
  onboardingCompletedAtIso: string | null;
  kvkkAcceptedAtIso: string | null;
  explicitConsentAtIso: string | null;
  kvkkPolicyVersion: string;
}

export interface OwnProfileDashboardData {
  publicProfile: PublicNeighborProfile;
  privateMeta: OwnAccountPrivateMeta;
  sharedItems: ProfileSharedItemCardData[];
  borrowHistory: ProfileBorrowHistoryCardData[];
  receivedReviews: ProfileReviewCardData[];
}

export interface PublicNeighborProfilePageData {
  publicProfile: PublicNeighborProfile;
  sharedItems: ProfileSharedItemCardData[];
  receivedReviews: ProfileReviewCardData[];
}

export interface KvkkPersonalDataExportBundle {
  metadata: {
    exportedAt: string;
    dataController: string;
    legalBasis: string;
    kvkkPolicyVersion: string;
    locationPrivacyPolicy: string;
  };
  account: {
    id: string;
    email: string;
    fullName: string;
    displayName: string;
    bio: string | null;
    verificationLevel: VerificationLevelValue;
    trustScore: number;
    completedSharesCount: number;
    avgResponseMinutes: number | null;
    neighborhood: {
      cityName: string | null;
      districtName: string | null;
      neighborhoodName: string | null;
      approxRadiusMeters: number;
      blurredApproxCoordinates: {
        approxLat: number | null;
        approxLng: number | null;
      };
    };
    consents: {
      emailVerifiedAt: string | null;
      onboardingCompletedAt: string | null;
      kvkkAcceptedAt: string | null;
      explicitConsentAt: string | null;
      kvkkPolicyVersion: string;
    };
    createdAt: string;
  };
  sharedItems: ProfileSharedItemCardData[];
  borrowHistory: ProfileBorrowHistoryCardData[];
  receivedReviews: ProfileReviewCardData[];
}

export async function ensureUserProfileProvisioned(
  sessionUser: AuthenticatedSessionUser,
): Promise<void> {
  const now = new Date();

  if (isDatabaseConfigured()) {
    const existing = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        verificationLevel: true,
        emailVerifiedAt: true,
        kvkkAcceptedAt: true,
        explicitConsentAt: true,
      },
    });

    if (!existing) {
      await prisma.user.create({
        data: {
          id: sessionUser.id,
          email: sessionUser.email,
          fullName: sessionUser.fullName,
          displayName: sessionUser.displayName,
          avatarUrl: sessionUser.avatarUrl,
          verificationLevel: sessionUser.emailVerified
            ? "EMAIL_VERIFIED"
            : "UNVERIFIED",
          emailVerifiedAt: sessionUser.emailVerified ? now : null,
          kvkkAcceptedAt: sessionUser.kvkkAccepted ? now : null,
          explicitConsentAt: sessionUser.explicitConsent ? now : null,
          kvkkPolicyVersion: CURRENT_KVKK_POLICY_VERSION,
        },
      });
    } else if (sessionUser.emailVerified && !existing.emailVerifiedAt) {
      await prisma.user.update({
        where: { id: sessionUser.id },
        data: {
          emailVerifiedAt: now,
          verificationLevel:
            existing.verificationLevel === "UNVERIFIED"
              ? "EMAIL_VERIFIED"
              : existing.verificationLevel,
        },
      });
    }
    return;
  }

  const state = getLocalDevState();
  if (!state.users.has(sessionUser.id)) {
    state.users.set(sessionUser.id, {
      id: sessionUser.id,
      email: sessionUser.email,
      passwordHash: "",
      fullName: sessionUser.fullName,
      displayName: sessionUser.displayName,
      avatarUrl: sessionUser.avatarUrl,
      bio: null,
      verificationLevel: sessionUser.emailVerified
        ? "EMAIL_VERIFIED"
        : "UNVERIFIED",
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
      emailVerifiedAt: sessionUser.emailVerified ? now : null,
      onboardingCompletedAt: null,
      kvkkAcceptedAt: sessionUser.kvkkAccepted ? now : null,
      explicitConsentAt: sessionUser.explicitConsent ? now : null,
      kvkkPolicyVersion: CURRENT_KVKK_POLICY_VERSION,
      emailVerificationToken: null,
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function saveOnboardingOrProfileUpdate(params: {
  userId: string;
  emailVerified: boolean;
  input: CompleteOnboardingInput | ProfileEditFormInput;
  markOnboardingCompleted?: boolean;
}): Promise<void> {
  const safeLocation = prepareNeighborhoodStoragePayload({
    cityName: params.input.cityName,
    districtName: params.input.districtName,
    neighborhoodName: params.input.neighborhoodName,
    rawCoordinates: {
      lat: params.input.location.lat,
      lng: params.input.location.lng,
    },
    radiusMeters: params.input.location.radiusMeters,
  });

  const nextVerificationLevel: VerificationLevelValue = params.emailVerified
    ? "NEIGHBORHOOD_VERIFIED"
    : "UNVERIFIED";

  const now = new Date();

  if (isDatabaseConfigured()) {
    const current = await prisma.user.findUnique({
      where: { id: params.userId },
      select: {
        onboardingCompletedAt: true,
        verificationLevel: true,
      },
    });

    const resolvedLevel: VerificationLevelValue =
      current?.verificationLevel === "PHONE_VERIFIED" ||
      current?.verificationLevel === "NEIGHBORHOOD_VERIFIED"
        ? current.verificationLevel
        : nextVerificationLevel;

    await prisma.user.update({
      where: { id: params.userId },
      data: {
        fullName: params.input.fullName.trim(),
        displayName: params.input.displayName.trim(),
        bio: params.input.bio?.trim() || null,
        cityName: safeLocation.cityName,
        districtName: safeLocation.districtName,
        neighborhoodName: safeLocation.neighborhoodName,
        approxLat: safeLocation.approxLat,
        approxLng: safeLocation.approxLng,
        approxRadiusMeters: safeLocation.approxRadiusMeters,
        verificationLevel: resolvedLevel,
        ...(params.markOnboardingCompleted && !current?.onboardingCompletedAt
          ? { onboardingCompletedAt: now }
          : {}),
      },
    });
  } else {
    const localUser = getLocalDevState().users.get(params.userId);
    if (localUser) {
      localUser.fullName = params.input.fullName.trim();
      localUser.displayName = params.input.displayName.trim();
      localUser.bio = params.input.bio?.trim() || null;
      localUser.cityName = safeLocation.cityName;
      localUser.districtName = safeLocation.districtName;
      localUser.neighborhoodName = safeLocation.neighborhoodName;
      localUser.approxLat = safeLocation.approxLat;
      localUser.approxLng = safeLocation.approxLng;
      localUser.approxRadiusMeters = safeLocation.approxRadiusMeters;
      if (
        localUser.verificationLevel !== "PHONE_VERIFIED" &&
        localUser.verificationLevel !== "NEIGHBORHOOD_VERIFIED"
      ) {
        localUser.verificationLevel = nextVerificationLevel;
      }
      if (params.markOnboardingCompleted && !localUser.onboardingCompletedAt) {
        localUser.onboardingCompletedAt = now;
      }
      localUser.updatedAt = now;
    }
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.updateUser({
        data: {
          full_name: params.input.fullName.trim(),
          display_name: params.input.displayName.trim(),
          ...(params.markOnboardingCompleted
            ? { onboarding_completed: true }
            : {}),
        },
      });
    }
  }
}

export async function getOwnProfileDashboardData(
  sessionUser: AuthenticatedSessionUser,
): Promise<OwnProfileDashboardData | null> {
  await ensureUserProfileProvisioned(sessionUser);

  if (isDatabaseConfigured()) {
    const user = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: {
        id: true,
        email: true,
        fullName: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
        verificationLevel: true,
        trustScore: true,
        reviewsCount: true,
        completedSharesCount: true,
        avgResponseMinutes: true,
        neighborhoodName: true,
        districtName: true,
        cityName: true,
        approxRadiusMeters: true,
        emailVerifiedAt: true,
        onboardingCompletedAt: true,
        kvkkAcceptedAt: true,
        explicitConsentAt: true,
        kvkkPolicyVersion: true,
        createdAt: true,
        items: {
          where: { status: { not: "ARCHIVED" } },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            title: true,
            description: true,
            category: true,
            condition: true,
            sharingType: true,
            status: true,
            maxBorrowDays: true,
            depositNote: true,
            aiGeneratedTags: true,
            neighborhoodName: true,
            createdAt: true,
            images: {
              orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
              take: 1,
              select: { publicUrl: true, altText: true },
            },
          },
        },
        borrowRequestsReceived: {
          orderBy: { createdAt: "desc" },
          take: 15,
          select: {
            id: true,
            itemId: true,
            status: true,
            startDate: true,
            endDate: true,
            returnedAt: true,
            item: { select: { title: true, category: true } },
            borrower: { select: { id: true, displayName: true } },
            reviews: {
              where: { targetUserId: sessionUser.id },
              take: 1,
              select: { rating: true, comment: true },
            },
          },
        },
        borrowRequestsSent: {
          orderBy: { createdAt: "desc" },
          take: 15,
          select: {
            id: true,
            itemId: true,
            status: true,
            startDate: true,
            endDate: true,
            returnedAt: true,
            item: { select: { title: true, category: true } },
            lender: { select: { id: true, displayName: true } },
            reviews: {
              where: { targetUserId: sessionUser.id },
              take: 1,
              select: { rating: true, comment: true },
            },
          },
        },
        reviewsReceived: {
          orderBy: { createdAt: "desc" },
          take: 15,
          select: {
            id: true,
            authorId: true,
            rating: true,
            comment: true,
            isOnTime: true,
            isItemClean: true,
            createdAt: true,
            author: { select: { displayName: true } },
            borrowRequest: {
              select: { item: { select: { title: true } } },
            },
          },
        },
      },
    });

    if (!user) {
      return null;
    }

    const lentHistory: ProfileBorrowHistoryCardData[] =
      user.borrowRequestsReceived.map((req) => ({
        id: req.id,
        itemId: req.itemId,
        itemTitle: req.item.title,
        itemCategory: req.item.category,
        role: "LENDER",
        counterpartId: req.borrower.id,
        counterpartDisplayName: req.borrower.displayName,
        status: req.status,
        startDateIso: req.startDate.toISOString(),
        endDateIso: req.endDate.toISOString(),
        returnedAtIso: req.returnedAt?.toISOString() ?? null,
        reviewRating: req.reviews[0]?.rating ?? null,
        reviewComment: req.reviews[0]?.comment ?? null,
      }));

    const borrowedHistory: ProfileBorrowHistoryCardData[] =
      user.borrowRequestsSent.map((req) => ({
        id: req.id,
        itemId: req.itemId,
        itemTitle: req.item.title,
        itemCategory: req.item.category,
        role: "BORROWER",
        counterpartId: req.lender.id,
        counterpartDisplayName: req.lender.displayName,
        status: req.status,
        startDateIso: req.startDate.toISOString(),
        endDateIso: req.endDate.toISOString(),
        returnedAtIso: req.returnedAt?.toISOString() ?? null,
        reviewRating: req.reviews[0]?.rating ?? null,
        reviewComment: req.reviews[0]?.comment ?? null,
      }));

    const mergedHistory = [...lentHistory, ...borrowedHistory].sort((a, b) =>
      b.startDateIso.localeCompare(a.startDateIso),
    );

    return {
      publicProfile: sanitizePublicNeighborProfile(user),
      privateMeta: {
        email: user.email,
        fullName: user.fullName,
        emailVerifiedAtIso: user.emailVerifiedAt?.toISOString() ?? null,
        onboardingCompletedAtIso:
          user.onboardingCompletedAt?.toISOString() ?? null,
        kvkkAcceptedAtIso: user.kvkkAcceptedAt?.toISOString() ?? null,
        explicitConsentAtIso: user.explicitConsentAt?.toISOString() ?? null,
        kvkkPolicyVersion: user.kvkkPolicyVersion,
      },
      sharedItems: user.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        category: item.category,
        condition: item.condition,
        sharingType: item.sharingType,
        status: item.status,
        maxBorrowDays: item.maxBorrowDays,
        depositNote: item.depositNote,
        aiGeneratedTags: item.aiGeneratedTags,
        primaryImageUrl: item.images[0]?.publicUrl ?? null,
        primaryImageAlt: item.images[0]?.altText ?? null,
        neighborhoodName: item.neighborhoodName,
        createdAtIso: item.createdAt.toISOString(),
      })),
      borrowHistory: mergedHistory,
      receivedReviews: user.reviewsReceived.map((rev) => ({
        id: rev.id,
        authorId: rev.authorId,
        authorDisplayName: rev.author.displayName,
        itemTitle: rev.borrowRequest.item.title,
        rating: rev.rating,
        comment: rev.comment,
        isOnTime: rev.isOnTime,
        isItemClean: rev.isItemClean,
        createdAtIso: rev.createdAt.toISOString(),
      })),
    };
  }

  const state = getLocalDevState();
  const localUser = state.users.get(sessionUser.id);
  if (!localUser) {
    return null;
  }

  const sharedItems = Array.from(state.items.values())
    .filter(
      (item) => item.ownerId === localUser.id && item.status !== "ARCHIVED",
    )
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      category: item.category,
      condition: item.condition,
      sharingType: item.sharingType,
      status: item.status,
      maxBorrowDays: item.maxBorrowDays,
      depositNote: item.depositNote ?? null,
      aiGeneratedTags: item.aiGeneratedTags ?? [],
      primaryImageUrl: item.primaryImage?.publicUrl ?? null,
      primaryImageAlt: item.primaryImage?.altText ?? null,
      neighborhoodName: item.neighborhoodName,
      createdAtIso: item.createdAt.toISOString(),
    }));

  const borrowHistory: ProfileBorrowHistoryCardData[] = (
    state.borrowHistoryByUser.get(localUser.id) ?? []
  ).map((entry) => ({
    id: entry.id,
    itemId: entry.itemId,
    itemTitle: entry.itemTitle,
    itemCategory: entry.itemCategory,
    role: entry.role,
    counterpartId: entry.counterpartId,
    counterpartDisplayName: entry.counterpartDisplayName,
    status: entry.status,
    startDateIso: entry.startDate.toISOString(),
    endDateIso: entry.endDate.toISOString(),
    returnedAtIso: entry.returnedAt?.toISOString() ?? null,
    reviewRating: entry.reviewRating,
    reviewComment: entry.reviewComment,
  }));

  const receivedReviews: ProfileReviewCardData[] = (
    state.reviewsByTargetUser.get(localUser.id) ?? []
  ).map((rev: LocalReviewSummary) => ({
    id: rev.id,
    authorId: rev.authorId,
    authorDisplayName: rev.authorDisplayName,
    itemTitle: rev.itemTitle,
    rating: rev.rating,
    comment: rev.comment,
    isOnTime: rev.isOnTime,
    isItemClean: rev.isItemClean,
    createdAtIso: rev.createdAt.toISOString(),
  }));

  return {
    publicProfile: sanitizePublicNeighborProfile(localUser),
    privateMeta: {
      email: localUser.email,
      fullName: localUser.fullName,
      emailVerifiedAtIso: localUser.emailVerifiedAt?.toISOString() ?? null,
      onboardingCompletedAtIso:
        localUser.onboardingCompletedAt?.toISOString() ?? null,
      kvkkAcceptedAtIso: localUser.kvkkAcceptedAt?.toISOString() ?? null,
      explicitConsentAtIso: localUser.explicitConsentAt?.toISOString() ?? null,
      kvkkPolicyVersion: localUser.kvkkPolicyVersion,
    },
    sharedItems,
    borrowHistory,
    receivedReviews,
  };
}

/**
 * Herkese açık komşu profili:
 * Kesinlikle PII (email, fullName, phoneHash) veya koordinat (approxLat, approxLng) seçmez!
 */
export async function getPublicNeighborProfilePageData(
  neighborId: string,
): Promise<PublicNeighborProfilePageData | null> {
  if (isDatabaseConfigured()) {
    const user = await prisma.user.findFirst({
      where: { id: neighborId, isActive: true },
      select: {
        id: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
        verificationLevel: true,
        trustScore: true,
        reviewsCount: true,
        completedSharesCount: true,
        avgResponseMinutes: true,
        neighborhoodName: true,
        districtName: true,
        cityName: true,
        approxRadiusMeters: true,
        createdAt: true,
        items: {
          where: { status: { notIn: ["ARCHIVED", "PAUSED"] } },
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            title: true,
            description: true,
            category: true,
            condition: true,
            sharingType: true,
            status: true,
            maxBorrowDays: true,
            depositNote: true,
            aiGeneratedTags: true,
            neighborhoodName: true,
            createdAt: true,
            images: {
              orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
              take: 1,
              select: { publicUrl: true, altText: true },
            },
          },
        },
        reviewsReceived: {
          orderBy: { createdAt: "desc" },
          take: 15,
          select: {
            id: true,
            authorId: true,
            rating: true,
            comment: true,
            isOnTime: true,
            isItemClean: true,
            createdAt: true,
            author: { select: { displayName: true } },
            borrowRequest: {
              select: { item: { select: { title: true } } },
            },
          },
        },
      },
    });

    if (!user) {
      return null;
    }

    return {
      publicProfile: sanitizePublicNeighborProfile(user),
      sharedItems: user.items.map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        category: item.category,
        condition: item.condition,
        sharingType: item.sharingType,
        status: item.status,
        maxBorrowDays: item.maxBorrowDays,
        depositNote: item.depositNote,
        aiGeneratedTags: item.aiGeneratedTags,
        primaryImageUrl: item.images[0]?.publicUrl ?? null,
        primaryImageAlt: item.images[0]?.altText ?? null,
        neighborhoodName: item.neighborhoodName,
        createdAtIso: item.createdAt.toISOString(),
      })),
      receivedReviews: user.reviewsReceived.map((rev) => ({
        id: rev.id,
        authorId: rev.authorId,
        authorDisplayName: rev.author.displayName,
        itemTitle: rev.borrowRequest.item.title,
        rating: rev.rating,
        comment: rev.comment,
        isOnTime: rev.isOnTime,
        isItemClean: rev.isItemClean,
        createdAtIso: rev.createdAt.toISOString(),
      })),
    };
  }

  const state = getLocalDevState();
  const localUser = state.users.get(neighborId);
  if (!localUser) {
    return null;
  }

  const sharedItems = Array.from(state.items.values())
    .filter(
      (item) =>
        item.ownerId === localUser.id &&
        item.status !== "ARCHIVED" &&
        item.status !== "PAUSED",
    )
    .map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      category: item.category,
      condition: item.condition,
      sharingType: item.sharingType,
      status: item.status,
      maxBorrowDays: item.maxBorrowDays,
      depositNote: item.depositNote ?? null,
      aiGeneratedTags: item.aiGeneratedTags ?? [],
      primaryImageUrl: item.primaryImage?.publicUrl ?? null,
      primaryImageAlt: item.primaryImage?.altText ?? null,
      neighborhoodName: item.neighborhoodName,
      createdAtIso: item.createdAt.toISOString(),
    }));

  const receivedReviews = (
    state.reviewsByTargetUser.get(localUser.id) ?? []
  ).map((rev) => ({
    id: rev.id,
    authorId: rev.authorId,
    authorDisplayName: rev.authorDisplayName,
    itemTitle: rev.itemTitle,
    rating: rev.rating,
    comment: rev.comment,
    isOnTime: rev.isOnTime,
    isItemClean: rev.isItemClean,
    createdAtIso: rev.createdAt.toISOString(),
  }));

  return {
    publicProfile: sanitizePublicNeighborProfile(localUser),
    sharedItems,
    receivedReviews,
  };
}

/**
 * KVKK Madde 11 kapsamında kullanıcının kendi kişisel verilerini JSON olarak dışa aktarır.
 * Yalnızca doğrulanmış oturum sahibinin `userId`'si ile çağrılır.
 */
export async function exportUserKvkkDataBundle(
  sessionUser: AuthenticatedSessionUser,
): Promise<KvkkPersonalDataExportBundle | null> {
  const dashboard = await getOwnProfileDashboardData(sessionUser);
  if (!dashboard) {
    return null;
  }

  let approxLat: number | null = null;
  let approxLng: number | null = null;

  if (isDatabaseConfigured()) {
    const coords = await prisma.user.findUnique({
      where: { id: sessionUser.id },
      select: { approxLat: true, approxLng: true },
    });
    approxLat = coords?.approxLat ?? null;
    approxLng = coords?.approxLng ?? null;
  } else {
    const local = getLocalDevState().users.get(sessionUser.id);
    approxLat = local?.approxLat ?? null;
    approxLng = local?.approxLng ?? null;
  }

  return {
    metadata: {
      exportedAt: new Date().toISOString(),
      dataController: "KOMŞU Mahalle Dayanışma Platformu",
      legalBasis:
        "6698 Sayılı Kişisel Verilerin Korunması Kanunu (KVKK) Madde 11 Veri Taşınabilirliği ve Bilgi Edinme Hakkı",
      kvkkPolicyVersion: dashboard.privateMeta.kvkkPolicyVersion,
      locationPrivacyPolicy:
        "Platformda hiçbir zaman tam ev adresi veya kesin GPS koordinatı saklanmaz; yalnızca ~500m bulanıklaştırılmış mahalle hücre merkezi tutulur.",
    },
    account: {
      id: dashboard.publicProfile.id,
      email: dashboard.privateMeta.email,
      fullName: dashboard.privateMeta.fullName,
      displayName: dashboard.publicProfile.displayName,
      bio: dashboard.publicProfile.bio,
      verificationLevel: dashboard.publicProfile.verificationLevel,
      trustScore: dashboard.publicProfile.trustScore,
      completedSharesCount: dashboard.publicProfile.completedSharesCount,
      avgResponseMinutes: dashboard.publicProfile.avgResponseMinutes,
      neighborhood: {
        cityName: dashboard.publicProfile.cityName,
        districtName: dashboard.publicProfile.districtName,
        neighborhoodName: dashboard.publicProfile.neighborhoodName,
        approxRadiusMeters: dashboard.publicProfile.approxRadiusMeters,
        blurredApproxCoordinates: {
          approxLat,
          approxLng,
        },
      },
      consents: {
        emailVerifiedAt: dashboard.privateMeta.emailVerifiedAtIso,
        onboardingCompletedAt: dashboard.privateMeta.onboardingCompletedAtIso,
        kvkkAcceptedAt: dashboard.privateMeta.kvkkAcceptedAtIso,
        explicitConsentAt: dashboard.privateMeta.explicitConsentAtIso,
        kvkkPolicyVersion: dashboard.privateMeta.kvkkPolicyVersion,
      },
      createdAt: dashboard.publicProfile.joinedAtIso,
    },
    sharedItems: dashboard.sharedItems,
    borrowHistory: dashboard.borrowHistory,
    receivedReviews: dashboard.receivedReviews,
  };
}

/**
 * KVKK Madde 7 & Madde 11 kapsamında kullanıcının hesabını ve tüm ilişkili
 * kayıtlarını (CASCADE) kalıcı olarak siler.
 */
export async function permanentlyDeleteUserAccount(
  userId: string,
): Promise<void> {
  if (isDatabaseConfigured()) {
    await prisma.user.deleteMany({
      where: { id: userId },
    });
  } else {
    const state = getLocalDevState();
    state.users.delete(userId);
    for (const [itemId, item] of state.items.entries()) {
      if (item.ownerId === userId) {
        state.items.delete(itemId);
      }
    }
    state.borrowHistoryByUser.delete(userId);
    state.reviewsByTargetUser.delete(userId);
  }

  if (isSupabaseConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      await admin.auth.admin.deleteUser(userId);
    } else {
      const supabase = await createSupabaseServerClient();
      await supabase?.auth.signOut();
    }
  }
}
