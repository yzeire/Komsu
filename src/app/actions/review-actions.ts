"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { checkRateLimit, extractClientIdentifier } from "@/lib/ratelimit";
import {
  submitBorrowReview,
  type DenormalizedUserRatingStats,
  type ReviewItemView,
} from "@/lib/reviews/review-service";
import { submitBorrowReviewSchema, validateWithZod } from "@/lib/validations";

export interface ReviewActionResult {
  ok: boolean;
  message: string;
  review?: ReviewItemView;
  targetStats?: DenormalizedUserRatingStats;
  fieldErrors?: Record<string, string[]>;
}

export async function submitBorrowReviewAction(
  rawInput: unknown,
): Promise<ReviewActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Değerlendirme yapmak için komşu hesabınıza giriş yapmalısınız.",
    };
  }

  const hdrs = await headers();
  const rl = await checkRateLimit(
    "mutation",
    extractClientIdentifier(hdrs, sessionUser.id),
  );
  if (!rl.success) {
    return { ok: false, message: rl.message };
  }

  const parsed = validateWithZod(submitBorrowReviewSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await submitBorrowReview({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/talepler");
  revalidatePath("/profil");
  revalidatePath(`/komsu/${outcome.review.targetUserId}`);

  return {
    ok: true,
    review: outcome.review,
    targetStats: outcome.targetStats,
    message: outcome.message,
  };
}
