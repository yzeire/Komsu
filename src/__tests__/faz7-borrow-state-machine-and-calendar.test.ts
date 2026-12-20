import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  getLocalDevState,
  resetLocalDevStateForTest,
} from "@/lib/auth/local-dev-store";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import {
  approveBorrowRequest,
  cancelBorrowRequest,
  confirmHandoverWithCode,
  confirmReturnWithCode,
  createBorrowRequest,
  getItemBookedDateRanges,
  listBorrowRequestsForUser,
  regenerateOneTimeCode,
  rejectBorrowRequest,
} from "@/lib/borrow/borrow-service";
import {
  buildMonthCalendarGrid,
  calculateBorrowDays,
  doDateRangesOverlap,
  validateBorrowDateRange,
} from "@/lib/borrow/calendar-utils";
import {
  generateSixDigitCode,
  getActiveCodePhase,
  hashOneTimeCode,
  verifyOneTimeCode,
} from "@/lib/borrow/handover-code";
import {
  canTransitionBorrowRequest,
  getAvailableActionsForRole,
  getTimelineStepIndex,
  isTerminalBorrowStatus,
} from "@/lib/borrow/state-machine";
import { isProtectedPathname } from "@/lib/supabase/middleware";
import {
  approveBorrowRequestSchema,
  confirmHandoverSchema,
  confirmReturnSchema,
  createBorrowRequestActionSchema,
  validateWithZod,
} from "@/lib/validations";

const AYSE_SESSION: AuthenticatedSessionUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "ayse@komsu.local",
  fullName: "Ayşe Yılmaz",
  displayName: "Ayşe Y.",
  emailVerified: true,
  onboardingCompleted: true,
  avatarUrl: null,
  kvkkAccepted: true,
  explicitConsent: true,
  authMode: "local-fallback",
};

const BURAK_SESSION: AuthenticatedSessionUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "burak@komsu.local",
  fullName: "Burak Kaya",
  displayName: "Burak K.",
  emailVerified: true,
  onboardingCompleted: true,
  avatarUrl: null,
  kvkkAccepted: true,
  explicitConsent: true,
  authMode: "local-fallback",
};

const SELIN_SESSION: AuthenticatedSessionUser = {
  id: "33333333-3333-4333-8333-333333333333",
  email: "selin@komsu.local",
  fullName: "Selin Demir",
  displayName: "Selin D.",
  emailVerified: true,
  onboardingCompleted: true,
  avatarUrl: null,
  kvkkAccepted: true,
  explicitConsent: true,
  authMode: "local-fallback",
};

function isoDaysFromNow(days: number): string {
  const now = new Date();
  const target = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + days,
    ),
  );
  return target.toISOString().slice(0, 10);
}

