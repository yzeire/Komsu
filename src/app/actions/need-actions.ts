"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { headers } from "next/headers";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnerDefaultNeighborhoodContext } from "@/lib/items/item-service";
import {
  createNeedRequestWithAiMatching,
  offerToFulfillNeed,
  updateNeedRequestStatus,
  type NeedMatchedItemPreview,
  type NeedOfferView,
  type NeedRequestCardView,
} from "@/lib/needs/need-service";
import { checkRateLimit, extractClientIdentifier } from "@/lib/ratelimit";
import type { NeedRequestStatusValue } from "@/lib/validations/enums";
import type {
  CreateNeedFormInput,
  OfferNeedHelpInput,
  UpdateNeedStatusInput,
} from "@/lib/validations/needs";

export interface CreateNeedActionResult {
  ok: boolean;
  message: string;
  needRequest?: NeedRequestCardView;
  matchedItems?: NeedMatchedItemPreview[];
  notificationsDispatched?: number;
  fieldErrors?: Record<string, string>;
  rateLimited?: boolean;
}

export interface OfferNeedHelpActionResult {
  ok: boolean;
  message: string;
  offer?: NeedOfferView;
  updatedStatus?: NeedRequestStatusValue;
  rateLimited?: boolean;
}

export interface UpdateNeedStatusActionResult {
  ok: boolean;
  message: string;
  status?: NeedRequestStatusValue;
  rateLimited?: boolean;
}

export async function createNeedRequestAction(
  input: CreateNeedFormInput,
): Promise<CreateNeedActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "İhtiyaç ilanı açmak için önce oturum açmalısınız.",
    };
  }

  const hdrs = await headers();
  const rl = await checkRateLimit(
    "mutation",
    extractClientIdentifier(hdrs, sessionUser.id),
  );
  if (!rl.success) {
    return {
      ok: false,
      message: rl.message,
      rateLimited: true,
    };
  }

  const ownerCtx = await getOwnerDefaultNeighborhoodContext(sessionUser);

  const outcome = await createNeedRequestWithAiMatching({
    requesterId: sessionUser.id,
    requesterDisplayName: sessionUser.displayName,
    fallbackCenter: { lat: ownerCtx.approxLat, lng: ownerCtx.approxLng },
    fallbackNeighborhood: {
      neighborhoodName: ownerCtx.neighborhoodName,
      districtName: ownerCtx.districtName,
      cityName: ownerCtx.cityName,
    },
    input,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
      fieldErrors: outcome.fieldErrors,
    };
  }

  revalidatePath("/ihtiyaclar");
  revalidatePath("/");
  try {
    revalidateTag("recommendations");
  } catch {
    // Test ortamında revalidateTag desteklenmeyebilir
  }

  const matchMsg =
    outcome.notificationsDispatched > 0
      ? `İhtiyaç ilanın yayında! Yapay zekâ yakınındaki ${outcome.matchedItems.length} eşyayla eşleştirdi ve ${outcome.notificationsDispatched} komşuna bildirim önerisi gönderdi.`
      : "İhtiyaç ilanın mahallende yayınlandı! Uygun eşyası olan komşular tek tıkla sana ulaşabilir.";

  return {
    ok: true,
    message: matchMsg,
    needRequest: outcome.needRequest,
    matchedItems: outcome.matchedItems,
    notificationsDispatched: outcome.notificationsDispatched,
  };
}

export async function offerNeedHelpAction(
  input: OfferNeedHelpInput,
): Promise<OfferNeedHelpActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Komşuna paylaşım teklifi göndermek için önce giriş yapmalısın.",
    };
  }

  const hdrs = await headers();
  const rl = await checkRateLimit(
    "mutation",
    extractClientIdentifier(hdrs, sessionUser.id),
  );
  if (!rl.success) {
    return {
      ok: false,
      message: rl.message,
      rateLimited: true,
    };
  }

  const outcome = await offerToFulfillNeed({
    helperId: sessionUser.id,
    helperDisplayName: sessionUser.displayName,
    input,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/ihtiyaclar");
  revalidatePath("/");

  return {
    ok: true,
    message:
      "Harika! Komşuna paylaşabileceğin bildirildi. Teşekkürler, mahalle dayanışması seninle güçleniyor.",
    offer: outcome.offer,
    updatedStatus: outcome.updatedStatus,
  };
}

export async function updateNeedStatusAction(
  input: UpdateNeedStatusInput,
): Promise<UpdateNeedStatusActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Bu işlem için oturum açmalısınız.",
    };
  }

  const hdrs = await headers();
  const rl = await checkRateLimit(
    "mutation",
    extractClientIdentifier(hdrs, sessionUser.id),
  );
  if (!rl.success) {
    return {
      ok: false,
      message: rl.message,
      rateLimited: true,
    };
  }

  const outcome = await updateNeedRequestStatus({
    actorUserId: sessionUser.id,
    input,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/ihtiyaclar");
  revalidatePath("/");

  return {
    ok: true,
    message:
      outcome.status === "FULFILLED"
        ? "İhtiyaç ilanı karşılandı olarak işaretlendi!"
        : "İhtiyaç ilanı kapatıldı.",
    status: outcome.status,
  };
}
