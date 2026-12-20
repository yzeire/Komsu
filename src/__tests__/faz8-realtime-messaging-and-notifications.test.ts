import { readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  getLocalDevState,
  resetLocalDevStateForTest,
} from "@/lib/auth/local-dev-store";
import type { AuthenticatedSessionUser } from "@/lib/auth/session";
import {
  approveBorrowRequest,
  confirmHandoverWithCode,
  createBorrowRequest,
} from "@/lib/borrow/borrow-service";
import {
  isDuplicateSpamMessage,
  sanitizeChatMessageContent,
} from "@/lib/messaging/message-sanitizer";
import {
  getChatThreadDetails,
  getTotalUnreadMessagesCount,
  listChatThreadsForUser,
  listThreadMessagesPage,
  markThreadMessagesAsRead,
  sendThreadMessage,
} from "@/lib/messaging/messaging-service";
import {
  buildCriticalEmailTemplate,
  getLocalEmailOutboxForTest,
  resetLocalEmailOutboxForTest,
} from "@/lib/notifications/email-service";
import {
  dispatchDueReturnReminders,
  getUnreadNotificationCount,
  listNotificationsForUser,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "@/lib/notifications/notification-service";
import {
  checkRateLimit,
  resetInMemoryRateLimitsForTest,
} from "@/lib/ratelimit";
import { isProtectedPathname } from "@/lib/supabase/middleware";
import { QUICK_REPLY_TEMPLATES } from "@/lib/validations/messaging";

const AYSE_USER: AuthenticatedSessionUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "ayse@komsu.local",
  fullName: "Ayşe Kaya",
  displayName: "Ayşe K.",
  avatarUrl: null,
  emailVerified: true,
  onboardingCompleted: true,
  kvkkAccepted: true,
  explicitConsent: true,
  authMode: "local-fallback",
};

const BURAK_USER: AuthenticatedSessionUser = {
  id: "22222222-2222-4222-8222-222222222222",
  email: "burak@komsu.local",
  fullName: "Burak Demir",
  displayName: "Burak D.",
  avatarUrl: null,
  emailVerified: true,
  onboardingCompleted: true,
  kvkkAccepted: true,
  explicitConsent: true,
  authMode: "local-fallback",
};

const SELIN_USER: AuthenticatedSessionUser = {
  id: "33333333-3333-4333-8333-333333333333",
  email: "selin@komsu.local",
  fullName: "Selin Arslan",
  displayName: "Selin A.",
  avatarUrl: null,
  emailVerified: true,
  onboardingCompleted: true,
  kvkkAccepted: true,
  explicitConsent: true,
  authMode: "local-fallback",
};

const SEEDED_THREAD_ID = "eeeeeeee-2222-4222-8222-222222222222";
const DRILL_ITEM_ID = "aaaaaaaa-1111-4111-8111-111111111111";

function toFutureIsoDate(daysAhead: number): string {
  const now = new Date();
  const target = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysAhead,
    ),
  );
  return target.toISOString().slice(0, 10);
}

