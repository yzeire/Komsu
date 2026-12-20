"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  createSharedItem,
  deleteOwnedSharedItem,
  setOwnedItemAvailabilityStatus,
  updateOwnedSharedItem,
} from "@/lib/items/item-service";
import { checkRateLimit, extractClientIdentifier } from "@/lib/ratelimit";
import type { ItemStatusValue } from "@/lib/validations/enums";
import {
  deleteOwnedItemSchema,
  publishItemFormSchema,
  toggleItemAvailabilitySchema,
  updateItemFormSchema,
  validateWithZod,
} from "@/lib/validations";

export interface ItemActionResult {
  ok: boolean;
  message: string;
  itemId?: string;
  status?: ItemStatusValue;
  redirectTo?: string;
  fieldErrors?: Record<string, string[]>;
}

export async function publishItemAction(
  rawInput: unknown,
): Promise<ItemActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Eşya paylaşmak için önce komşu hesabınıza giriş yapmalısınız.",
      redirectTo: "/giris?next=/ilan/ekle",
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

  const parsed = validateWithZod(publishItemFormSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await createSharedItem({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/");
  revalidatePath("/profil");
  revalidatePath(`/komsu/${sessionUser.id}`);
  revalidatePath(`/ilan/${outcome.itemId}`);

  return {
    ok: true,
    itemId: outcome.itemId,
    status: outcome.status,
    message: outcome.message,
    redirectTo: `/ilan/${outcome.itemId}`,
  };
}

export async function updateItemAction(
  rawInput: unknown,
): Promise<ItemActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "İlan düzenlemek için oturum açmanız gerekiyor.",
      redirectTo: "/giris",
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

  const parsed = validateWithZod(updateItemFormSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await updateOwnedSharedItem({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/");
  revalidatePath("/profil");
  revalidatePath(`/komsu/${sessionUser.id}`);
  revalidatePath(`/ilan/${outcome.itemId}`);
  revalidatePath(`/ilan/${outcome.itemId}/duzenle`);

  return {
    ok: true,
    itemId: outcome.itemId,
    status: outcome.status,
    message: outcome.message,
    redirectTo: `/ilan/${outcome.itemId}`,
  };
}

export async function toggleItemAvailabilityAction(
  rawInput: unknown,
): Promise<ItemActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "İlan durumunu değiştirmek için giriş yapmalısınız.",
      redirectTo: "/giris",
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

  const parsed = validateWithZod(toggleItemAvailabilitySchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await setOwnedItemAvailabilityStatus({
    sessionUser,
    itemId: parsed.data.itemId,
    nextStatus: parsed.data.nextStatus,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/");
  revalidatePath("/profil");
  revalidatePath(`/komsu/${sessionUser.id}`);
  revalidatePath(`/ilan/${outcome.itemId}`);

  return {
    ok: true,
    itemId: outcome.itemId,
    status: outcome.status,
    message: outcome.message,
  };
}

export async function deleteItemAction(
  rawInput: unknown,
): Promise<ItemActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "İlan silmek için giriş yapmalısınız.",
      redirectTo: "/giris",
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

  const parsed = validateWithZod(deleteOwnedItemSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await deleteOwnedSharedItem({
    sessionUser,
    itemId: parsed.data.itemId,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/");
  revalidatePath("/profil");
  revalidatePath(`/komsu/${sessionUser.id}`);

  return {
    ok: true,
    itemId: outcome.itemId,
    status: outcome.status,
    message: outcome.message,
    redirectTo: "/profil",
  };
}
