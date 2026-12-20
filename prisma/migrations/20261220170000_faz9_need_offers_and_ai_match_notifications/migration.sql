-- ==============================================================================
-- KOMŞU Faz 9: Yapay Zekâ Akıllı Eşleştirme, İhtiyaç İlanları ve Öneri Motoru
-- Kapsam: notification_type AI eşleştirme/teklif değerleri, need_offers tablosu,
--         indeksler ve Row-Level Security (RLS) politikaları
-- ==============================================================================

ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'NEED_MATCH_SUGGESTION';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'NEED_OFFER_RECEIVED';

CREATE TABLE "need_offers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "need_request_id" UUID NOT NULL,
  "helper_id" UUID NOT NULL,
  "item_id" UUID,
  "message" VARCHAR(500),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "need_offers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "need_offers_need_request_id_fkey" FOREIGN KEY ("need_request_id") REFERENCES "need_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "need_offers_helper_id_fkey" FOREIGN KEY ("helper_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "need_offers_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Aynı komşunun aynı ihtiyaç ilanına mükerrer spam teklif göndermesini engeller
CREATE UNIQUE INDEX "uq_need_offers_need_helper"
  ON "need_offers"("need_request_id", "helper_id");

CREATE INDEX "idx_need_offers_need"
  ON "need_offers"("need_request_id", "created_at" DESC);

CREATE INDEX "idx_need_offers_helper"
  ON "need_offers"("helper_id", "created_at" DESC);

-- Row-Level Security (RLS) — Yalnızca teklifi gönderen komşu veya ihtiyaç sahibi okuyabilir
ALTER TABLE "need_offers" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "need_offers_select_participants"
  ON "need_offers"
  FOR SELECT
  TO authenticated
  USING (
    "helper_id" = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM "need_requests" nr
      WHERE nr."id" = "need_offers"."need_request_id"
        AND nr."requester_id" = auth.uid()
    )
  );

CREATE POLICY "need_offers_insert_helper_only"
  ON "need_offers"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "helper_id" = auth.uid()
    AND NOT EXISTS (
      SELECT 1
      FROM "need_requests" nr
      WHERE nr."id" = "need_offers"."need_request_id"
        AND nr."requester_id" = auth.uid()
    )
  );

CREATE POLICY "need_offers_delete_own"
  ON "need_offers"
  FOR DELETE
  TO authenticated
  USING ("helper_id" = auth.uid());
