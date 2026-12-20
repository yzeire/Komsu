import "server-only";
import { randomUUID } from "node:crypto";
import {
  getLocalDevState,
  type LocalReviewSummary,
} from "@/lib/auth/local-dev-store";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import { sanitizeChatMessageContent } from "@/lib/messaging/message-sanitizer";
import { createNotification } from "@/lib/notifications/notification-service";
import { prisma } from "@/lib/prisma";
import { ensureUserProfileProvisioned } from "@/lib/profile/profile-service";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type { SubmitBorrowReviewInput } from "@/lib/validations/moderation";

export interface ReviewItemView {
  id: string;
  borrowRequestId: string | null;
  authorId: string;
  authorDisplayName: string;
  targetUserId: string;
  itemTitle: string;
  rating: number;
  comment: string | null;
  isOnTime: boolean;
  isItemClean: boolean;
  createdAtIso: string;
}

export interface DenormalizedUserRatingStats {
  trustScore: number;
  reviewsCount: number;
}

export type SubmitReviewResult =
  | {
      ok: true;
      review: ReviewItemView;
      targetStats: DenormalizedUserRatingStats;
      message: string;
    }
  | {
      ok: false;
      code:
        | "NOT_FOUND"
        | "FORBIDDEN"
        | "NOT_RETURNED"
        | "ALREADY_REVIEWED"
        | "SELF_REVIEW_FORBIDDEN";
      message: string;
    };

/**
 * Denormalize edilmiş ortalama puan ve yorum sayısını hesaplar.
 * Değerlendirme yoksa varsayılan başlangıç güven puanı 5.0 döner.
 */
export function calculateDenormalizedRatingStats(
  ratings: readonly number[],
): DenormalizedUserRatingStats {
  const validRatings = ratings.filter(
    (r) => Number.isFinite(r) && r >= 1 && r <= 5,
  );
  if (validRatings.length === 0) {
    return { trustScore: 5.0, reviewsCount: 0 };
  }
  const sum = validRatings.reduce((acc, val) => acc + val, 0);
  const avg = Number((sum / validRatings.length).toFixed(2));
  return {
    trustScore: avg,
    reviewsCount: validRatings.length,
  };
}

/**
 * İade tamamlanmış (`RETURNED`) bir paylaşımın tarafları için iki taraflı
 * 1-5 yıldız puanlama ve kısa yorum kaydeder.
 *
 * Güvenlik kontrolleri:
 * - Yalnızca ilgili `borrowRequest` tarafı (`borrowerId` veya `lenderId`) puan verebilir.
 * - Talep durumu kesinlikle `RETURNED` olmalıdır.
 * - `targetUserId` istemciden değil sunucudan deterministik olarak belirlenir (IDOR koruması).
 * - Aynı kullanıcı aynı paylaşım için ikinci kez puan veremez (`uq_reviews_request_author`).
 * - Hedef kullanıcının `trustScore` ve `reviewsCount` alanları denormalize olarak güncellenir.
 */
