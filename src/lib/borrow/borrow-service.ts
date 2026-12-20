import "server-only";
import { randomUUID } from "node:crypto";
import {
  getLocalDevState,
  type LocalBorrowRequestRecord,
} from "@/lib/auth/local-dev-store";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import {
  BLOCKING_REQUEST_STATUSES,
  calculateBorrowDays,
  findConflictingRanges,
  normalizeToUtcDay,
  toIsoDateKey,
  validateBorrowDateRange,
  type BookedDateRange,
} from "@/lib/borrow/calendar-utils";
import {
  generateSixDigitCode,
  getActiveCodePhase,
  hashOneTimeCode,
  verifyOneTimeCode,
  type OneTimeCodePhase,
} from "@/lib/borrow/handover-code";
import {
  canTransitionBorrowRequest,
  getAvailableActionsForRole,
  type BorrowActionKey,
} from "@/lib/borrow/state-machine";
import { emitBorrowLifecycleNotification } from "@/lib/notifications/borrow-notification-hooks";
import { prisma } from "@/lib/prisma";
import { ensureUserProfileProvisioned } from "@/lib/profile/profile-service";
import { getReviewedBorrowRequestIdsByAuthor } from "@/lib/reviews/review-service";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type {
  BorrowRequestStatusValue,
  ItemCategoryValue,
  ItemStatusValue,
} from "@/lib/validations/enums";
import type {
  ApproveBorrowRequestInput,
  CancelBorrowRequestInput,
  ConfirmHandoverInput,
  ConfirmReturnInput,
  CreateBorrowRequestActionInput,
  RegenerateOneTimeCodeInput,
  RejectBorrowRequestInput,
} from "@/lib/validations/borrow";

export interface BorrowRequestView {
  id: string;
  itemId: string;
  itemTitle: string;
  itemCategory: ItemCategoryValue;
  itemImageUrl: string | null;
  itemStatus: ItemStatusValue;
  itemMaxBorrowDays: number;
  role: "LENDER" | "BORROWER";
  counterpartId: string;
  counterpartDisplayName: string;
  counterpartNeighborhood: string | null;
  status: BorrowRequestStatusValue;
  startDateIso: string;
  endDateIso: string;
  durationDays: number;
  requestNote: string | null;
  responseNote: string | null;
  activeCodePhase: OneTimeCodePhase | null;
  handedOverAtIso: string | null;
  returnedAtIso: string | null;
  createdAtIso: string;
  updatedAtIso: string;
  availableActions: BorrowActionKey[];
  hasReviewedByViewer?: boolean;
}

export interface BorrowServiceResult {
  ok: boolean;
  message: string;
  request?: BorrowRequestView;
  itemId?: string;
  oneTimeCode?: string;
  codePhase?: OneTimeCodePhase;
}

export interface UserBorrowRequestsOverview {
  incoming: BorrowRequestView[];
  outgoing: BorrowRequestView[];
}

function buildLocalBorrowRequestView(
  record: LocalBorrowRequestRecord,
  viewerUserId: string,
): BorrowRequestView | null {
  const state = getLocalDevState();
  const item = state.items.get(record.itemId);
  const borrower = state.users.get(record.borrowerId);
  const lender = state.users.get(record.lenderId);
  if (!item || !borrower || !lender) {
    return null;
  }

  const isLender = record.lenderId === viewerUserId;
  const isBorrower = record.borrowerId === viewerUserId;
  if (!isLender && !isBorrower) {
    return null;
  }

  const role = isLender ? "LENDER" : "BORROWER";
  const counterpart = isLender ? borrower : lender;

  return {
    id: record.id,
    itemId: item.id,
    itemTitle: item.title,
    itemCategory: item.category,
    itemImageUrl: item.primaryImage?.publicUrl ?? null,
    itemStatus: item.status,
    itemMaxBorrowDays: item.maxBorrowDays,
    role,
    counterpartId: counterpart.id,
    counterpartDisplayName: counterpart.displayName,
    counterpartNeighborhood: counterpart.neighborhoodName,
    status: record.status,
    startDateIso: toIsoDateKey(record.startDate),
    endDateIso: toIsoDateKey(record.endDate),
    durationDays: calculateBorrowDays(record.startDate, record.endDate),
    requestNote: record.requestNote,
    responseNote: record.responseNote,
    activeCodePhase: getActiveCodePhase(record.handoverCodeHash),
    handedOverAtIso: record.handedOverAt
      ? record.handedOverAt.toISOString()
      : null,
    returnedAtIso: record.returnedAt ? record.returnedAt.toISOString() : null,
    createdAtIso: record.createdAt.toISOString(),
    updatedAtIso: record.updatedAt.toISOString(),
    availableActions: getAvailableActionsForRole(record.status, role),
  };
}

function recalculateLocalItemStatus(itemId: string): void {
  const state = getLocalDevState();
  const item = state.items.get(itemId);
  if (!item || item.status === "PAUSED" || item.status === "ARCHIVED") {
    return;
  }

  const itemRequests = Array.from(state.borrowRequests.values()).filter(
    (req) => req.itemId === itemId,
  );
  if (
    itemRequests.some(
      (req) => req.status === "HANDED_OVER" || req.status === "OVERDUE",
    )
  ) {
    item.status = "BORROWED";
  } else if (itemRequests.some((req) => req.status === "APPROVED")) {
    item.status = "RESERVED";
  } else {
    item.status = "AVAILABLE";
  }
  item.updatedAt = new Date();
}

