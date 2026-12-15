-- =============================================================================
-- KOMŞU — Faz 3 Veritabanı Migration Dosyası
-- Kimlik Doğrulama, Onboarding, KVKK Açık Rıza Kayıtları ve Komşu Güven Rozetleri
-- =============================================================================

-- 1. users Tablosuna Faz 3 Alanlarının Eklenmesi
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "onboarding_completed_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "kvkk_accepted_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "explicit_consent_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "kvkk_policy_version" VARCHAR(20) NOT NULL DEFAULT '2026.1',
  ADD COLUMN IF NOT EXISTS "avg_response_minutes" INTEGER;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'users_avg_response_minutes_check'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_avg_response_minutes_check"
      CHECK ("avg_response_minutes" IS NULL OR "avg_response_minutes" >= 0);
  END IF;
END
$$;

-- 2. KVKK Uyumlu Herkese Açık Komşu Profili Görünümü Güncellemesi
-- Not: PostgreSQL CREATE OR REPLACE VIEW kuralı gereği mevcut sütun sırası korunur,
-- yeni güvenli sütunlar ("avg_response_minutes") sona eklenir; PII (email, full_name, phone_hash, kvkk zaman damgaları) gizli kalır.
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
  u.created_at,
  u.avg_response_minutes
FROM public.users u
WHERE u.is_active = true;

GRANT SELECT ON public.neighbor_profiles TO anon, authenticated, service_role;

-- 3. Supabase Auth (auth.users) -> public.users Otomatik Senkronizasyon Fonksiyonu
CREATE OR REPLACE FUNCTION public.handle_supabase_auth_user_sync()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_full_name TEXT;
  raw_display_name TEXT;
  raw_avatar_url TEXT;
  is_email_confirmed BOOLEAN;
BEGIN
  raw_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'name'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );

  raw_display_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'display_name'), ''),
    LEFT(raw_full_name, 60)
  );

  raw_avatar_url := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'avatar_url'), '');
  is_email_confirmed := NEW.email_confirmed_at IS NOT NULL;

  INSERT INTO public.users (
    id,
    email,
    full_name,
    display_name,
    avatar_url,
    verification_level,
    email_verified_at,
    kvkk_accepted_at,
    explicit_consent_at
  )
  VALUES (
    NEW.id,
    NEW.email,
    LEFT(raw_full_name, 120),
    LEFT(raw_display_name, 60),
    raw_avatar_url,
    CASE WHEN is_email_confirmed THEN 'EMAIL_VERIFIED'::public.verification_level ELSE 'UNVERIFIED'::public.verification_level END,
    NEW.email_confirmed_at,
    CASE WHEN (NEW.raw_user_meta_data ->> 'kvkk_accepted') = 'true' THEN CURRENT_TIMESTAMP ELSE NULL END,
    CASE WHEN (NEW.raw_user_meta_data ->> 'explicit_consent') = 'true' THEN CURRENT_TIMESTAMP ELSE NULL END
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    email_verified_at = COALESCE(public.users.email_verified_at, EXCLUDED.email_verified_at),
    verification_level = CASE
      WHEN public.users.verification_level = 'UNVERIFIED' AND is_email_confirmed
        THEN 'EMAIL_VERIFIED'::public.verification_level
      ELSE public.users.verification_level
    END,
    avatar_url = COALESCE(public.users.avatar_url, EXCLUDED.avatar_url);

  RETURN NEW;
END;
$$;

-- Supabase ortamında auth.users tablosu mevcutsa trigger otomatik bağlanır
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'auth' AND table_name = 'users'
  ) THEN
    DROP TRIGGER IF EXISTS trg_on_auth_user_synced ON auth.users;
    CREATE TRIGGER trg_on_auth_user_synced
      AFTER INSERT OR UPDATE OF email, email_confirmed_at, raw_user_meta_data
      ON auth.users
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_supabase_auth_user_sync();
  END IF;
END
$$;
