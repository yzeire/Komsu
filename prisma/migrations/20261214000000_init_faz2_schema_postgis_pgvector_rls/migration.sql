-- =============================================================================
-- KOMŞU — Faz 2 İlk Veritabanı Migration Dosyası
-- PostgreSQL 16 + PostGIS 3.4 + pgvector + Row-Level Security (RLS)
-- =============================================================================

-- 1. Eklentiler (Extensions)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "postgis";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 2. Supabase Uyumluluk Katmanı (Standalone PG16 / Test Ortamı Desteği)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    EXECUTE 'CREATE SCHEMA auth';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN NOINHERIT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN NOINHERIT;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN NOINHERIT BYPASSRLS;
  END IF;
END
$$;

-- Supabase ortamında auth.uid() hazır gelir; standalone test veritabanında yoksa tanımlanır
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth' AND p.proname = 'uid'
  ) THEN
    EXECUTE $fn$
      CREATE FUNCTION auth.uid()
      RETURNS uuid
      LANGUAGE sql
      STABLE
      AS $body$
        SELECT COALESCE(
          NULLIF(current_setting('request.jwt.claim.sub', true), ''),
          (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
        )::uuid
      $body$;
    $fn$;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

-- 3. Enum Tipleri
CREATE TYPE "verification_level" AS ENUM (
  'UNVERIFIED',
  'EMAIL_VERIFIED',
  'PHONE_VERIFIED',
  'NEIGHBORHOOD_VERIFIED'
);

CREATE TYPE "item_category" AS ENUM (
  'TOOLS',
  'ELECTRONICS',
  'KITCHEN',
  'BOOKS',
  'SPORTS',
  'CAMPING',
  'BABY_KIDS',
  'CLEANING',
  'GARDEN',
  'OTHER'
);

CREATE TYPE "item_condition" AS ENUM (
  'LIKE_NEW',
  'GOOD',
  'FAIR'
);

CREATE TYPE "item_sharing_type" AS ENUM (
  'BORROW',
  'GIFT',
  'BOTH'
);

CREATE TYPE "item_status" AS ENUM (
  'AVAILABLE',
  'RESERVED',
  'BORROWED',
  'PAUSED',
  'ARCHIVED'
);

CREATE TYPE "borrow_request_status" AS ENUM (
  'PENDING',
  'APPROVED',
  'HANDED_OVER',
  'RETURNED',
  'REJECTED',
  'CANCELLED',
  'OVERDUE'
);

CREATE TYPE "need_urgency" AS ENUM (
  'LOW',
  'MEDIUM',
  'HIGH'
);

CREATE TYPE "need_request_status" AS ENUM (
  'OPEN',
  'MATCHED',
  'FULFILLED',
  'CLOSED'
);

CREATE TYPE "report_reason" AS ENUM (
  'INAPPROPRIATE_CONTENT',
  'FAKE_LISTING',
  'NO_SHOW',
  'DAMAGED_ITEM',
  'HARASSMENT',
  'PRIVACY_VIOLATION',
  'SPAM',
  'OTHER'
);

CREATE TYPE "report_status" AS ENUM (
  'OPEN',
  'IN_REVIEW',
  'RESOLVED',
  'DISMISSED'
);

-- 4. Tablolar
CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" VARCHAR(255) NOT NULL,
  "full_name" VARCHAR(120) NOT NULL,
  "display_name" VARCHAR(60) NOT NULL,
  "avatar_url" VARCHAR(1024),
  "bio" VARCHAR(500),
  "phone_hash" VARCHAR(128),
  "verification_level" "verification_level" NOT NULL DEFAULT 'UNVERIFIED',
  "trust_score" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
  "completed_shares_count" INTEGER NOT NULL DEFAULT 0,
  "neighborhood_name" VARCHAR(120),
  "district_name" VARCHAR(120),
  "city_name" VARCHAR(80),
  "approx_lat" DOUBLE PRECISION,
  "approx_lng" DOUBLE PRECISION,
  "approx_radius_meters" INTEGER NOT NULL DEFAULT 500,
  "approx_location" geography(Point, 4326),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "users_trust_score_check" CHECK ("trust_score" >= 0.0 AND "trust_score" <= 5.0),
  CONSTRAINT "users_privacy_radius_check" CHECK ("approx_radius_meters" >= 300),
  CONSTRAINT "users_lat_bounds_check" CHECK ("approx_lat" IS NULL OR ("approx_lat" >= -90.0 AND "approx_lat" <= 90.0)),
  CONSTRAINT "users_lng_bounds_check" CHECK ("approx_lng" IS NULL OR ("approx_lng" >= -180.0 AND "approx_lng" <= 180.0))
);

CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "owner_id" UUID NOT NULL,
  "title" VARCHAR(140) NOT NULL,
  "description" TEXT NOT NULL,
  "category" "item_category" NOT NULL,
  "condition" "item_condition" NOT NULL DEFAULT 'GOOD',
  "sharing_type" "item_sharing_type" NOT NULL DEFAULT 'BORROW',
  "status" "item_status" NOT NULL DEFAULT 'AVAILABLE',
  "max_borrow_days" INTEGER NOT NULL DEFAULT 7,
  "deposit_note" VARCHAR(280),
  "ai_generated_tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "ai_confidence" DOUBLE PRECISION,
  "neighborhood_name" VARCHAR(120),
  "approx_lat" DOUBLE PRECISION NOT NULL,
  "approx_lng" DOUBLE PRECISION NOT NULL,
  "approx_radius_meters" INTEGER NOT NULL DEFAULT 500,
  "approx_location" geography(Point, 4326),
  "embedding" vector(768),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "items_max_borrow_days_check" CHECK ("max_borrow_days" BETWEEN 1 AND 90),
  CONSTRAINT "items_privacy_radius_check" CHECK ("approx_radius_meters" >= 300),
  CONSTRAINT "items_lat_bounds_check" CHECK ("approx_lat" >= -90.0 AND "approx_lat" <= 90.0),
  CONSTRAINT "items_lng_bounds_check" CHECK ("approx_lng" >= -180.0 AND "approx_lng" <= 180.0),
  CONSTRAINT "items_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "item_images" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "item_id" UUID NOT NULL,
  "storage_path" VARCHAR(512) NOT NULL,
  "public_url" VARCHAR(1024) NOT NULL,
  "alt_text" VARCHAR(200) NOT NULL,
  "mime_type" VARCHAR(50) NOT NULL DEFAULT 'image/webp',
  "size_bytes" INTEGER NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_primary" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "item_images_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "item_images_size_check" CHECK ("size_bytes" > 0 AND "size_bytes" <= 5242880),
  CONSTRAINT "item_images_mime_check" CHECK ("mime_type" IN ('image/webp', 'image/jpeg', 'image/png', 'image/avif')),
  CONSTRAINT "item_images_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "borrow_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "item_id" UUID NOT NULL,
  "borrower_id" UUID NOT NULL,
  "lender_id" UUID NOT NULL,
  "status" "borrow_request_status" NOT NULL DEFAULT 'PENDING',
  "start_date" TIMESTAMPTZ(6) NOT NULL,
  "end_date" TIMESTAMPTZ(6) NOT NULL,
  "request_note" VARCHAR(500),
  "response_note" VARCHAR(500),
  "handover_code_hash" VARCHAR(128),
  "handed_over_at" TIMESTAMPTZ(6),
  "returned_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "borrow_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "borrow_requests_dates_check" CHECK ("end_date" >= "start_date"),
  CONSTRAINT "borrow_requests_parties_check" CHECK ("borrower_id" <> "lender_id"),
  CONSTRAINT "borrow_requests_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "borrow_requests_borrower_id_fkey" FOREIGN KEY ("borrower_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "borrow_requests_lender_id_fkey" FOREIGN KEY ("lender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "borrow_request_id" UUID NOT NULL,
  "sender_id" UUID NOT NULL,
  "content" VARCHAR(2000) NOT NULL,
  "is_system_message" BOOLEAN NOT NULL DEFAULT false,
  "read_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "messages_borrow_request_id_fkey" FOREIGN KEY ("borrow_request_id") REFERENCES "borrow_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "reviews" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "borrow_request_id" UUID NOT NULL,
  "author_id" UUID NOT NULL,
  "target_user_id" UUID NOT NULL,
  "rating" INTEGER NOT NULL,
  "comment" VARCHAR(1000),
  "is_on_time" BOOLEAN NOT NULL DEFAULT true,
  "is_item_clean" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5),
  CONSTRAINT "reviews_parties_check" CHECK ("author_id" <> "target_user_id"),
  CONSTRAINT "reviews_borrow_request_id_fkey" FOREIGN KEY ("borrow_request_id") REFERENCES "borrow_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "reviews_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "reviews_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "uq_reviews_request_author" ON "reviews"("borrow_request_id", "author_id");

