import type { BorrowRequestStatusValue } from "@/lib/validations/enums";

export type BorrowActorRole = "BORROWER" | "LENDER" | "SYSTEM";

export type BorrowActionKey =
  | "APPROVE"
  | "REJECT"
  | "CANCEL"
  | "CONFIRM_HANDOVER"
  | "CONFIRM_RETURN"
  | "REGENERATE_CODE";

export interface BorrowTransitionRule {
  from: BorrowRequestStatusValue;
  to: BorrowRequestStatusValue;
  allowedActors: readonly BorrowActorRole[];
  requiresCodePhase?: "handover" | "return";
  label: string;
}

/**
 * Faz 7 — Paylaşım / Ödünç Alma Durum Makinesi (State Machine)
 *
 * Akış:
 * PENDING -> APPROVED | REJECTED | CANCELLED
 * APPROVED -> HANDED_OVER | CANCELLED
 * HANDED_OVER -> RETURNED | OVERDUE
 * OVERDUE -> RETURNED
 *
 * Terminal durumlar: RETURNED, REJECTED, CANCELLED
 */
export const BORROW_TRANSITION_RULES: readonly BorrowTransitionRule[] = [
  {
    from: "PENDING",
    to: "APPROVED",
    allowedActors: ["LENDER"],
    label: "Talebi Onayla",
  },
  {
    from: "PENDING",
    to: "REJECTED",
    allowedActors: ["LENDER"],
    label: "Talebi Reddet",
  },
  {
    from: "PENDING",
    to: "CANCELLED",
    allowedActors: ["BORROWER"],
    label: "Talebi İptal Et",
  },
  {
    from: "APPROVED",
    to: "HANDED_OVER",
    allowedActors: ["BORROWER"],
    requiresCodePhase: "handover",
    label: "Teslim Aldım (6 Haneli Kod)",
  },
  {
    from: "APPROVED",
    to: "CANCELLED",
    allowedActors: ["BORROWER", "LENDER"],
    label: "Onaylı Talebi İptal Et",
  },
  {
    from: "HANDED_OVER",
    to: "RETURNED",
    allowedActors: ["LENDER"],
    requiresCodePhase: "return",
    label: "İade Aldım (6 Haneli Kod)",
  },
  {
    from: "HANDED_OVER",
    to: "OVERDUE",
    allowedActors: ["SYSTEM"],
    label: "İade Gecikti",
  },
  {
    from: "OVERDUE",
    to: "RETURNED",
    allowedActors: ["LENDER"],
    requiresCodePhase: "return",
    label: "Gecikmiş İadeyi Onayla (6 Haneli Kod)",
  },
] as const;

export const TERMINAL_BORROW_STATUSES: readonly BorrowRequestStatusValue[] = [
  "RETURNED",
  "REJECTED",
  "CANCELLED",
] as const;

export const ACTIVE_BORROW_STATUSES: readonly BorrowRequestStatusValue[] = [
  "PENDING",
  "APPROVED",
  "HANDED_OVER",
  "OVERDUE",
] as const;

export interface TransitionCheckResult {
  allowed: boolean;
  reason?: string;
  rule?: BorrowTransitionRule;
}

export function isTerminalBorrowStatus(
  status: BorrowRequestStatusValue,
): boolean {
  return TERMINAL_BORROW_STATUSES.includes(status);
}

export function canTransitionBorrowRequest(
  from: BorrowRequestStatusValue,
  to: BorrowRequestStatusValue,
  actor: BorrowActorRole,
): TransitionCheckResult {
  if (from === to) {
    return {
      allowed: false,
      reason: "Talep zaten bu durumda bulunuyor.",
    };
  }

  const rule = BORROW_TRANSITION_RULES.find(
    (item) => item.from === from && item.to === to,
  );

  if (!rule) {
    return {
      allowed: false,
      reason: `Geçersiz durum geçişi: ${from} durumundan ${to} durumuna geçilemez.`,
    };
  }

  if (!rule.allowedActors.includes(actor)) {
    return {
      allowed: false,
      reason: "Bu talep aşamasında bu işlemi yapma yetkiniz bulunmuyor.",
    };
  }

  return {
    allowed: true,
    rule,
  };
}

export function getAvailableActionsForRole(
  status: BorrowRequestStatusValue,
  role: "BORROWER" | "LENDER",
): BorrowActionKey[] {
  const actions: BorrowActionKey[] = [];

  if (status === "PENDING") {
    if (role === "LENDER") {
      actions.push("APPROVE", "REJECT");
    } else {
      actions.push("CANCEL");
    }
  } else if (status === "APPROVED") {
    if (role === "LENDER") {
      actions.push("REGENERATE_CODE", "CANCEL");
    } else {
      actions.push("CONFIRM_HANDOVER", "CANCEL");
    }
  } else if (status === "HANDED_OVER" || status === "OVERDUE") {
    if (role === "LENDER") {
      actions.push("CONFIRM_RETURN");
    } else {
      actions.push("REGENERATE_CODE");
    }
  }

  return actions;
}

export interface BorrowTimelineStep {
  key: "PENDING" | "APPROVED" | "HANDED_OVER" | "RETURNED";
  title: string;
  shortDescription: string;
}

export const BORROW_TIMELINE_STEPS: readonly BorrowTimelineStep[] = [
  {
    key: "PENDING",
    title: "Talep Gönderildi",
    shortDescription: "Eşya sahibinin onayı bekleniyor",
  },
  {
    key: "APPROVED",
    title: "Onaylandı",
    shortDescription: "6 haneli teslim kodu hazırlandı",
  },
  {
    key: "HANDED_OVER",
    title: "Teslim Alındı",
    shortDescription: "Eşya komşu kullanımında",
  },
  {
    key: "RETURNED",
    title: "İade Tamamlandı",
    shortDescription: "Paylaşım güvenle sonlandı",
  },
] as const;

export function getTimelineStepIndex(
  status: BorrowRequestStatusValue,
): number {
  switch (status) {
    case "PENDING":
      return 0;
    case "APPROVED":
      return 1;
    case "HANDED_OVER":
    case "OVERDUE":
      return 2;
    case "RETURNED":
      return 3;
    case "REJECTED":
    case "CANCELLED":
      return -1;
  }
}