export async function submitBorrowReview(params: {
  sessionUser: AuthenticatedSessionUser;
  input: SubmitBorrowReviewInput;
}): Promise<SubmitReviewResult> {
  const { sessionUser, input } = params;
  await ensureUserProfileProvisioned(sessionUser);

  const sanitizedComment = input.comment
    ? sanitizeChatMessageContent(input.comment).cleanContent.slice(0, 500) || null
    : null;

  if (isDatabaseConfigured()) {
    const request = await prisma.borrowRequest.findUnique({
      where: { id: input.borrowRequestId },
      select: {
        id: true,
        status: true,
        borrowerId: true,
        lenderId: true,
        item: { select: { title: true } },
      },
    });

    if (!request) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: "Değerlendirmek istediğiniz paylaşım kaydı bulunamadı.",
      };
    }

    const isBorrower = request.borrowerId === sessionUser.id;
    const isLender = request.lenderId === sessionUser.id;

    if (!isBorrower && !isLender) {
      return {
        ok: false,
        code: "FORBIDDEN",
        message:
          "Yalnızca bizzat taraf olduğunuz paylaşımlar için değerlendirme yapabilirsiniz.",
      };
    }

    if (request.status !== "RETURNED") {
      return {
        ok: false,
        code: "NOT_RETURNED",
        message:
          "Değerlendirme yalnızca iadesi tamamlanmış paylaşımlar için yapılabilir.",
      };
    }

    const targetUserId = isBorrower ? request.lenderId : request.borrowerId;
    if (targetUserId === sessionUser.id) {
      return {
        ok: false,
        code: "SELF_REVIEW_FORBIDDEN",
        message: "Kendi hesabınıza değerlendirme yapamazsınız.",
      };
    }

    const existing = await prisma.review.findUnique({
      where: {
        borrowRequestId_authorId: {
          borrowRequestId: request.id,
          authorId: sessionUser.id,
        },
      },
      select: { id: true },
    });

    if (existing) {
      return {
        ok: false,
        code: "ALREADY_REVIEWED",
        message: "Bu paylaşım için değerlendirmenizi zaten gönderdiniz.",
      };
    }

    const txResult = await prisma.$transaction(async (tx) => {
      const created = await tx.review.create({
        data: {
          borrowRequestId: request.id,
          authorId: sessionUser.id,
          targetUserId,
          rating: input.rating,
          comment: sanitizedComment,
          isOnTime: input.isOnTime,
          isItemClean: input.isItemClean,
        },
        include: {
          author: { select: { displayName: true } },
        },
      });

      const aggregate = await tx.review.aggregate({
        where: { targetUserId },
        _avg: { rating: true },
        _count: { id: true },
      });

      const nextStats: DenormalizedUserRatingStats = {
        trustScore: Number((aggregate._avg.rating ?? 5.0).toFixed(2)),
        reviewsCount: aggregate._count.id,
      };

      await tx.user.update({
        where: { id: targetUserId },
        data: {
          trustScore: nextStats.trustScore,
          reviewsCount: nextStats.reviewsCount,
        },
      });

      return { created, nextStats };
    });

    await createNotification({
      userId: targetUserId,
      type: "REVIEW_RECEIVED",
      title: `${sessionUser.displayName} sizi ${input.rating} yıldızla değerlendirdi`,
      body: sanitizedComment
        ? `"${request.item.title}" paylaşımı için yorum: "${sanitizedComment.slice(0, 120)}"`
        : `"${request.item.title}" paylaşımı sonrası komşuluk puanınız güncellendi.`,
      href: "/profil",
      borrowRequestId: request.id,
    });

    return {
      ok: true,
      review: {
        id: txResult.created.id,
        borrowRequestId: txResult.created.borrowRequestId,
        authorId: txResult.created.authorId,
        authorDisplayName: txResult.created.author.displayName,
        targetUserId: txResult.created.targetUserId,
        itemTitle: request.item.title,
        rating: txResult.created.rating,
        comment: txResult.created.comment,
        isOnTime: txResult.created.isOnTime,
        isItemClean: txResult.created.isItemClean,
        createdAtIso: txResult.created.createdAt.toISOString(),
      },
      targetStats: txResult.nextStats,
      message: "Değerlendirmeniz kaydedildi. Komşuluk güvenine katkınız için teşekkürler!",
    };
  }

  // Local dev fallback store
  const state = getLocalDevState();
  const request = state.borrowRequests.get(input.borrowRequestId);
  if (!request) {
    return {
      ok: false,
      code: "NOT_FOUND",
      message: "Değerlendirmek istediğiniz paylaşım kaydı bulunamadı.",
    };
  }

  const isBorrower = request.borrowerId === sessionUser.id;
  const isLender = request.lenderId === sessionUser.id;

  if (!isBorrower && !isLender) {
    return {
      ok: false,
      code: "FORBIDDEN",
      message:
        "Yalnızca bizzat taraf olduğunuz paylaşımlar için değerlendirme yapabilirsiniz.",
    };
  }

  if (request.status !== "RETURNED") {
    return {
      ok: false,
      code: "NOT_RETURNED",
      message:
        "Değerlendirme yalnızca iadesi tamamlanmış paylaşımlar için yapılabilir.",
    };
  }

  const targetUserId = isBorrower ? request.lenderId : request.borrowerId;
  if (targetUserId === sessionUser.id) {
    return {
      ok: false,
      code: "SELF_REVIEW_FORBIDDEN",
      message: "Kendi hesabınıza değerlendirme yapamazsınız.",
    };
  }

  const existingReviews = state.reviewsByTargetUser.get(targetUserId) ?? [];
  const duplicate = existingReviews.some(
    (rev) =>
      rev.borrowRequestId === request.id && rev.authorId === sessionUser.id,
  );
  if (duplicate) {
    return {
      ok: false,
      code: "ALREADY_REVIEWED",
      message: "Bu paylaşım için değerlendirmenizi zaten gönderdiniz.",
    };
  }

  const item = state.items.get(request.itemId);
  const itemTitle = item?.title ?? "Paylaşılan Eşya";
  const now = new Date();

  const newReview: LocalReviewSummary = {
    id: randomUUID(),
    borrowRequestId: request.id,
    authorId: sessionUser.id,
    authorDisplayName: sessionUser.displayName,
    targetUserId,
    itemTitle,
    rating: input.rating,
    comment: sanitizedComment,
    isOnTime: input.isOnTime,
    isItemClean: input.isItemClean,
    createdAt: now,
  };

  const nextList = [newReview, ...existingReviews];
  state.reviewsByTargetUser.set(targetUserId, nextList);

  const nextStats = calculateDenormalizedRatingStats(
    nextList.map((r) => r.rating),
  );
  const targetUser = state.users.get(targetUserId);
  if (targetUser) {
    targetUser.trustScore = nextStats.trustScore;
    targetUser.reviewsCount = nextStats.reviewsCount;
    targetUser.updatedAt = now;
  }

  await createNotification({
    userId: targetUserId,
    type: "REVIEW_RECEIVED",
    title: `${sessionUser.displayName} sizi ${input.rating} yıldızla değerlendirdi`,
    body: sanitizedComment
      ? `"${itemTitle}" paylaşımı için yorum: "${sanitizedComment.slice(0, 120)}"`
      : `"${itemTitle}" paylaşımı sonrası komşuluk puanınız güncellendi.`,
    href: "/profil",
    borrowRequestId: request.id,
  });

  return {
    ok: true,
    review: {
      id: newReview.id,
      borrowRequestId: newReview.borrowRequestId ?? null,
      authorId: newReview.authorId,
      authorDisplayName: newReview.authorDisplayName,
      targetUserId: newReview.targetUserId,
      itemTitle: newReview.itemTitle,
      rating: newReview.rating,
      comment: newReview.comment,
      isOnTime: newReview.isOnTime,
      isItemClean: newReview.isItemClean,
      createdAtIso: newReview.createdAt.toISOString(),
    },
    targetStats: nextStats,
    message:
      "Değerlendirmeniz kaydedildi. Komşuluk güvenine katkınız için teşekkürler!",
  };
}