CREATE TABLE "need_requests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "requester_id" UUID NOT NULL,
  "title" VARCHAR(140) NOT NULL,
  "description" TEXT NOT NULL,
  "category" "item_category" NOT NULL,
  "urgency" "need_urgency" NOT NULL DEFAULT 'MEDIUM',
  "status" "need_request_status" NOT NULL DEFAULT 'OPEN',
  "needed_from" TIMESTAMPTZ(6),
  "needed_until" TIMESTAMPTZ(6),
  "neighborhood_name" VARCHAR(120),
  "approx_lat" DOUBLE PRECISION NOT NULL,
  "approx_lng" DOUBLE PRECISION NOT NULL,
  "approx_radius_meters" INTEGER NOT NULL DEFAULT 500,
  "approx_location" geography(Point, 4326),
  "embedding" vector(768),
  "expires_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "need_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "need_requests_privacy_radius_check" CHECK ("approx_radius_meters" >= 300),
  CONSTRAINT "need_requests_dates_check" CHECK ("needed_until" IS NULL OR "needed_from" IS NULL OR "needed_until" >= "needed_from"),
  CONSTRAINT "need_requests_lat_bounds_check" CHECK ("approx_lat" >= -90.0 AND "approx_lat" <= 90.0),
  CONSTRAINT "need_requests_lng_bounds_check" CHECK ("approx_lng" >= -180.0 AND "approx_lng" <= 180.0),
  CONSTRAINT "need_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "reports" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "reporter_id" UUID NOT NULL,
  "reported_user_id" UUID,
  "reported_item_id" UUID,
  "borrow_request_id" UUID,
  "reason" "report_reason" NOT NULL,
  "details" VARCHAR(1500) NOT NULL,
  "status" "report_status" NOT NULL DEFAULT 'OPEN',
  "resolution_note" VARCHAR(1000),
  "resolved_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reports_target_present_check" CHECK (
    "reported_user_id" IS NOT NULL
    OR "reported_item_id" IS NOT NULL
    OR "borrow_request_id" IS NOT NULL
  ),
  CONSTRAINT "reports_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "reports_reported_user_id_fkey" FOREIGN KEY ("reported_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "reports_reported_item_id_fkey" FOREIGN KEY ("reported_item_id") REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "reports_borrow_request_id_fkey" FOREIGN KEY ("borrow_request_id") REFERENCES "borrow_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- 5. Otomatik updated_at ve PostGIS approx_location Senkronizasyon Trigger'ları
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_approx_location()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.approx_lat IS NOT NULL AND NEW.approx_lng IS NOT NULL THEN
    NEW.approx_location = ST_SetSRID(ST_MakePoint(NEW.approx_lng, NEW.approx_lat), 4326)::geography;
  ELSE
    NEW.approx_location = NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON "users"
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_users_sync_approx_location
  BEFORE INSERT OR UPDATE OF "approx_lat", "approx_lng" ON "users"
  FOR EACH ROW EXECUTE FUNCTION public.sync_approx_location();

CREATE TRIGGER trg_items_updated_at
  BEFORE UPDATE ON "items"
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_items_sync_approx_location
  BEFORE INSERT OR UPDATE OF "approx_lat", "approx_lng" ON "items"
  FOR EACH ROW EXECUTE FUNCTION public.sync_approx_location();