describe("Faz 7 — Ödünç Durum Makinesi, Takvim Çakışması, 6 Haneli Kod ve IDOR Koruması", () => {
  beforeEach(() => {
    resetLocalDevStateForTest();
  });

  it("durum makinesi tüm geçerli geçişleri onaylar ve geçersiz/yetkisiz geçişleri engeller", () => {
    expect(canTransitionBorrowRequest("PENDING", "APPROVED", "LENDER").allowed).toBe(true);
    expect(canTransitionBorrowRequest("PENDING", "REJECTED", "LENDER").allowed).toBe(true);
    expect(canTransitionBorrowRequest("PENDING", "CANCELLED", "BORROWER").allowed).toBe(true);
    expect(canTransitionBorrowRequest("APPROVED", "HANDED_OVER", "BORROWER").allowed).toBe(true);
    expect(canTransitionBorrowRequest("APPROVED", "CANCELLED", "LENDER").allowed).toBe(true);
    expect(canTransitionBorrowRequest("APPROVED", "CANCELLED", "BORROWER").allowed).toBe(true);
    expect(canTransitionBorrowRequest("HANDED_OVER", "RETURNED", "LENDER").allowed).toBe(true);
    expect(canTransitionBorrowRequest("OVERDUE", "RETURNED", "LENDER").allowed).toBe(true);

    // Yetkisiz rol denemeleri
    expect(canTransitionBorrowRequest("PENDING", "APPROVED", "BORROWER").allowed).toBe(false);
    expect(canTransitionBorrowRequest("PENDING", "CANCELLED", "LENDER").allowed).toBe(false);
    expect(canTransitionBorrowRequest("APPROVED", "HANDED_OVER", "LENDER").allowed).toBe(false);
    expect(canTransitionBorrowRequest("HANDED_OVER", "RETURNED", "BORROWER").allowed).toBe(false);

    // Geçersiz atlama ve terminal durumlar
    expect(canTransitionBorrowRequest("PENDING", "RETURNED", "LENDER").allowed).toBe(false);
    expect(canTransitionBorrowRequest("RETURNED", "CANCELLED", "LENDER").allowed).toBe(false);
    expect(canTransitionBorrowRequest("REJECTED", "APPROVED", "LENDER").allowed).toBe(false);

    expect(isTerminalBorrowStatus("RETURNED")).toBe(true);
    expect(isTerminalBorrowStatus("REJECTED")).toBe(true);
    expect(isTerminalBorrowStatus("CANCELLED")).toBe(true);
    expect(isTerminalBorrowStatus("HANDED_OVER")).toBe(false);

    expect(getTimelineStepIndex("PENDING")).toBe(0);
    expect(getTimelineStepIndex("APPROVED")).toBe(1);
    expect(getTimelineStepIndex("HANDED_OVER")).toBe(2);
    expect(getTimelineStepIndex("RETURNED")).toBe(3);
    expect(getTimelineStepIndex("CANCELLED")).toBe(-1);

    expect(getAvailableActionsForRole("PENDING", "LENDER")).toEqual(["APPROVE", "REJECT"]);
    expect(getAvailableActionsForRole("APPROVED", "BORROWER")).toEqual(["CONFIRM_HANDOVER", "CANCEL"]);
  });

  it("tarih aralığı çakışma kontrolü ve takvim hücre üretimi doğru çalışır", () => {
    expect(doDateRangesOverlap("2026-12-22", "2026-12-25", "2026-12-24", "2026-12-27")).toBe(true);
    expect(doDateRangesOverlap("2026-12-22", "2026-12-25", "2026-12-25", "2026-12-28")).toBe(true);
    expect(doDateRangesOverlap("2026-12-22", "2026-12-25", "2026-12-26", "2026-12-28")).toBe(false);
    expect(calculateBorrowDays("2026-12-22", "2026-12-25")).toBe(4);

    const booked = [
      {
        startDateIso: "2026-12-24",
        endDateIso: "2026-12-26",
        status: "APPROVED" as const,
      },
    ];

    const conflictCheck = validateBorrowDateRange({
      startDate: "2026-12-23",
      endDate: "2026-12-25",
      maxBorrowDays: 7,
      bookedRanges: booked,
      today: "2026-12-20",
    });
    expect(conflictCheck.valid).toBe(false);
    expect(conflictCheck.conflicts).toHaveLength(1);

    const maxDaysCheck = validateBorrowDateRange({
      startDate: "2026-12-27",
      endDate: "2027-01-05",
      maxBorrowDays: 5,
      bookedRanges: booked,
      today: "2026-12-20",
    });
    expect(maxDaysCheck.valid).toBe(false);

    const validCheck = validateBorrowDateRange({
      startDate: "2026-12-27",
      endDate: "2026-12-29",
      maxBorrowDays: 5,
      bookedRanges: booked,
      today: "2026-12-20",
    });
    expect(validCheck.valid).toBe(true);
    expect(validCheck.days).toBe(3);

    const grid = buildMonthCalendarGrid({
      year: 2026,
      monthIndex: 11, // Aralık
      bookedRanges: booked,
      selectedStartKey: "2026-12-27",
      selectedEndKey: "2026-12-29",
      today: "2026-12-20",
    });
    expect(grid).toHaveLength(42);
    expect(grid.find((c) => c.dateKey === "2026-12-25")?.isBooked).toBe(true);
    expect(grid.find((c) => c.dateKey === "2026-12-27")?.isSelectedStart).toBe(true);
    expect(grid.find((c) => c.dateKey === "2026-12-28")?.isInSelectedRange).toBe(true);
    expect(grid.find((c) => c.dateKey === "2026-12-29")?.isSelectedEnd).toBe(true);
  });

  it("tek kullanımlık 6 haneli teslim/iade kodu hashleme, timing-safe doğrulama ve faz izolasyonu sağlar", () => {
    const reqId = "aaaaaaaa-1111-4111-8111-111111111111";
    const code = generateSixDigitCode();
    expect(code).toMatch(/^\d{6}$/);

    const hashed = hashOneTimeCode(reqId, "handover", code);
    expect(hashed).not.toContain(code);
    expect(hashed.length).toBeLessThanOrEqual(128);
    expect(getActiveCodePhase(hashed)).toBe("handover");

    expect(verifyOneTimeCode(reqId, "handover", code, hashed)).toBe(true);
    expect(verifyOneTimeCode(reqId, "handover", "000000", hashed)).toBe(false);
    // Fazlar arası replay saldırısı engellenmeli
    expect(verifyOneTimeCode(reqId, "return", code, hashed)).toBe(false);
    // Başka talep ID'siyle doğrulama engellenmeli
    expect(
      verifyOneTimeCode(
        "bbbbbbbb-2222-4222-8222-222222222222",
        "handover",
        code,
        hashed,
      ),
    ).toBe(false);
  });

  it("Zod şemaları ödünç talebi ve 6 haneli kod girdilerini Türkçe hata mesajlarıyla doğrular", () => {
    const reversedDates = validateWithZod(createBorrowRequestActionSchema, {
      itemId: "aaaaaaaa-1111-4111-8111-111111111111",
      startDate: "2026-12-28",
      endDate: "2026-12-25",
    });
    expect(reversedDates.ok).toBe(false);

    const badCode = validateWithZod(confirmHandoverSchema, {
      requestId: "aaaaaaaa-1111-4111-8111-111111111111",
      code: "12ab56",
    });
    expect(badCode.ok).toBe(false);

    const goodCode = validateWithZod(confirmReturnSchema, {
      requestId: "aaaaaaaa-1111-4111-8111-111111111111",
      code: "482915",
    });
    expect(goodCode.ok).toBe(true);

    const goodApprove = validateWithZod(approveBorrowRequestSchema, {
      requestId: "aaaaaaaa-1111-4111-8111-111111111111",
      responseNote: "Cumartesi 11:00'de buluşabiliriz.",
    });
    expect(goodApprove.ok).toBe(true);
  });

  it("uçtan uca yaşam döngüsü: talep -> onay (teslim kodu) -> teslim alma (iade kodu) -> iade ve sayaç senkronizasyonu", async () => {
    const state = getLocalDevState();
    const drillItem = Array.from(state.items.values()).find(
      (i) => i.ownerId === AYSE_SESSION.id,
    );
    expect(drillItem).toBeDefined();

    const startIso = isoDaysFromNow(20);
    const endIso = isoDaysFromNow(22);

    const initialAyseShares = state.users.get(AYSE_SESSION.id)!.completedSharesCount;
    const initialSelinShares = state.users.get(SELIN_SESSION.id)!.completedSharesCount;

    // 1. Selin, Ayşe'nin matkabı için ödünç talebi oluşturur
    const created = await createBorrowRequest({
      sessionUser: SELIN_SESSION,
      input: {
        itemId: drillItem!.id,
        startDate: startIso,
        endDate: endIso,
        requestNote: "Duvar rafı montajı için 3 günlüğüne rica edebilir miyim?",
      },
    });
    expect(created.ok).toBe(true);
    expect(created.request?.status).toBe("PENDING");
    const requestId = created.request!.id;

    // 2. Ayşe (LENDER) talebi onaylar -> 6 haneli teslim kodu üretilir
    const approved = await approveBorrowRequest({
      sessionUser: AYSE_SESSION,
      input: {
        requestId,
        responseNote: "Tabii ki, yarın akşam teslim edebilirim.",
      },
    });
    expect(approved.ok).toBe(true);
    expect(approved.request?.status).toBe("APPROVED");
    expect(approved.oneTimeCode).toMatch(/^\d{6}$/);
    expect(approved.codePhase).toBe("handover");
    const handoverCode = approved.oneTimeCode!;

    // Onaylı tarih aralığı takvimde kilitlenmeli
    const bookedRanges = await getItemBookedDateRanges(drillItem!.id);
    expect(
      bookedRanges.some(
        (r) => r.startDateIso === startIso && r.endDateIso === endIso,
      ),
    ).toBe(true);

    // 3. Hatalı kodla teslim alma reddedilmeli
    const wrongHandover = await confirmHandoverWithCode({
      sessionUser: SELIN_SESSION,
      input: {
        requestId,
        code: handoverCode === "111111" ? "222222" : "111111",
      },
    });
    expect(wrongHandover.ok).toBe(false);

    // 4. Selin (BORROWER) doğru 6 haneli teslim koduyla teslim alır -> yeni 6 haneli İADE kodu üretilir
    const handedOver = await confirmHandoverWithCode({
      sessionUser: SELIN_SESSION,
      input: {
        requestId,
        code: handoverCode,
      },
    });
    expect(handedOver.ok).toBe(true);
    expect(handedOver.request?.status).toBe("HANDED_OVER");
    expect(handedOver.oneTimeCode).toMatch(/^\d{6}$/);
    expect(handedOver.codePhase).toBe("return");
    expect(state.items.get(drillItem!.id)?.status).toBe("BORROWED");
    const returnCode = handedOver.oneTimeCode!;

    // 5. Eski teslim kodu artık iade aşamasında çalışmamalı (tek kullanımlık + faz koruması)
    const replayAttempt = await confirmReturnWithCode({
      sessionUser: AYSE_SESSION,
      input: {
        requestId,
        code: handoverCode === returnCode ? "000000" : handoverCode,
      },
    });
    expect(replayAttempt.ok).toBe(false);

    // 6. Ayşe (LENDER) doğru 6 haneli iade koduyla iadeyi onaylar
    const returned = await confirmReturnWithCode({
      sessionUser: AYSE_SESSION,
      input: {
        requestId,
        code: returnCode,
      },
    });
    expect(returned.ok).toBe(true);
    expect(returned.request?.status).toBe("RETURNED");
    expect(state.users.get(AYSE_SESSION.id)!.completedSharesCount).toBe(
      initialAyseShares + 1,
    );
    expect(state.users.get(SELIN_SESSION.id)!.completedSharesCount).toBe(
      initialSelinShares + 1,
    );
  });

  it("IDOR koruması: kendi ilanına talep, yetkisiz onay/ret/iptal/kod üretimi ve 3. kişi erişimi engellenir", async () => {
    const state = getLocalDevState();
    const drillItem = Array.from(state.items.values()).find(
      (i) => i.ownerId === AYSE_SESSION.id,
    )!;

    // Sahip kendi ilanına ödünç talebi açamaz
    const selfBorrow = await createBorrowRequest({
      sessionUser: AYSE_SESSION,
      input: {
        itemId: drillItem.id,
        startDate: isoDaysFromNow(25),
        endDate: isoDaysFromNow(26),
      },
    });
    expect(selfBorrow.ok).toBe(false);

    // Burak talep açar
    const req = await createBorrowRequest({
      sessionUser: BURAK_SESSION,
      input: {
        itemId: drillItem.id,
        startDate: isoDaysFromNow(25),
        endDate: isoDaysFromNow(26),
      },
    });
    expect(req.ok).toBe(true);
    const requestId = req.request!.id;

    // 3. kişi (Selin) onaylayamaz, reddedemez, iptal edemez, kod üretemez
    expect(
      (await approveBorrowRequest({ sessionUser: SELIN_SESSION, input: { requestId } })).ok,
    ).toBe(false);
    expect(
      (await rejectBorrowRequest({ sessionUser: SELIN_SESSION, input: { requestId } })).ok,
    ).toBe(false);
    expect(
      (await cancelBorrowRequest({ sessionUser: SELIN_SESSION, input: { requestId } })).ok,
    ).toBe(false);
    expect(
      (await regenerateOneTimeCode({ sessionUser: SELIN_SESSION, input: { requestId } })).ok,
    ).toBe(false);

    // Talep eden (Burak) kendi talebini onaylayamaz veya reddedemez
    expect(
      (await approveBorrowRequest({ sessionUser: BURAK_SESSION, input: { requestId } })).ok,
    ).toBe(false);
    expect(
      (await rejectBorrowRequest({ sessionUser: BURAK_SESSION, input: { requestId } })).ok,
    ).toBe(false);

    // Eşya sahibi (Ayşe) PENDING talebi iptal edemez (sadece reddedebilir)
    expect(
      (await cancelBorrowRequest({ sessionUser: AYSE_SESSION, input: { requestId } })).ok,
    ).toBe(false);

    // 3. kişi Selin'in listesinde bu talep görünmemeli
    const selinOverview = await listBorrowRequestsForUser(SELIN_SESSION.id);
    const allSelinIds = [
      ...selinOverview.incoming.map((r) => r.id),
      ...selinOverview.outgoing.map((r) => r.id),
    ];
    expect(allSelinIds).not.toContain(requestId);
  });

  it("çakışan iki bekleyen talepten ikincisinin onaylanması sunucu tarafında engellenir ve kod yenileme eski kodu geçersiz kılar", async () => {
    const state = getLocalDevState();
    const drillItem = Array.from(state.items.values()).find(
      (i) => i.ownerId === AYSE_SESSION.id,
    )!;

    const req1 = await createBorrowRequest({
      sessionUser: BURAK_SESSION,
      input: {
        itemId: drillItem.id,
        startDate: isoDaysFromNow(30),
        endDate: isoDaysFromNow(32),
      },
    });
    const req2 = await createBorrowRequest({
      sessionUser: SELIN_SESSION,
      input: {
        itemId: drillItem.id,
        startDate: isoDaysFromNow(31),
        endDate: isoDaysFromNow(33),
      },
    });
    expect(req1.ok).toBe(true);
    expect(req2.ok).toBe(true);

    // İlk talep onaylanır
    const approved1 = await approveBorrowRequest({
      sessionUser: AYSE_SESSION,
      input: { requestId: req1.request!.id },
    });
    expect(approved1.ok).toBe(true);
    const firstCode = approved1.oneTimeCode!;

    // İkinci çakışan talebin onaylanması reddedilmeli
    const approved2 = await approveBorrowRequest({
      sessionUser: AYSE_SESSION,
      input: { requestId: req2.request!.id },
    });
    expect(approved2.ok).toBe(false);

    // Kod yenilendiğinde eski kod geçersiz olmalı, yeni kod çalışmalı
    const regenerated = await regenerateOneTimeCode({
      sessionUser: AYSE_SESSION,
      input: { requestId: req1.request!.id },
    });
    expect(regenerated.ok).toBe(true);
    expect(regenerated.oneTimeCode).toMatch(/^\d{6}$/);

    if (regenerated.oneTimeCode !== firstCode) {
      const oldCodeTry = await confirmHandoverWithCode({
        sessionUser: BURAK_SESSION,
        input: { requestId: req1.request!.id, code: firstCode },
      });
      expect(oldCodeTry.ok).toBe(false);
    }

    const newCodeTry = await confirmHandoverWithCode({
      sessionUser: BURAK_SESSION,
      input: { requestId: req1.request!.id, code: regenerated.oneTimeCode! },
    });
    expect(newCodeTry.ok).toBe(true);
    expect(newCodeTry.request?.status).toBe("HANDED_OVER");

    // Middleware /talepler rotasını anonim erişime karşı koruyor olmalı
    expect(isProtectedPathname("/talepler")).toBe(true);
  });
});