/**
 * Bir kullanıcının belirli paylaşım taleplerini daha önce değerlendirip değerlendirmediğini
 * tek sorguda döner (N+1 sorgu önlenir).
 */
export async function getReviewedBorrowRequestIdsByAuthor(
  authorId: string,
  borrowRequestIds: readonly string[],
): Promise<Set<string>> {
  if (borrowRequestIds.length === 0) {
    return new Set<string>();
  }

  if (isDatabaseConfigured()) {
    const rows = await prisma.review.findMany({
      where: {
        authorId,
        borrowRequestId: { in: [...borrowRequestIds] },
      },
      select: { borrowRequestId: true },
    });
    return new Set(rows.map((r) => r.borrowRequestId));
  }

  const state = getLocalDevState();
  const idSet = new Set(borrowRequestIds);
  const reviewed = new Set<string>();
  for (const list of state.reviewsByTargetUser.values()) {
    for (const rev of list) {
      if (
        rev.authorId === authorId &&
        rev.borrowRequestId &&
        idSet.has(rev.borrowRequestId)
      ) {
        reviewed.add(rev.borrowRequestId);
      }
    }
  }
  return reviewed;
}

export async function listReviewsForTargetUser(
  targetUserId: string,
  limit = 20,
): Promise<ReviewItemView[]> {
  const safeLimit = Math.min(50, Math.max(1, limit));

  if (isDatabaseConfigured()) {
    const rows = await prisma.review.findMany({
      where: { targetUserId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: safeLimit,
      include: {
        author: { select: { displayName: true } },
        borrowRequest: {
          select: { item: { select: { title: true } } },
        },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      borrowRequestId: row.borrowRequestId,
      authorId: row.authorId,
      authorDisplayName: row.author.displayName,
      targetUserId: row.targetUserId,
      itemTitle: row.borrowRequest.item.title,
      rating: row.rating,
      comment: row.comment,
      isOnTime: row.isOnTime,
      isItemClean: row.isItemClean,
      createdAtIso: row.createdAt.toISOString(),
    }));
  }

  const state = getLocalDevState();
  const list = state.reviewsByTargetUser.get(targetUserId) ?? [];
  return list.slice(0, safeLimit).map((rev) => ({
    id: rev.id,
    borrowRequestId: rev.borrowRequestId ?? null,
    authorId: rev.authorId,
    authorDisplayName: rev.authorDisplayName,
    targetUserId: rev.targetUserId,
    itemTitle: rev.itemTitle,
    rating: rev.rating,
    comment: rev.comment,
    isOnTime: rev.isOnTime,
    isItemClean: rev.isItemClean,
    createdAtIso: rev.createdAt.toISOString(),
  }));
}