CREATE TRIGGER trg_borrow_requests_updated_at
  BEFORE UPDATE ON "borrow_requests"
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_need_requests_updated_at
  BEFORE UPDATE ON "need_requests"
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_need_requests_sync_approx_location
  BEFORE INSERT OR UPDATE OF "approx_lat", "approx_lng" ON "need_requests"
  FOR EACH ROW EXECUTE FUNCTION public.sync_approx_location();

CREATE TRIGGER trg_reports_updated_at
  BEFORE UPDATE ON "reports"
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Performans İndeksleri (B-Tree Cursor Pagination + PostGIS GIST + pgvector HNSW)
-- B-Tree & Cursor Pagination İndeksleri
CREATE INDEX "idx_users_neighborhood" ON "users"("city_name", "district_name", "neighborhood_name");
CREATE INDEX "idx_items_discovery_cursor" ON "items"("status", "category", "created_at" DESC, "id" DESC);
CREATE INDEX "idx_items_owner" ON "items"("owner_id", "created_at" DESC);
CREATE INDEX "idx_item_images_item_order" ON "item_images"("item_id", "sort_order");
CREATE INDEX "idx_borrow_requests_item_calendar" ON "borrow_requests"("item_id", "status", "start_date", "end_date");
CREATE INDEX "idx_borrow_requests_borrower" ON "borrow_requests"("borrower_id", "status", "created_at" DESC);
CREATE INDEX "idx_borrow_requests_lender" ON "borrow_requests"("lender_id", "status", "created_at" DESC);
CREATE INDEX "idx_messages_thread_cursor" ON "messages"("borrow_request_id", "created_at" DESC, "id" DESC);
CREATE INDEX "idx_messages_sender" ON "messages"("sender_id");
CREATE INDEX "idx_reviews_target_user" ON "reviews"("target_user_id", "created_at" DESC);
CREATE INDEX "idx_need_requests_feed_cursor" ON "need_requests"("status", "urgency", "created_at" DESC, "id" DESC);
CREATE INDEX "idx_need_requests_requester" ON "need_requests"("requester_id", "created_at" DESC);
CREATE INDEX "idx_reports_reporter" ON "reports"("reporter_id", "created_at" DESC);
CREATE INDEX "idx_reports_status" ON "reports"("status", "created_at" DESC);

-- Coğrafi Sorgular İçin PostGIS GIST İndeksleri (ST_DWithin / KNN <->)
CREATE INDEX "idx_users_approx_location_gist" ON "users" USING GIST ("approx_location");
CREATE INDEX "idx_items_approx_location_gist" ON "items" USING GIST ("approx_location");
CREATE INDEX "idx_need_requests_approx_location_gist" ON "need_requests" USING GIST ("approx_location");

-- Yapay Zekâ Semantik Arama İçin pgvector HNSW İndeksleri (Cosine Distance <=>)
CREATE INDEX "idx_items_embedding_hnsw"
  ON "items" USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX "idx_need_requests_embedding_hnsw"
  ON "need_requests" USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 7. KVKK Uyumlu Herkese Açık Komşu Profili Görünümü (PII: email ve phone_hash hariç)
CREATE OR REPLACE VIEW public.neighbor_profiles AS
SELECT
  u.id,
  u.display_name,
  u.avatar_url,
  u.bio,
  u.verification_level,
  u.trust_score,
  u.completed_shares_count,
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

-- 8. Rol Yetkileri ve Row-Level Security (RLS) Aktivasyonu
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT SELECT ON "items", "item_images", "reviews", "need_requests" TO anon;

ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "users" FORCE ROW LEVEL SECURITY;

ALTER TABLE "items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "items" FORCE ROW LEVEL SECURITY;

ALTER TABLE "item_images" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "item_images" FORCE ROW LEVEL SECURITY;

ALTER TABLE "borrow_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "borrow_requests" FORCE ROW LEVEL SECURITY;

ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "messages" FORCE ROW LEVEL SECURITY;

ALTER TABLE "reviews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reviews" FORCE ROW LEVEL SECURITY;

ALTER TABLE "need_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "need_requests" FORCE ROW LEVEL SECURITY;

ALTER TABLE "reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reports" FORCE ROW LEVEL SECURITY;

