-- ==============================================================================
-- KOMŞU Faz 8: Gerçek Zamanlı Mesajlaşma ve Bildirim Sistemi Migration
-- Kapsam: notifications tablosu, indeksler, RLS politikaları ve Supabase Realtime
-- ==============================================================================

CREATE TYPE "notification_type" AS ENUM (
  'BORROW_REQUEST_CREATED',
  'BORROW_REQUEST_APPROVED',
  'BORROW_REQUEST_REJECTED',
  'BORROW_REQUEST_CANCELLED',
  'HANDOVER_CONFIRMED',
  'RETURN_CONFIRMED',
  'RETURN_REMINDER',
  'NEW_MESSAGE'
);

CREATE TABLE "notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "type" "notification_type" NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "body" VARCHAR(500) NOT NULL,
  "href" VARCHAR(255),
  "borrow_request_id" UUID,
  "is_read" BOOLEAN NOT NULL DEFAULT false,
  "read_at" TIMESTAMPTZ(6),
  "email_sent_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "notifications_borrow_request_id_fkey" FOREIGN KEY ("borrow_request_id") REFERENCES "borrow_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Cursor-based pagination ve okunmamış bildirim sayacı için indeksler
CREATE INDEX "idx_notifications_user_unread_cursor"
  ON "notifications"("user_id", "is_read", "created_at" DESC, "id" DESC);

CREATE INDEX "idx_notifications_request_type"
  ON "notifications"("borrow_request_id", "type");

-- Row-Level Security (RLS) — Yalnızca bildirim sahibi okuyabilir / okundu işaretleyebilir
-- Bildirim ekleme (INSERT) yalnızca sunucu tarafı (service_role / Prisma) üzerinden yapılır.
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "notifications_select_own"
  ON "notifications"
  FOR SELECT
  TO authenticated
  USING ("user_id" = auth.uid());

CREATE POLICY "notifications_update_own_read"
  ON "notifications"
  FOR UPDATE
  TO authenticated
  USING ("user_id" = auth.uid())
  WITH CHECK ("user_id" = auth.uid());

CREATE POLICY "notifications_delete_own"
  ON "notifications"
  FOR DELETE
  TO authenticated
  USING ("user_id" = auth.uid());

-- Supabase Realtime UPDATE (read_at / is_read) olaylarının tam satır bilgisini yayabilmesi için
ALTER TABLE "messages" REPLICA IDENTITY FULL;
ALTER TABLE "notifications" REPLICA IDENTITY FULL;

-- Supabase Realtime yayını mevcutsa messages ve notifications tablolarını güvenli şekilde ekle
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE "public"."messages";
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE "public"."notifications";
    END IF;
  END IF;
END
$$;
