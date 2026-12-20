"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  approveBorrowRequest,
  cancelBorrowRequest,
  confirmHandoverWithCode,
  confirmReturnWithCode,
  createBorrowRequest,
  regenerateOneTimeCode,
  rejectBorrowRequest,
  type BorrowRequestView,
} from "@/lib/borrow/borrow-service";
import type { OneTimeCodePhase } from "@/lib/borrow/handover-code";
import { checkRateLimit, extractClientIdentifier } from "@/lib/ratelimit";
import {
  approveBorrowRequestSchema,
  cancelBorrowRequestSchema,
  confirmHandoverSchema,
  confirmReturnSchema,
  createBorrowRequestActionSchema,
  regenerateOneTimeCodeSchema,
  rejectBorrowRequestSchema,
  validateWithZod,
} from "@/lib/validations";

export interface BorrowActionResult {
  ok: boolean;
  message: string;
  request?: BorrowRequestView;
  oneTimeCode?: string;
  codePhase?: OneTimeCodePhase;
  redirectTo?: string;
  fieldErrors?: Record<string, string[]>;
}

function revalidateBorrowPaths(itemId?: string): void {
  revalidatePath("/talepler");
  revalidatePath("/profil");
  revalidatePath("/kesfet");
  if (itemId) {
    revalidatePath(`/ilan/${itemId}`);
  }
}

export async function createBorrowRequestAction(
  rawInput: unknown,
): Promise<BorrowActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Ödünç talebi göndermek için önce giriş yapmalısınız.",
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

  const parsed = validateWithZod(createBorrowRequestActionSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await createBorrowRequest({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidateBorrowPaths(outcome.itemId);
  return {
    ok: true,
    message: outcome.message,
    request: outcome.request,
  };
}

export async function approveBorrowRequestAction(
  rawInput: unknown,
): Promise<BorrowActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Talebi onaylamak için oturum açmanız gerekiyor.",
      redirectTo: "/giris?next=/talepler",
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

  const parsed = validateWithZod(approveBorrowRequestSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await approveBorrowRequest({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidateBorrowPaths(outcome.itemId);
  return {
    ok: true,
    message: outcome.message,
    request: outcome.request,
    oneTimeCode: outcome.oneTimeCode,
    codePhase: outcome.codePhase,
  };
}

export async function rejectBorrowRequestAction(
  rawInput: unknown,
): Promise<BorrowActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Talebi reddetmek için oturum açmanız gerekiyor.",
      redirectTo: "/giris?next=/talepler",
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

  const parsed = validateWithZod(rejectBorrowRequestSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await rejectBorrowRequest({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidateBorrowPaths(outcome.itemId);
  return {
    ok: true,
    message: outcome.message,
    request: outcome.request,
  };
}

export async function cancelBorrowRequestAction(
  rawInput: unknown,
): Promise<BorrowActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Talebi iptal etmek için oturum açmanız gerekiyor.",
      redirectTo: "/giris?next=/talepler",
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

  const parsed = validateWithZod(cancelBorrowRequestSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await cancelBorrowRequest({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidateBorrowPaths(outcome.itemId);
  return {
    ok: true,
    message: outcome.message,
    request: outcome.request,
  };
}

export async function confirmHandoverAction(
  rawInput: unknown,
): Promise<BorrowActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Teslim kodunu doğrulamak için oturum açmanız gerekiyor.",
      redirectTo: "/giris?next=/talepler",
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

  const parsed = validateWithZod(confirmHandoverSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await confirmHandoverWithCode({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidateBorrowPaths(outcome.itemId);
  return {
    ok: true,
    message: outcome.message,
    request: outcome.request,
    oneTimeCode: outcome.oneTimeCode,
    codePhase: outcome.codePhase,
  };
}

export async function confirmReturnAction(
  rawInput: unknown,
): Promise<BorrowActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "İade kodunu doğrulamak için oturum açmanız gerekiyor.",
      redirectTo: "/giris?next=/talepler",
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

  const parsed = validateWithZod(confirmReturnSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await confirmReturnWithCode({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidateBorrowPaths(outcome.itemId);
  return {
    ok: true,
    message: outcome.message,
    request: outcome.request,
  };
}

export async function regenerateOneTimeCodeAction(
  rawInput: unknown,
): Promise<BorrowActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Doğrulama kodu üretmek için oturum açmanız gerekiyor.",
      redirectTo: "/giris?next=/talepler",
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

  const parsed = validateWithZod(regenerateOneTimeCodeSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await regenerateOneTimeCode({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }

  revalidateBorrowPaths(outcome.itemId);
  return {
    ok: true,
    message: outcome.message,
    request: outcome.request,
    oneTimeCode: outcome.oneTimeCode,
    codePhase: outcome.codePhase,
  };
}