-- 9. Tablo Bazlı RLS Politikaları (En Az Ayrıcalık & IDOR Koruması)

-- [users] Yalnızca hesabın kendi sahibi PII içeren tam satırını okuyabilir/güncelleyebilir.
-- Diğer komşuların genel profil bilgileri `neighbor_profiles` view'ı üzerinden PII'sız sunulur.
CREATE POLICY "users_select_own"
  ON "users"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = "id");

CREATE POLICY "users_insert_own"
  ON "users"
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = "id");

CREATE POLICY "users_update_own"
  ON "users"
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = "id")
  WITH CHECK (auth.uid() = "id");

CREATE POLICY "users_delete_own"
  ON "users"
  FOR DELETE
  TO authenticated
  USING (auth.uid() = "id");

-- [items] Arşivlenmemiş ilanlar herkese açık; arşivli ilanları yalnızca sahibi görebilir.
-- Ekleme, güncelleme ve silme yalnızca ilan sahibine (`owner_id = auth.uid()`) açıktır.
CREATE POLICY "items_select_visible_or_owner"
  ON "items"
  FOR SELECT
  TO anon, authenticated
  USING ("status" <> 'ARCHIVED' OR "owner_id" = auth.uid());

CREATE POLICY "items_insert_owner"
  ON "items"
  FOR INSERT
  TO authenticated
  WITH CHECK ("owner_id" = auth.uid());

CREATE POLICY "items_update_owner"
  ON "items"
  FOR UPDATE
  TO authenticated
  USING ("owner_id" = auth.uid())
  WITH CHECK ("owner_id" = auth.uid());

CREATE POLICY "items_delete_owner"
  ON "items"
  FOR DELETE
  TO authenticated
  USING ("owner_id" = auth.uid());

-- [item_images] Görünür eşyaların fotoğrafları okunabilir; yazma/silme yalnızca eşya sahibine açıktır.
CREATE POLICY "item_images_select_visible"
  ON "item_images"
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM "items" i
      WHERE i."id" = "item_images"."item_id"
        AND (i."status" <> 'ARCHIVED' OR i."owner_id" = auth.uid())
    )
  );

CREATE POLICY "item_images_insert_owner"
  ON "item_images"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM "items" i
      WHERE i."id" = "item_images"."item_id"
        AND i."owner_id" = auth.uid()
    )
  );

CREATE POLICY "item_images_update_owner"
  ON "item_images"
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM "items" i
      WHERE i."id" = "item_images"."item_id"
        AND i."owner_id" = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM "items" i
      WHERE i."id" = "item_images"."item_id"
        AND i."owner_id" = auth.uid()
    )
  );

CREATE POLICY "item_images_delete_owner"
  ON "item_images"
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM "items" i
      WHERE i."id" = "item_images"."item_id"
        AND i."owner_id" = auth.uid()
    )
  );

-- [borrow_requests] Yalnızca ödünç alan (`borrower_id`) veya eşya sahibi (`lender_id`) görebilir ve güncelleyebilir.
CREATE POLICY "borrow_requests_select_participant"
  ON "borrow_requests"
  FOR SELECT
  TO authenticated
  USING ("borrower_id" = auth.uid() OR "lender_id" = auth.uid());

CREATE POLICY "borrow_requests_insert_borrower"
  ON "borrow_requests"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "borrower_id" = auth.uid()
    AND "borrower_id" <> "lender_id"
    AND EXISTS (
      SELECT 1
      FROM "items" i
      WHERE i."id" = "borrow_requests"."item_id"
        AND i."owner_id" = "borrow_requests"."lender_id"
        AND i."status" = 'AVAILABLE'
    )
  );

CREATE POLICY "borrow_requests_update_participant"
  ON "borrow_requests"
  FOR UPDATE
  TO authenticated
  USING ("borrower_id" = auth.uid() OR "lender_id" = auth.uid())
  WITH CHECK ("borrower_id" = auth.uid() OR "lender_id" = auth.uid());

CREATE POLICY "borrow_requests_delete_borrower_pending"
  ON "borrow_requests"
  FOR DELETE
  TO authenticated
  USING ("borrower_id" = auth.uid() AND "status" = 'PENDING');