async function recalculatePrismaItemStatus(itemId: string): Promise<void> {
  const item = await prisma.item.findUnique({
    where: { id: itemId },
    select: { id: true, status: true },
  });
  if (!item || item.status === "PAUSED" || item.status === "ARCHIVED") {
    return;
  }

  const activeStatuses = await prisma.borrowRequest.findMany({
    where: {
      itemId,
      status: { in: ["APPROVED", "HANDED_OVER", "OVERDUE"] },
    },
    select: { status: true },
  });

  let nextStatus: ItemStatusValue = "AVAILABLE";
  if (
    activeStatuses.some(
      (r) => r.status === "HANDED_OVER" || r.status === "OVERDUE",
    )
  ) {
    nextStatus = "BORROWED";
  } else if (activeStatuses.some((r) => r.status === "APPROVED")) {
    nextStatus = "RESERVED";
  }

  if (nextStatus !== item.status) {
    await prisma.item.update({
      where: { id: itemId },
      data: { status: nextStatus },
    });
  }
}

function mapPrismaRecordToView(
  record: {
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
    item: {
      id: string;
      title: string;
      category: ItemCategoryValue;
      status: ItemStatusValue;
      maxBorrowDays: number;
      images: { publicUrl: string }[];
    };
    borrower: {
      id: string;
      displayName: string;
      neighborhoodName: string | null;
    };
    lender: {
      id: string;
      displayName: string;
      neighborhoodName: string | null;
    };
  },
  viewerUserId: string,
): BorrowRequestView | null {
  const isLender = record.lenderId === viewerUserId;
  const isBorrower = record.borrowerId === viewerUserId;
  if (!isLender && !isBorrower) {
    return null;
  }
  const role = isLender ? "LENDER" : "BORROWER";
  const counterpart = isLender ? record.borrower : record.lender;

  return {
    id: record.id,
    itemId: record.item.id,
    itemTitle: record.item.title,
    itemCategory: record.item.category,
    itemImageUrl: record.item.images[0]?.publicUrl ?? null,
    itemStatus: record.item.status,
    itemMaxBorrowDays: record.item.maxBorrowDays,
    role,
    counterpartId: counterpart.id,
    counterpartDisplayName: counterpart.displayName,
    counterpartNeighborhood: counterpart.neighborhoodName,
    status: record.status,
    startDateIso: toIsoDateKey(record.startDate),
    endDateIso: toIsoDateKey(record.endDate),
    durationDays: calculateBorrowDays(record.startDate, record.endDate),
    requestNote: record.requestNote,
    responseNote: record.responseNote,
    activeCodePhase: getActiveCodePhase(record.handoverCodeHash),
    handedOverAtIso: record.handedOverAt
      ? record.handedOverAt.toISOString()
      : null,
    returnedAtIso: record.returnedAt ? record.returnedAt.toISOString() : null,
    createdAtIso: record.createdAt.toISOString(),
    updatedAtIso: record.updatedAt.toISOString(),
    availableActions: getAvailableActionsForRole(record.status, role),
  };
}

const PRISMA_BORROW_INCLUDE = {
  item: {
    select: {
      id: true,
      title: true,
      category: true,
      status: true,
      maxBorrowDays: true,
      images: {
        where: { isPrimary: true },
        select: { publicUrl: true },
        take: 1,
      },
    },
  },
  borrower: {
    select: {
      id: true,
      displayName: true,
      neighborhoodName: true,
    },
  },
  lender: {
    select: {
      id: true,
      displayName: true,
      neighborhoodName: true,
    },
  },
} as const;

/**
 * Bir eşya için takvimde dolu (onaylı/teslim edilmiş) tarih aralıklarını döner.
 * Güvenlik: Kişisel veri (PII) veya talep eden bilgisi asla dönülmez.
 */
export async function getItemBookedDateRanges(
  itemId: string,
): Promise<BookedDateRange[]> {
  if (isDatabaseConfigured()) {
    const rows = await prisma.borrowRequest.findMany({
      where: {
        itemId,
        status: { in: [...BLOCKING_REQUEST_STATUSES] },
      },
      select: {
        startDate: true,
        endDate: true,
        status: true,
      },
      orderBy: { startDate: "asc" },
    });

    return rows.map((row) => ({
      startDateIso: toIsoDateKey(row.startDate),
      endDateIso: toIsoDateKey(row.endDate),
      status: row.status,
    }));
  }

  const state = getLocalDevState();
  return Array.from(state.borrowRequests.values())
    .filter(
      (req) =>
        req.itemId === itemId && BLOCKING_REQUEST_STATUSES.includes(req.status),
    )
    .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
    .map((req) => ({
      startDateIso: toIsoDateKey(req.startDate),
      endDateIso: toIsoDateKey(req.endDate),
      status: req.status,
    }));
}

/**
 * Oturum açmış kullanıcının gelen (lender) ve giden (borrower) tüm ödünç taleplerini listeler.
 */
