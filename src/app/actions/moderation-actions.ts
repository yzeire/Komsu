"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  submitReport,
  updateModerationReport,
  type ModerationReportView,
} from "@/lib/moderation/report-service";
import { checkRateLimit, extractClientIdentifier } from "@/lib/ratelimit";
import type { ReportStatusValue } from "@/lib/validations/enums";
import {
  moderateReportUpdateSchema,
  submitReportActionSchema,
  validateWithZod,
} from "@/lib/validations";

export interface SubmitReportActionResult {
  ok: boolean;
  message: string;
  reportId?: string;
  status?: ReportStatusValue;
  fieldErrors?: Record<string, string[]>;
}

export interface ModerateReportActionResult {
  ok: boolean;
  message: string;
  report?: ModerationReportView;
  archivedItem?: boolean;
  fieldErrors?: Record<string, string[]>;
}

export async function submitReportAction(
  rawInput: unknown,
): Promise<SubmitReportActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Güvenlik bildirimi göndermek için giriş yapmalısınız.",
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

  const parsed = validateWithZod(submitReportActionSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await submitReport({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/moderasyon");

  return {
    ok: true,
    reportId: outcome.reportId,
    status: outcome.status,
    message: outcome.message,
  };
}

export async function updateModerationReportAction(
  rawInput: unknown,
): Promise<ModerateReportActionResult> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return {
      ok: false,
      message: "Moderasyon işlemi için giriş yapmalısınız.",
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

  const parsed = validateWithZod(moderateReportUpdateSchema, rawInput);
  if (!parsed.ok) {
    return {
      ok: false,
      message: parsed.message,
      fieldErrors: parsed.fieldErrors,
    };
  }

  const outcome = await updateModerationReport({
    sessionUser,
    input: parsed.data,
  });

  if (!outcome.ok) {
    return {
      ok: false,
      message: outcome.message,
    };
  }

  revalidatePath("/moderasyon");
  revalidatePath("/kesfet");
  if (outcome.report.reportedItemId) {
    revalidatePath(`/ilan/${outcome.report.reportedItemId}`);
  }

  return {
    ok: true,
    report: outcome.report,
    archivedItem: outcome.archivedItem,
    message: outcome.message,
  };
}