-- [messages] Yalnızca ilgili `borrow_request` tarafları mesajları okuyabilir ve mesaj gönderebilir.
CREATE POLICY "messages_select_participant"
  ON "messages"
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM "borrow_requests" br
      WHERE br."id" = "messages"."borrow_request_id"
        AND (br."borrower_id" = auth.uid() OR br."lender_id" = auth.uid())
    )
  );

CREATE POLICY "messages_insert_participant"
  ON "messages"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "sender_id" = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM "borrow_requests" br
      WHERE br."id" = "messages"."borrow_request_id"
        AND (br."borrower_id" = auth.uid() OR br."lender_id" = auth.uid())
    )
  );

CREATE POLICY "messages_update_recipient_read"
  ON "messages"
  FOR UPDATE
  TO authenticated
  USING (
    "sender_id" <> auth.uid()
    AND EXISTS (
      SELECT 1
      FROM "borrow_requests" br
      WHERE br."id" = "messages"."borrow_request_id"
        AND (br."borrower_id" = auth.uid() OR br."lender_id" = auth.uid())
    )
  )
  WITH CHECK (
    "sender_id" <> auth.uid()
    AND EXISTS (
      SELECT 1
      FROM "borrow_requests" br
      WHERE br."id" = "messages"."borrow_request_id"
        AND (br."borrower_id" = auth.uid() OR br."lender_id" = auth.uid())
    )
  );

-- [reviews] Komşuluk güven puanı şeffaflığı için değerlendirmeler herkese açıktır;
-- yalnızca tamamlanmış (`RETURNED`) bir paylaşımın tarafı karşı tarafa değerlendirme yazabilir.
CREATE POLICY "reviews_select_public"
  ON "reviews"
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "reviews_insert_completed_participant"
  ON "reviews"
  FOR INSERT
  TO authenticated
  WITH CHECK (
    "author_id" = auth.uid()
    AND "author_id" <> "target_user_id"
    AND EXISTS (
      SELECT 1
      FROM "borrow_requests" br
      WHERE br."id" = "reviews"."borrow_request_id"
        AND br."status" = 'RETURNED'
        AND (
          (br."borrower_id" = auth.uid() AND br."lender_id" = "reviews"."target_user_id")
          OR (br."lender_id" = auth.uid() AND br."borrower_id" = "reviews"."target_user_id")
        )
    )
  );

CREATE POLICY "reviews_delete_author"
  ON "reviews"
  FOR DELETE
  TO authenticated
  USING ("author_id" = auth.uid());

-- [need_requests] Açık/eşleşmiş ihtiyaç ilanları görünürdür; yalnızca ilan sahibi yönetebilir.
CREATE POLICY "need_requests_select_active_or_owner"
  ON "need_requests"
  FOR SELECT
  TO anon, authenticated
  USING ("status" IN ('OPEN', 'MATCHED') OR "requester_id" = auth.uid());

CREATE POLICY "need_requests_insert_owner"
  ON "need_requests"
  FOR INSERT
  TO authenticated
  WITH CHECK ("requester_id" = auth.uid());

CREATE POLICY "need_requests_update_owner"
  ON "need_requests"
  FOR UPDATE
  TO authenticated
  USING ("requester_id" = auth.uid())
  WITH CHECK ("requester_id" = auth.uid());

CREATE POLICY "need_requests_delete_owner"
  ON "need_requests"
  FOR DELETE
  TO authenticated
  USING ("requester_id" = auth.uid());

-- [reports] Şikayet ve raporlar gizlidir; yalnızca raporu oluşturan kullanıcı kendi raporunu görebilir ve ekleyebilir.
-- Moderasyon güncellemeleri yalnızca sunucu tarafı `service_role` üzerinden yapılır.
CREATE POLICY "reports_select_own"
  ON "reports"
  FOR SELECT
  TO authenticated
  USING ("reporter_id" = auth.uid());

CREATE POLICY "reports_insert_own"
  ON "reports"
  FOR INSERT
  TO authenticated
  WITH CHECK ("reporter_id" = auth.uid());