export async function listBorrowRequestsForUser(
  userId: string,
): Promise<UserBorrowRequestsOverview> {
  if (isDatabaseConfigured()) {
    const rows = await prisma.borrowRequest.findMany({
      where: {
        OR: [{ lenderId: userId }, { borrowerId: userId }],
      },
      include: PRISMA_BORROW_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 60,
    });

    const reviewedIds = await getReviewedBorrowRequestIdsByAuthor(
      userId,
      rows.filter((r) => r.status === "RETURNED").map((r) => r.id),
    );

    const incoming: BorrowRequestView[] = [];
    const outgoing: BorrowRequestView[] = [];
    for (const row of rows) {
      const view = mapPrismaRecordToView(row, userId);
      if (!view) continue;
      view.hasReviewedByViewer = reviewedIds.has(view.id);
      if (view.role === "LENDER") {
        incoming.push(view);
      } else {
        outgoing.push(view);
      }
    }

    return { incoming, outgoing };
  }

  const state = getLocalDevState();
  const records = Array.from(state.borrowRequests.values())
    .filter((req) => req.lenderId === userId || req.borrowerId === userId)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

  const reviewedIds = await getReviewedBorrowRequestIdsByAuthor(
    userId,
    records.filter((r) => r.status === "RETURNED").map((r) => r.id),
  );

  const incoming: BorrowRequestView[] = [];
  const outgoing: BorrowRequestView[] = [];

  for (const record of records) {
    const view = buildLocalBorrowRequestView(record, userId);
    if (!view) continue;
    view.hasReviewedByViewer = reviewedIds.has(view.id);
    if (view.role === "LENDER") {
      incoming.push(view);
    } else {
      outgoing.push(view);
    }
  }

  return { incoming, outgoing };
}

/**
 * Yeni ödünç / paylaşım talebi oluşturur.
 * - Kendi ilanına talep açmayı engeller (IDOR / mantık koruması)
 * - PAUSED / ARCHIVED ilanlara talep açmayı engeller
 * - Tarih aralığı, maxBorrowDays ve takvim çakışmasını sunucu tarafında doğrular
 */