describe("Faz 8 — Gerçek Zamanlı Mesajlaşma, XSS/Rate Limit, Bildirimler ve RLS", () => {
  beforeEach(() => {
    resetLocalDevStateForTest();
    resetLocalEmailOutboxForTest();
    resetInMemoryRateLimitsForTest();
  });

  it("mesaj içeriklerinde XSS, script, tehlikeli protokol ve BiDi karakterlerini temizler; spam tekrarını engeller", () => {
    const xssRes = sanitizeChatMessageContent(
      'Merhaba <script>alert("xss")</script> <img src=x onerror=alert(1)> javascript:void(0) komşum\u202E!',
    );
    expect(xssRes.isEmptyAfterSanitize).toBe(false);
    expect(xssRes.wasModified).toBe(true);
    expect(xssRes.cleanContent).not.toContain("<script");
    expect(xssRes.cleanContent).not.toContain("<img");
    expect(xssRes.cleanContent).not.toContain("javascript:");
    expect(xssRes.cleanContent).not.toContain("\u202E");
    expect(xssRes.cleanContent).toContain("Merhaba");
    expect(xssRes.cleanContent).toContain("komşum!");

    const pureScript = sanitizeChatMessageContent(
      "<script>document.cookie</script>",
    );
    expect(pureScript.isEmptyAfterSanitize).toBe(true);

    const now = new Date();
    expect(
      isDuplicateSpamMessage({
        lastMessageContent: "Yarın 18:00 uygun mu?",
        lastMessageCreatedAt: new Date(now.getTime() - 1000),
        nextContent: "  yarın 18:00 uygun mu? ",
        now,
      }),
    ).toBe(true);

    expect(
      isDuplicateSpamMessage({
        lastMessageContent: "Yarın 18:00 uygun mu?",
        lastMessageCreatedAt: new Date(now.getTime() - 5000),
        nextContent: "Yarın 18:00 uygun mu?",
        now,
      }),
    ).toBe(false);
  });

  it("mesajlaşma hız sınırı (30 mesaj / 60 sn) aşıldığında isteği reddeder", async () => {
    const id = `user:${AYSE_USER.id}`;
    for (let i = 0; i < 30; i += 1) {
      const res = await checkRateLimit("messaging", id);
      expect(res.success).toBe(true);
    }

    const blocked = await checkRateLimit("messaging", id);
    expect(blocked.success).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(blocked.message).toContain("mesaj gönderimi");
  });

  it("iki farklı kullanıcı (Ayşe ve Burak) sohbet eder, okundu bilgisi güncellenir ve yetkisiz 3. kişi (Selin) engellenir", async () => {
    // 1. Yetkisiz 3. kişi (Selin) odaya erişemez, mesaj atamaz, okundu işaretleyemez
    const unauthorizedDetails = await getChatThreadDetails(
      SELIN_USER.id,
      SEEDED_THREAD_ID,
    );
    expect(unauthorizedDetails.ok).toBe(false);

    const unauthorizedSend = await sendThreadMessage({
      sessionUser: SELIN_USER,
      borrowRequestId: SEEDED_THREAD_ID,
      content: "Yetkisiz mesaj denemesi",
    });
    expect(unauthorizedSend.ok).toBe(false);

    const unauthorizedRead = await markThreadMessagesAsRead(
      SELIN_USER.id,
      SEEDED_THREAD_ID,
    );
    expect(unauthorizedRead.ok).toBe(false);

    // 2. Ayşe mesaj gönderir -> Burak okunmamış görür ve NEW_MESSAGE bildirimi alır
    const burakUnreadBefore = await getTotalUnreadMessagesCount(BURAK_USER.id);
    const sendRes = await sendThreadMessage({
      sessionUser: AYSE_USER,
      borrowRequestId: SEEDED_THREAD_ID,
      content: "Yarın 18:00 uygun mu? <b>Moda</b>",
    });
    expect(sendRes.ok).toBe(true);
    expect(sendRes.chatMessage?.content).toBe("Yarın 18:00 uygun mu? Moda");
    expect(sendRes.chatMessage?.readAtIso).toBeNull();

    // Aynı mesajı anında tekrar gönderme spam olarak reddedilir
    const dupRes = await sendThreadMessage({
      sessionUser: AYSE_USER,
      borrowRequestId: SEEDED_THREAD_ID,
      content: "Yarın 18:00 uygun mu? Moda",
    });
    expect(dupRes.ok).toBe(false);

    const burakUnreadAfter = await getTotalUnreadMessagesCount(BURAK_USER.id);
    expect(burakUnreadAfter).toBe(burakUnreadBefore + 1);

    // 3. Burak sohbeti okuyunca okundu bilgisi (readAtIso) dolar
    const markRes = await markThreadMessagesAsRead(
      BURAK_USER.id,
      SEEDED_THREAD_ID,
    );
    expect(markRes.ok).toBe(true);
    expect(markRes.updatedCount).toBeGreaterThanOrEqual(1);

    const afterReadPage = await listThreadMessagesPage(
      AYSE_USER.id,
      SEEDED_THREAD_ID,
      { limit: 20 },
    );
    const updatedMsg = afterReadPage.messages.find(
      (m) => m.id === sendRes.chatMessage?.id,
    );
    expect(updatedMsg?.readAtIso).not.toBeNull();

    const burakThreads = await listChatThreadsForUser(BURAK_USER.id);
    const threadSummary = burakThreads.find(
      (t) => t.borrowRequestId === SEEDED_THREAD_ID,
    );
    expect(threadSummary?.unreadCount).toBe(0);
  });

  it("eski mesajları cursor-based pagination ile mükerrer olmadan kronolojik yükler", async () => {
    const state = getLocalDevState();
    const baseTime = Date.now() - 60_000;

    for (let i = 1; i <= 25; i += 1) {
      const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
      state.messages.set(id, {
        id,
        borrowRequestId: SEEDED_THREAD_ID,
        senderId: i % 2 === 0 ? AYSE_USER.id : BURAK_USER.id,
        content: `Sayfalı test mesajı #${i}`,
        isSystemMessage: false,
        readAt: null,
        createdAt: new Date(baseTime + i * 1000),
      });
    }

    const page1 = await listThreadMessagesPage(AYSE_USER.id, SEEDED_THREAD_ID, {
      limit: 10,
    });
    expect(page1.ok).toBe(true);
    expect(page1.messages).toHaveLength(10);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).not.toBeNull();
    expect(page1.messages[9]?.content).toBe("Sayfalı test mesajı #25");

    const page2 = await listThreadMessagesPage(AYSE_USER.id, SEEDED_THREAD_ID, {
      limit: 10,
      cursorCreatedAt: page1.nextCursor?.createdAt,
      cursorId: page1.nextCursor?.id,
    });
    expect(page2.ok).toBe(true);
    expect(page2.messages).toHaveLength(10);
    expect(page2.messages[9]?.content).toBe("Sayfalı test mesajı #15");

    const page1Ids = new Set(page1.messages.map((m) => m.id));
    for (const m of page2.messages) {
      expect(page1Ids.has(m.id)).toBe(false);
    }
  });

  it("yeni talep, onay ve iade hatırlatması için uygulama içi bildirim ve güvenli e-posta gönderir; IDOR korumalı okundu işaretleme çalışır", async () => {
    // 1. Selin -> Ayşe'nin matkabı için yeni talep gönderir
    const created = await createBorrowRequest({
      sessionUser: SELIN_USER,
      input: {
        itemId: DRILL_ITEM_ID,
        startDate: toFutureIsoDate(20),
        endDate: toFutureIsoDate(22),
        requestNote: "Hafta içi raf montajı için kullanabilir miyim?",
      },
    });
    expect(created.ok).toBe(true);
    const reqId = created.request!.id;

    // Ayşe'ye yeni talep bildirimi ve e-postası gitmiş olmalı
    const ayseNotifs = await listNotificationsForUser(AYSE_USER.id, {
      limit: 10,
    });
    const newReqNotif = ayseNotifs.notifications.find(
      (n) => n.borrowRequestId === reqId && n.type === "BORROW_REQUEST_CREATED",
    );
    expect(newReqNotif).toBeDefined();
    expect(newReqNotif?.emailSentAtIso).not.toBeNull();

    const outboxAfterCreate = getLocalEmailOutboxForTest();
    expect(
      outboxAfterCreate.some(
        (e) =>
          e.to === AYSE_USER.email &&
          e.eventType === "BORROW_REQUEST_CREATED",
      ),
    ).toBe(true);

    // Selin, Ayşe'nin bildirimini okundu işaretleyemez (IDOR koruması)
    const idorRead = await markNotificationAsRead(
      SELIN_USER.id,
      newReqNotif!.id,
    );
    expect(idorRead.ok).toBe(false);

    // 2. Ayşe talebi onaylar -> Selin'e onay bildirimi + e-postası gider
    const approved = await approveBorrowRequest({
      sessionUser: AYSE_USER,
      input: { requestId: reqId },
    });
    expect(approved.ok).toBe(true);

    const outboxAfterApprove = getLocalEmailOutboxForTest();
    expect(
      outboxAfterApprove.some(
        (e) =>
          e.to === SELIN_USER.email &&
          e.eventType === "BORROW_REQUEST_APPROVED",
      ),
    ).toBe(true);

    // 3. Teslim doğrulanır ve iade tarihi 12 saat sonraya çekilerek iade hatırlatması test edilir
    const handover = await confirmHandoverWithCode({
      sessionUser: SELIN_USER,
      input: { requestId: reqId, code: approved.oneTimeCode! },
    });
    expect(handover.ok).toBe(true);

    const reqRecord = getLocalDevState().borrowRequests.get(reqId)!;
    reqRecord.endDate = new Date(Date.now() + 12 * 60 * 60 * 1000);

    const reminderRun1 = await dispatchDueReturnReminders();
    expect(reminderRun1.remindersSent).toBe(1);
    expect(reminderRun1.requestIds).toContain(reqId);

    // İkinci çağrı mükerrer hatırlatma göndermez
    const reminderRun2 = await dispatchDueReturnReminders();
    expect(reminderRun2.remindersSent).toBe(0);

    const outboxAfterReminder = getLocalEmailOutboxForTest();
    expect(
      outboxAfterReminder.some(
        (e) =>
          e.to === SELIN_USER.email && e.eventType === "RETURN_REMINDER",
      ),
    ).toBe(true);

    // 4. Tüm bildirimleri okundu işaretleme okunmamış sayacını sıfırlar
    const markAll = await markAllNotificationsAsRead(SELIN_USER.id);
    expect(markAll.ok).toBe(true);
    expect(await getUnreadNotificationCount(SELIN_USER.id)).toBe(0);

    // 5. E-posta HTML şablonu XSS karakterlerini kaçışlı üretir
    const template = buildCriticalEmailTemplate({
      to: "test@komsu.local",
      recipientDisplayName: "<script>alert(1)</script>",
      eventType: "RETURN_REMINDER",
      itemTitle: 'Matkap <img src=x onerror="hack()">',
      counterpartDisplayName: "Komşu",
      actionPath: "/talepler",
    });
    expect(template.html).not.toContain("<script>");
    expect(template.html).not.toContain("<img");
    expect(template.html).toContain("&lt;script&gt;");
  });

  it("hızlı yanıt şablonlarını ve /mesajlar korumalı rota tanımını içerir", () => {
    const texts = QUICK_REPLY_TEMPLATES.map((t) => t.label);
    expect(texts).toContain("Yarın 18:00 uygun mu?");
    expect(texts).toContain("Teslim aldım");

    expect(isProtectedPathname("/mesajlar")).toBe(true);
    expect(isProtectedPathname(`/mesajlar/${SEEDED_THREAD_ID}`)).toBe(true);
  });

  it("PostgreSQL 16 (PGlite) üzerinde Faz 8 notifications tablosu, indeksleri ve RLS politikalarını doğrular", async () => {
    const db = new PGlite();

    // Supabase auth.uid() simülasyonu ve temel tablolar
    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID AS $$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::UUID;
      $$ LANGUAGE SQL STABLE;

      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
          CREATE ROLE authenticated NOLOGIN;
        END IF;
      END $$;

      CREATE TABLE "users" (
        "id" UUID PRIMARY KEY,
        "email" TEXT NOT NULL
      );

      CREATE TABLE "borrow_requests" (
        "id" UUID PRIMARY KEY,
        "borrower_id" UUID NOT NULL,
        "lender_id" UUID NOT NULL
      );

      CREATE TABLE "messages" (
        "id" UUID PRIMARY KEY,
        "borrow_request_id" UUID NOT NULL,
        "sender_id" UUID NOT NULL,
        "content" TEXT NOT NULL
      );
    `);

    const faz8SqlPath = path.resolve(
      process.cwd(),
      "prisma/migrations/20261220160000_faz8_notifications_and_realtime_rls/migration.sql",
    );
    const faz8Sql = readFileSync(faz8SqlPath, "utf-8");
    await db.exec(faz8Sql);

    await db.exec(`
      GRANT USAGE ON SCHEMA public TO authenticated;
      GRANT SELECT, UPDATE, DELETE ON TABLE "notifications" TO authenticated;

      INSERT INTO "users" ("id", "email") VALUES
        ('${AYSE_USER.id}', 'ayse@komsu.local'),
        ('${BURAK_USER.id}', 'burak@komsu.local');

      INSERT INTO "notifications" ("id", "user_id", "type", "title", "body") VALUES
        ('99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '${AYSE_USER.id}', 'BORROW_REQUEST_CREATED', 'Ayşe Bildirimi', 'İçerik 1'),
        ('99999999-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '${BURAK_USER.id}', 'NEW_MESSAGE', 'Burak Bildirimi', 'İçerik 2');
    `);

    // RLS aktif ve authenticated rolü yalnızca kendi bildirimlerini görebilir
    await db.exec(
      `SELECT set_config('request.jwt.claim.sub', '${AYSE_USER.id}', false);`,
    );
    await db.exec(`SET ROLE authenticated;`);

    const ayseVisible = await db.query<{ id: string; user_id: string }>(
      `SELECT id, user_id FROM "notifications";`,
    );
    expect(ayseVisible.rows).toHaveLength(1);
    expect(ayseVisible.rows[0]?.user_id).toBe(AYSE_USER.id);

    // Ayşe, Burak'ın bildirimini güncelleyemez
    const crossUpdate = await db.query(
      `UPDATE "notifications" SET "is_read" = true WHERE "id" = '99999999-bbbb-4bbb-8bbb-bbbbbbbbbbbb' RETURNING "id";`,
    );
    expect(crossUpdate.rows).toHaveLength(0);

    await db.exec(`RESET ROLE;`);
    await db.close();
  });
});
