-- ==============================================================================
-- KOMŞU Faz 10: Değerlendirme, Raporlama, Moderasyon ve Güvenlik Denetimi
-- Kapsam: Denormalize reviews_count + trust_score trigger'ı, is_moderator rolü,
--         reports.reported_message_id & resolved_by_id, moderatör RLS politikaları
--         ve güncel neighbor_profiles (PII'sız) görünümü
-- ==============================================================================

ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'REVIEW_RECEIVED';
ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'REPORT_UPDATED';

-- 1. Denormalize değerlendirme sayacı ve moderatör yetki bayrağı
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "reviews_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "is_moderator" BOOLEAN NOT NULL DEFAULT false;

-- Mevcut değerlendirmelerden denormalize reviews_count ve trust_score değerlerini eşitle
UPDATE "users" u
SET
  "reviews_count" = COALESCE(agg.cnt, 0),
  "trust_score" = COALESCE(agg.avg_rating, 5.0)
FROM (
  SELECT
    r."target_user_id",
    COUNT(*)::INTEGER AS cnt,
    ROUND(AVG(r."rating")::NUMERIC, 2)::DOUBLE PRECISION AS avg_rating
  FROM "reviews" r
  GROUP BY r."target_user_id"
) agg
WHERE u."id" = agg."target_user_id";

-- 2. Raporlama tablosuna mesaj referansı ve çözümleyen moderatör sütunları
ALTER TABLE "reports"
  ADD COLUMN IF NOT EXISTS "reported_message_id" UUID,
  ADD COLUMN IF NOT EXISTS "resolved_by_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reports_reported_message_id_fkey'
  ) THEN
    ALTER TABLE "reports"
      ADD CONSTRAINT "reports_reported_message_id_fkey"
      FOREIGN KEY ("reported_message_id") REFERENCES "messages"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reports_resolved_by_id_fkey'
  ) THEN
    ALTER TABLE "reports"
      ADD CONSTRAINT "reports_resolved_by_id_fkey"
      FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_reports_target_item" ON "reports"("reported_item_id");
CREATE INDEX IF NOT EXISTS "idx_reports_target_user" ON "reports"("reported_user_id");

-- 3. Performans & Tutarlılık: Review eklendiğinde/silindiğinde kullanıcı ortalama puanı
--    ve yorum sayısını denormalize olarak atomik güncelleyen tetikleyici
CREATE OR REPLACE FUNCTION public.sync_user_review_aggregates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_target_user_id UUID;
  v_count INTEGER;
  v_avg DOUBLE PRECISION;
BEGIN
  v_target_user_id := COALESCE(NEW."target_user_id", OLD."target_user_id");

  SELECT
    COUNT(*)::INTEGER,
    COALESCE(ROUND(AVG("rating")::NUMERIC, 2)::DOUBLE PRECISION, 5.0)
  INTO v_count, v_avg
  FROM public."reviews"
  WHERE "target_user_id" = v_target_user_id;

  UPDATE public."users"
  SET
    "reviews_count" = v_count,
    "trust_score" = v_avg,
    "updated_at" = CURRENT_TIMESTAMP
  WHERE "id" = v_target_user_id;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_reviews_sync_user_aggregates ON "reviews";
CREATE TRIGGER trg_reviews_sync_user_aggregates
  AFTER INSERT OR UPDATE OR DELETE ON "reviews"
  FOR EACH ROW EXECUTE FUNCTION public.sync_user_review_aggregates();

-- 4. KVKK uyumlu neighbor_profiles görünümüne reviews_count eklenir (PII & is_moderator HARİÇ)
CREATE OR REPLACE VIEW public.neighbor_profiles AS
SELECT
  u.id,
  u.display_name,
  u.avatar_url,
  u.bio,
  u.verification_level,
  u.trust_score,
  u.reviews_count,
  u.completed_shares_count,
  u.avg_response_minutes,
  u.neighborhood_name,
  u.district_name,
  u.city_name,
  u.approx_lat,
  u.approx_lng,
  u.approx_radius_meters,
  u.created_at
FROM public.users u
WHERE u.is_active = true;

GRANT SELECT ON public.neighbor_profiles TO anon, authenticated, service_role;

-- 5. Raporlama güvenlik iyileştirmesi & Moderatör RLS politikaları
--    Kullanıcı kendi kendini raporlayamaz; yalnızca moderatörler tüm raporları okuyup güncelleyebilir.
CREATE OR REPLACE FUNCTION public.is_current_user_moderator()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."users" u
    WHERE u."id" = auth.uid()
      AND u."is_active" = true
      AND u."is_moderator" = true
  );
$$;

DROP POLICY IF EXISTS "reports_insert_own" ON "reports";
CREATE POLICY "reports_insert_own"
  ON "reports"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "reporter_id" = auth.uid()
    AND ("reported_user_id" IS NULL OR "reported_user_id" <> auth.uid())
    AND (
      "reported_user_id" IS NOT NULL
      OR "reported_item_id" IS NOT NULL
      OR "borrow_request_id" IS NOT NULL
      OR "reported_message_id" IS NOT NULL
    )
  );

DROP POLICY IF EXISTS "reports_select_moderator" ON "reports";
CREATE POLICY "reports_select_moderator"
  ON "reports"
  FOR SELECT
  TO authenticated
  USING (public.is_current_user_moderator());

DROP POLICY IF EXISTS "reports_update_moderator" ON "reports";
CREATE POLICY "reports_update_moderator"
  ON "reports"
  FOR UPDATE
  TO authenticated
  USING (public.is_current_user_moderator())
  WITH CHECK (public.is_current_user_moderator());