export async function createBorrowRequest(params: {
  sessionUser: AuthenticatedSessionUser;
  input: CreateBorrowRequestActionInput;
}): Promise<BorrowServiceResult> {
  const { sessionUser, input } = params;
  const startDate = normalizeToUtcDay(input.startDate);
  const endDate = normalizeToUtcDay(input.endDate);

  if (isDatabaseConfigured()) {
    await ensureUserProfileProvisioned(sessionUser);

    const item = await prisma.item.findUnique({
      where: { id: input.itemId },
      select: {
        id: true,
        ownerId: true,
        status: true,
        maxBorrowDays: true,
      },
    });

    if (!item || item.status === "ARCHIVED") {
      return {
        ok: false,
        message: "Talep göndermek istediğiniz eşya ilanı bulunamadı.",
      };
    }

    if (item.status === "PAUSED") {
      return {
        ok: false,
        message: "Bu eşya şu anda sahibi tarafından geçici olarak duraklatıldı.",
      };
    }

    if (item.ownerId === sessionUser.id) {
      return {
        ok: false,
        message: "Kendi paylaştığınız eşya için ödünç talebi oluşturamazsınız.",
      };
    }

    const bookedRanges = await getItemBookedDateRanges(item.id);
    const rangeCheck = validateBorrowDateRange({
      startDate,
      endDate,
      maxBorrowDays: item.maxBorrowDays,
      bookedRanges,
    });
    if (!rangeCheck.valid) {
      return {
        ok: false,
        message:
          rangeCheck.error ?? "Seçilen tarih aralığı uygun görünmüyor.",
      };
    }

    // Aynı kullanıcının aynı eşya için çakışan bekleyen talebi olmasın
    const existingPending = await prisma.borrowRequest.findMany({
      where: {
        itemId: item.id,
        borrowerId: sessionUser.id,
        status: "PENDING",
      },
      select: { startDate: true, endDate: true },
    });
    const duplicateOverlap = existingPending.some(
      (req) =>
        normalizeToUtcDay(req.startDate).getTime() <= endDate.getTime() &&
        startDate.getTime() <= normalizeToUtcDay(req.endDate).getTime(),
    );
    if (duplicateOverlap) {
      return {
        ok: false,
        message:
          "Bu tarihler için bu eşyaya zaten onay bekleyen bir talebiniz bulunuyor.",
      };
    }

    const created = await prisma.borrowRequest.create({
      data: {
        itemId: item.id,
        borrowerId: sessionUser.id,
        lenderId: item.ownerId,
        status: "PENDING",
        startDate,
        endDate,
        requestNote: input.requestNote ?? null,
      },
      include: PRISMA_BORROW_INCLUDE,
    });

    const view = mapPrismaRecordToView(created, sessionUser.id);
    await emitBorrowLifecycleNotification({
      eventType: "BORROW_REQUEST_CREATED",
      borrowRequestId: created.id,
      actorUserId: sessionUser.id,
    });
    return {
      ok: true,
      message:
        "Ödünç talebiniz komşunuza iletildi! Onaylandığında 6 haneli teslim kodu hazırlanacaktır.",
      request: view ?? undefined,
      itemId: item.id,
    };
  }

  // Yerel geliştirme mağazası
  const state = getLocalDevState();
  const item = state.items.get(input.itemId);
  if (!item || item.status === "ARCHIVED") {
    return {
      ok: false,
      message: "Talep göndermek istediğiniz eşya ilanı bulunamadı.",
    };
  }

  if (item.status === "PAUSED") {
    return {
      ok: false,
      message: "Bu eşya şu anda sahibi tarafından geçici olarak duraklatıldı.",
    };
  }

  if (item.ownerId === sessionUser.id) {
    return {
      ok: false,
      message: "Kendi paylaştığınız eşya için ödünç talebi oluşturamazsınız.",
    };
  }

  const bookedRanges = await getItemBookedDateRanges(item.id);
  const rangeCheck = validateBorrowDateRange({
    startDate,
    endDate,
    maxBorrowDays: item.maxBorrowDays,
    bookedRanges,
  });
  if (!rangeCheck.valid) {
    return {
      ok: false,
      message: rangeCheck.error ?? "Seçilen tarih aralığı uygun görünmüyor.",
    };
  }

  const hasDuplicatePending = Array.from(state.borrowRequests.values()).some(
    (req) =>
      req.itemId === item.id &&
      req.borrowerId === sessionUser.id &&
      req.status === "PENDING" &&
      normalizeToUtcDay(req.startDate).getTime() <= endDate.getTime() &&
      startDate.getTime() <= normalizeToUtcDay(req.endDate).getTime(),
  );
  if (hasDuplicatePending) {
    return {
      ok: false,
      message:
        "Bu tarihler için bu eşyaya zaten onay bekleyen bir talebiniz bulunuyor.",
    };
  }

  const now = new Date();
  const record: LocalBorrowRequestRecord = {
    id: randomUUID(),
    itemId: item.id,
    borrowerId: sessionUser.id,
    lenderId: item.ownerId,
    status: "PENDING",
    startDate,
    endDate,
    requestNote: input.requestNote ?? null,
    responseNote: null,
    handoverCodeHash: null,
    handedOverAt: null,
    returnedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  state.borrowRequests.set(record.id, record);
  const view = buildLocalBorrowRequestView(record, sessionUser.id);
  await emitBorrowLifecycleNotification({
    eventType: "BORROW_REQUEST_CREATED",
    borrowRequestId: record.id,
    actorUserId: sessionUser.id,
  });

  return {
    ok: true,
    message:
      "Ödünç talebiniz komşunuza iletildi! Onaylandığında 6 haneli teslim kodu hazırlanacaktır.",
    request: view ?? undefined,
    itemId: item.id,
  };
}

/**
 * Eşya sahibi (LENDER) bekleyen talebi onaylar:
 * - IDOR: Yalnızca `lenderId === sessionUser.id`
 * - Çakışma kontrolü: Aynı eşyada onaylı/teslim edilmiş başka taleple çakışmayı reddeder
 * - Tek kullanımlık 6 haneli teslim kodu üretir, hash'leyerek kaydeder ve düz metni yalnızca bir kez döner
 */
export async function approveBorrowRequest(params: {
  sessionUser: AuthenticatedSessionUser;
  input: ApproveBorrowRequestInput;
}): Promise<BorrowServiceResult> {
  const { sessionUser, input } = params;

  if (isDatabaseConfigured()) {
    const existing = await prisma.borrowRequest.findUnique({
      where: { id: input.requestId },
      include: PRISMA_BORROW_INCLUDE,
    });

    if (!existing) {
      return { ok: false, message: "Ödünç talebi bulunamadı." };
    }

    if (existing.lenderId !== sessionUser.id) {
      return {
        ok: false,
        message: "Yalnızca eşya sahibi bu talebi onaylayabilir.",
      };
    }

    const transition = canTransitionBorrowRequest(
      existing.status,
      "APPROVED",
      "LENDER",
    );
    if (!transition.allowed) {
      return {
        ok: false,
        message: transition.reason ?? "Bu talep onaylanamaz.",
      };
    }

    const otherBlocking = await prisma.borrowRequest.findMany({
      where: {
        itemId: existing.itemId,
        id: { not: existing.id },
        status: { in: [...BLOCKING_REQUEST_STATUSES] },
      },
      select: { startDate: true, endDate: true, status: true },
    });

    const conflicts = findConflictingRanges(
      existing.startDate,
      existing.endDate,
      otherBlocking.map((r) => ({
        startDateIso: toIsoDateKey(r.startDate),
        endDateIso: toIsoDateKey(r.endDate),
        status: r.status,
      })),
    );
    if (conflicts.length > 0) {
      return {
        ok: false,
        message:
          "Bu tarihler başka bir onaylı veya teslim edilmiş taleple çakışıyor. Önce çakışan talebi kontrol edin.",
      };
    }

    const handoverCode = generateSixDigitCode();
    const handoverCodeHash = hashOneTimeCode(
      existing.id,
      "handover",
      handoverCode,
    );

    const updated = await prisma.borrowRequest.update({
      where: { id: existing.id },
      data: {
        status: "APPROVED",
        responseNote: input.responseNote ?? existing.responseNote,
        handoverCodeHash,
      },
      include: PRISMA_BORROW_INCLUDE,
    });

    await recalculatePrismaItemStatus(existing.itemId);

    const view = mapPrismaRecordToView(updated, sessionUser.id);
    await emitBorrowLifecycleNotification({
      eventType: "BORROW_REQUEST_APPROVED",
      borrowRequestId: updated.id,
      actorUserId: sessionUser.id,
    });
    return {
      ok: true,
      message:
        "Talep onaylandı! Teslim anında komşunuza vereceğiniz 6 haneli tek kullanımlık teslim kodu oluşturuldu.",
      request: view ?? undefined,
      itemId: existing.itemId,
      oneTimeCode: handoverCode,
      codePhase: "handover",
    };
  }

  const state = getLocalDevState();
  const record = state.borrowRequests.get(input.requestId);
  if (!record) {
    return { ok: false, message: "Ödünç talebi bulunamadı." };
  }

  if (record.lenderId !== sessionUser.id) {
    return {
      ok: false,
      message: "Yalnızca eşya sahibi bu talebi onaylayabilir.",
    };
  }

  const transition = canTransitionBorrowRequest(
    record.status,
    "APPROVED",
    "LENDER",
  );
  if (!transition.allowed) {
    return {
      ok: false,
      message: transition.reason ?? "Bu talep onaylanamaz.",
    };
  }

  const otherBlocking: BookedDateRange[] = Array.from(
    state.borrowRequests.values(),
  )
    .filter(
      (req) =>
        req.itemId === record.itemId &&
        req.id !== record.id &&
        BLOCKING_REQUEST_STATUSES.includes(req.status),
    )
    .map((req) => ({
      startDateIso: toIsoDateKey(req.startDate),
      endDateIso: toIsoDateKey(req.endDate),
      status: req.status,
    }));

  const conflicts = findConflictingRanges(
    record.startDate,
    record.endDate,
    otherBlocking,
  );
  if (conflicts.length > 0) {
    return {
      ok: false,
      message:
        "Bu tarihler başka bir onaylı veya teslim edilmiş taleple çakışıyor. Önce çakışan talebi kontrol edin.",
    };
  }

  const handoverCode = generateSixDigitCode();
  record.status = "APPROVED";
  record.responseNote = input.responseNote ?? record.responseNote;
  record.handoverCodeHash = hashOneTimeCode(
    record.id,
    "handover",
    handoverCode,
  );
  record.updatedAt = new Date();
  recalculateLocalItemStatus(record.itemId);

  const view = buildLocalBorrowRequestView(record, sessionUser.id);
  await emitBorrowLifecycleNotification({
    eventType: "BORROW_REQUEST_APPROVED",
    borrowRequestId: record.id,
    actorUserId: sessionUser.id,
  });
  return {
    ok: true,
    message:
      "Talep onaylandı! Teslim anında komşunuza vereceğiniz 6 haneli tek kullanımlık teslim kodu oluşturuldu.",
    request: view ?? undefined,
    itemId: record.itemId,
    oneTimeCode: handoverCode,
    codePhase: "handover",
  };
}

/**
 * Eşya sahibi (LENDER) bekleyen talebi reddeder.
 */
export async function rejectBorrowRequest(params: {
  sessionUser: AuthenticatedSessionUser;
  input: RejectBorrowRequestInput;
}): Promise<BorrowServiceResult> {
  const { sessionUser, input } = params;

  if (isDatabaseConfigured()) {
    const existing = await prisma.borrowRequest.findUnique({
      where: { id: input.requestId },
      include: PRISMA_BORROW_INCLUDE,
    });
    if (!existing) {
      return { ok: false, message: "Ödünç talebi bulunamadı." };
    }
    if (existing.lenderId !== sessionUser.id) {
      return {
        ok: false,
        message: "Yalnızca eşya sahibi bu talebi reddedebilir.",
      };
    }

    const transition = canTransitionBorrowRequest(
      existing.status,
      "REJECTED",
      "LENDER",
    );
    if (!transition.allowed) {
      return {
        ok: false,
        message: transition.reason ?? "Bu talep reddedilemez.",
      };
    }

    const updated = await prisma.borrowRequest.update({
      where: { id: existing.id },
      data: {
        status: "REJECTED",
        responseNote: input.responseNote ?? existing.responseNote,
        handoverCodeHash: null,
      },
      include: PRISMA_BORROW_INCLUDE,
    });

    const view = mapPrismaRecordToView(updated, sessionUser.id);
    await emitBorrowLifecycleNotification({
      eventType: "BORROW_REQUEST_REJECTED",
      borrowRequestId: updated.id,
      actorUserId: sessionUser.id,
    });
    return {
      ok: true,
      message: "Ödünç talebi reddedildi.",
      request: view ?? undefined,
      itemId: existing.itemId,
    };
  }

  const state = getLocalDevState();
  const record = state.borrowRequests.get(input.requestId);
  if (!record) {
    return { ok: false, message: "Ödünç talebi bulunamadı." };
  }
  if (record.lenderId !== sessionUser.id) {
    return {
      ok: false,
      message: "Yalnızca eşya sahibi bu talebi reddedebilir.",
    };
  }

  const transition = canTransitionBorrowRequest(
    record.status,
    "REJECTED",
    "LENDER",
  );
  if (!transition.allowed) {
    return {
      ok: false,
      message: transition.reason ?? "Bu talep reddedilemez.",
    };
  }

  record.status = "REJECTED";
  record.responseNote = input.responseNote ?? record.responseNote;
  record.handoverCodeHash = null;
  record.updatedAt = new Date();

  const view = buildLocalBorrowRequestView(record, sessionUser.id);
  await emitBorrowLifecycleNotification({
    eventType: "BORROW_REQUEST_REJECTED",
    borrowRequestId: record.id,
    actorUserId: sessionUser.id,
  });
  return {
    ok: true,
    message: "Ödünç talebi reddedildi.",
    request: view ?? undefined,
    itemId: record.itemId,
  };
}

/**
 * Talep iptal etme:
 * - PENDING iken yalnızca BORROWER iptal edebilir
 * - APPROVED iken hem BORROWER hem LENDER teslim öncesinde iptal edebilir
 */
export async function cancelBorrowRequest(params: {
  sessionUser: AuthenticatedSessionUser;
  input: CancelBorrowRequestInput;
}): Promise<BorrowServiceResult> {
  const { sessionUser, input } = params;

  if (isDatabaseConfigured()) {
    const existing = await prisma.borrowRequest.findUnique({
      where: { id: input.requestId },
      include: PRISMA_BORROW_INCLUDE,
    });
    if (!existing) {
      return { ok: false, message: "Ödünç talebi bulunamadı." };
    }

    const actorRole =
      existing.borrowerId === sessionUser.id
        ? "BORROWER"
        : existing.lenderId === sessionUser.id
          ? "LENDER"
          : null;

    if (!actorRole) {
      return {
        ok: false,
        message: "Bu talebi iptal etme yetkiniz bulunmuyor.",
      };
    }

    const transition = canTransitionBorrowRequest(
      existing.status,
      "CANCELLED",
      actorRole,
    );
    if (!transition.allowed) {
      return {
        ok: false,
        message: transition.reason ?? "Bu aşamadaki talep iptal edilemez.",
      };
    }

    const updated = await prisma.borrowRequest.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        responseNote: input.reasonNote ?? existing.responseNote,
        handoverCodeHash: null,
      },
      include: PRISMA_BORROW_INCLUDE,
    });

    await recalculatePrismaItemStatus(existing.itemId);

    const view = mapPrismaRecordToView(updated, sessionUser.id);
    await emitBorrowLifecycleNotification({
      eventType: "BORROW_REQUEST_CANCELLED",
      borrowRequestId: updated.id,
      actorUserId: sessionUser.id,
    });
    return {
      ok: true,
      message: "Ödünç talebi iptal edildi ve takvim yeniden müsait hale getirildi.",
      request: view ?? undefined,
      itemId: existing.itemId,
    };
  }

  const state = getLocalDevState();
  const record = state.borrowRequests.get(input.requestId);
  if (!record) {
    return { ok: false, message: "Ödünç talebi bulunamadı." };
  }

  const actorRole =
    record.borrowerId === sessionUser.id
      ? "BORROWER"
      : record.lenderId === sessionUser.id
        ? "LENDER"
        : null;

  if (!actorRole) {
    return {
      ok: false,
      message: "Bu talebi iptal etme yetkiniz bulunmuyor.",
    };
  }

  const transition = canTransitionBorrowRequest(
    record.status,
    "CANCELLED",
    actorRole,
  );
  if (!transition.allowed) {
    return {
      ok: false,
      message: transition.reason ?? "Bu aşamadaki talep iptal edilemez.",
    };
  }

  record.status = "CANCELLED";
  record.responseNote = input.reasonNote ?? record.responseNote;
  record.handoverCodeHash = null;
  record.updatedAt = new Date();
  recalculateLocalItemStatus(record.itemId);

  const view = buildLocalBorrowRequestView(record, sessionUser.id);
  await emitBorrowLifecycleNotification({
    eventType: "BORROW_REQUEST_CANCELLED",
    borrowRequestId: record.id,
    actorUserId: sessionUser.id,
  });
  return {
    ok: true,
    message:
      "Ödünç talebi iptal edildi ve takvim yeniden müsait hale getirildi.",
    request: view ?? undefined,
    itemId: record.itemId,
  };
}

/**
 * Teslim Alma Onayı (APPROVED -> HANDED_OVER):
 * - IDOR: Yalnızca ödünç alan (BORROWER) eşya sahibinden aldığı 6 haneli kodu girerek onaylar
 * - Tek kullanımlık kod doğrulanır ve anında tüketilip yerine yeni 6 haneli İADE kodu üretilir
 * - Üretilen İADE kodu yalnızca bir kez ödünç alana döner (iade anında eşya sahibine verecek)
 */
export async function confirmHandoverWithCode(params: {
  sessionUser: AuthenticatedSessionUser;
  input: ConfirmHandoverInput;
}): Promise<BorrowServiceResult> {
  const { sessionUser, input } = params;

  if (isDatabaseConfigured()) {
    const existing = await prisma.borrowRequest.findUnique({
      where: { id: input.requestId },
      include: PRISMA_BORROW_INCLUDE,
    });
    if (!existing) {
      return { ok: false, message: "Ödünç talebi bulunamadı." };
    }
    if (existing.borrowerId !== sessionUser.id) {
      return {
        ok: false,
        message: "Teslim alma kodunu yalnızca talebi gönderen komşu girebilir.",
      };
    }

    const transition = canTransitionBorrowRequest(
      existing.status,
      "HANDED_OVER",
      "BORROWER",
    );
    if (!transition.allowed) {
      return {
        ok: false,
        message: transition.reason ?? "Bu talep teslim alma aşamasında değil.",
      };
    }

    const isCodeValid = verifyOneTimeCode(
      existing.id,
      "handover",
      input.code,
      existing.handoverCodeHash,
    );
    if (!isCodeValid) {
      return {
        ok: false,
        message:
          "6 haneli teslim kodu hatalı veya süresi dolmuş. Lütfen eşya sahibinden güncel kodu isteyin.",
      };
    }

    // Tek kullanımlık teslim kodu tüketildi -> iade aşaması için taze 6 haneli iade kodu üret
    const returnCode = generateSixDigitCode();
    const returnCodeHash = hashOneTimeCode(existing.id, "return", returnCode);

    const updated = await prisma.borrowRequest.update({
      where: { id: existing.id },
      data: {
        status: "HANDED_OVER",
        handedOverAt: new Date(),
        handoverCodeHash: returnCodeHash,
      },
      include: PRISMA_BORROW_INCLUDE,
    });

    await recalculatePrismaItemStatus(existing.itemId);

    const view = mapPrismaRecordToView(updated, sessionUser.id);
    await emitBorrowLifecycleNotification({
      eventType: "HANDOVER_CONFIRMED",
      borrowRequestId: updated.id,
      actorUserId: sessionUser.id,
    });
    return {
      ok: true,
      message:
        "Teslim alma karşılıklı olarak doğrulandı! Eşyayı iade ederken sahibine vereceğiniz 6 haneli iade kodunuz hazır.",
      request: view ?? undefined,
      itemId: existing.itemId,
      oneTimeCode: returnCode,
      codePhase: "return",
    };
  }

  const state = getLocalDevState();
  const record = state.borrowRequests.get(input.requestId);
  if (!record) {
    return { ok: false, message: "Ödünç talebi bulunamadı." };
  }
  if (record.borrowerId !== sessionUser.id) {
    return {
      ok: false,
      message: "Teslim alma kodunu yalnızca talebi gönderen komşu girebilir.",
    };
  }

  const transition = canTransitionBorrowRequest(
    record.status,
    "HANDED_OVER",
    "BORROWER",
  );
  if (!transition.allowed) {
    return {
      ok: false,
      message: transition.reason ?? "Bu talep teslim alma aşamasında değil.",
    };
  }

  const isCodeValid = verifyOneTimeCode(
    record.id,
    "handover",
    input.code,
    record.handoverCodeHash,
  );
  if (!isCodeValid) {
    return {
      ok: false,
      message:
        "6 haneli teslim kodu hatalı veya süresi dolmuş. Lütfen eşya sahibinden güncel kodu isteyin.",
    };
  }

  const returnCode = generateSixDigitCode();
  record.status = "HANDED_OVER";
  record.handedOverAt = new Date();
  record.handoverCodeHash = hashOneTimeCode(record.id, "return", returnCode);
  record.updatedAt = new Date();
  recalculateLocalItemStatus(record.itemId);

  const view = buildLocalBorrowRequestView(record, sessionUser.id);
  await emitBorrowLifecycleNotification({
    eventType: "HANDOVER_CONFIRMED",
    borrowRequestId: record.id,
    actorUserId: sessionUser.id,
  });
  return {
    ok: true,
    message:
      "Teslim alma karşılıklı olarak doğrulandı! Eşyayı iade ederken sahibine vereceğiniz 6 haneli iade kodunuz hazır.",
    request: view ?? undefined,
    itemId: record.itemId,
    oneTimeCode: returnCode,
    codePhase: "return",
  };
}

/**
 * İade Onayı (HANDED_OVER | OVERDUE -> RETURNED):
 * - IDOR: Yalnızca eşya sahibi (LENDER) ödünç alandan aldığı 6 haneli iade kodunu girerek onaylar
 * - Tek kullanımlık iade kodu doğrulanır ve sıfırlanır (`handoverCodeHash = null`)
 * - Eşya durumu güncellenir ve her iki komşunun tamamlanan paylaşım sayısı artırılır
 */
export async function confirmReturnWithCode(params: {
  sessionUser: AuthenticatedSessionUser;
  input: ConfirmReturnInput;
}): Promise<BorrowServiceResult> {
  const { sessionUser, input } = params;

  if (isDatabaseConfigured()) {
    const existing = await prisma.borrowRequest.findUnique({
      where: { id: input.requestId },
      include: PRISMA_BORROW_INCLUDE,
    });
    if (!existing) {
      return { ok: false, message: "Ödünç talebi bulunamadı." };
    }
    if (existing.lenderId !== sessionUser.id) {
      return {
        ok: false,
        message: "İade onay kodunu yalnızca eşya sahibi girebilir.",
      };
    }

    const transition = canTransitionBorrowRequest(
      existing.status,
      "RETURNED",
      "LENDER",
    );
    if (!transition.allowed) {
      return {
        ok: false,
        message: transition.reason ?? "Bu talep iade onay aşamasında değil.",
      };
    }

    const isCodeValid = verifyOneTimeCode(
      existing.id,
      "return",
      input.code,
      existing.handoverCodeHash,
    );
    if (!isCodeValid) {
      return {
        ok: false,
        message:
          "6 haneli iade kodu hatalı veya geçersiz. Lütfen eşyayı iade eden komşudan güncel kodu isteyin.",
      };
    }

    const [updated] = await prisma.$transaction([
      prisma.borrowRequest.update({
        where: { id: existing.id },
        data: {
          status: "RETURNED",
          returnedAt: new Date(),
          handoverCodeHash: null,
        },
        include: PRISMA_BORROW_INCLUDE,
      }),
      prisma.user.update({
        where: { id: existing.lenderId },
        data: { completedSharesCount: { increment: 1 } },
      }),
      prisma.user.update({
        where: { id: existing.borrowerId },
        data: { completedSharesCount: { increment: 1 } },
      }),
    ]);

    await recalculatePrismaItemStatus(existing.itemId);

    const view = mapPrismaRecordToView(updated, sessionUser.id);
    await emitBorrowLifecycleNotification({
      eventType: "RETURN_CONFIRMED",
      borrowRequestId: updated.id,
      actorUserId: sessionUser.id,
    });
    return {
      ok: true,
      message:
        "İade karşılıklı olarak doğrulandı! Komşuluk paylaşımı başarıyla tamamlandı.",
      request: view ?? undefined,
      itemId: existing.itemId,
    };
  }

  const state = getLocalDevState();
  const record = state.borrowRequests.get(input.requestId);
  if (!record) {
    return { ok: false, message: "Ödünç talebi bulunamadı." };
  }
  if (record.lenderId !== sessionUser.id) {
    return {
      ok: false,
      message: "İade onay kodunu yalnızca eşya sahibi girebilir.",
    };
  }

  const transition = canTransitionBorrowRequest(
    record.status,
    "RETURNED",
    "LENDER",
  );
  if (!transition.allowed) {
    return {
      ok: false,
      message: transition.reason ?? "Bu talep iade onay aşamasında değil.",
    };
  }

  const isCodeValid = verifyOneTimeCode(
    record.id,
    "return",
    input.code,
    record.handoverCodeHash,
  );
  if (!isCodeValid) {
    return {
      ok: false,
      message:
        "6 haneli iade kodu hatalı veya geçersiz. Lütfen eşyayı iade eden komşudan güncel kodu isteyin.",
    };
  }

  record.status = "RETURNED";
  record.returnedAt = new Date();
  record.handoverCodeHash = null;
  record.updatedAt = new Date();

  const lender = state.users.get(record.lenderId);
  const borrower = state.users.get(record.borrowerId);
  if (lender) lender.completedSharesCount += 1;
  if (borrower) borrower.completedSharesCount += 1;

  recalculateLocalItemStatus(record.itemId);

  const view = buildLocalBorrowRequestView(record, sessionUser.id);
  await emitBorrowLifecycleNotification({
    eventType: "RETURN_CONFIRMED",
    borrowRequestId: record.id,
    actorUserId: sessionUser.id,
  });
  return {
    ok: true,
    message:
      "İade karşılıklı olarak doğrulandı! Komşuluk paylaşımı başarıyla tamamlandı.",
    request: view ?? undefined,
    itemId: record.itemId,
  };
}

/**
 * Tek kullanımlık 6 haneli kodu yeniler (sayfa yenilendiğinde veya kod unutulduğunda):
 * - APPROVED aşamasında yalnızca LENDER yeni teslim kodu ("handover") üretebilir
 * - HANDED_OVER / OVERDUE aşamasında yalnızca BORROWER yeni iade kodu ("return") üretebilir
 */
export async function regenerateOneTimeCode(params: {
  sessionUser: AuthenticatedSessionUser;
  input: RegenerateOneTimeCodeInput;
}): Promise<BorrowServiceResult> {
  const { sessionUser, input } = params;

  if (isDatabaseConfigured()) {
    const existing = await prisma.borrowRequest.findUnique({
      where: { id: input.requestId },
      include: PRISMA_BORROW_INCLUDE,
    });
    if (!existing) {
      return { ok: false, message: "Ödünç talebi bulunamadı." };
    }

    let phase: OneTimeCodePhase | null = null;
    if (existing.status === "APPROVED" && existing.lenderId === sessionUser.id) {
      phase = "handover";
    } else if (
      (existing.status === "HANDED_OVER" || existing.status === "OVERDUE") &&
      existing.borrowerId === sessionUser.id
    ) {
      phase = "return";
    }

    if (!phase) {
      return {
        ok: false,
        message: "Bu aşamada tek kullanımlık doğrulama kodu üretme yetkiniz yok.",
      };
    }

    const freshCode = generateSixDigitCode();
    const freshHash = hashOneTimeCode(existing.id, phase, freshCode);

    const updated = await prisma.borrowRequest.update({
      where: { id: existing.id },
      data: { handoverCodeHash: freshHash },
      include: PRISMA_BORROW_INCLUDE,
    });

    const view = mapPrismaRecordToView(updated, sessionUser.id);
    return {
      ok: true,
      message:
        phase === "handover"
          ? "Yeni 6 haneli teslim kodu üretildi. Önceki kod geçersiz kılındı."
          : "Yeni 6 haneli iade kodu üretildi. Önceki kod geçersiz kılındı.",
      request: view ?? undefined,
      itemId: existing.itemId,
      oneTimeCode: freshCode,
      codePhase: phase,
    };
  }

  const state = getLocalDevState();
  const record = state.borrowRequests.get(input.requestId);
  if (!record) {
    return { ok: false, message: "Ödünç talebi bulunamadı." };
  }

  let phase: OneTimeCodePhase | null = null;
  if (record.status === "APPROVED" && record.lenderId === sessionUser.id) {
    phase = "handover";
  } else if (
    (record.status === "HANDED_OVER" || record.status === "OVERDUE") &&
    record.borrowerId === sessionUser.id
  ) {
    phase = "return";
  }

  if (!phase) {
    return {
      ok: false,
      message: "Bu aşamada tek kullanımlık doğrulama kodu üretme yetkiniz yok.",
    };
  }

  const freshCode = generateSixDigitCode();
  record.handoverCodeHash = hashOneTimeCode(record.id, phase, freshCode);
  record.updatedAt = new Date();

  const view = buildLocalBorrowRequestView(record, sessionUser.id);
  return {
    ok: true,
    message:
      phase === "handover"
        ? "Yeni 6 haneli teslim kodu üretildi. Önceki kod geçersiz kılındı."
        : "Yeni 6 haneli iade kodu üretildi. Önceki kod geçersiz kılındı.",
    request: view ?? undefined,
    itemId: record.itemId,
    oneTimeCode: freshCode,
    codePhase: phase,
  };
}
