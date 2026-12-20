-- =============================================================================
-- KOMŞU — Faz 5 Veritabanı & Supabase Storage Migration Dosyası
-- Eşya Görselleri Storage Bucket/RLS Politikaları ve pgvector Yardımcıları
-- =============================================================================

-- 1. Eşya görsel depolama yolu sahiplik doğrulayıcısı (Path Traversal & IDOR Koruması)
-- Geçerli format: "<owner_uuid>/<dosya_adi>.(webp|jpg|jpeg|png|avif)"
CREATE OR REPLACE FUNCTION public.is_valid_item_storage_path(
  p_owner_id UUID,
  p_storage_path TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    p_owner_id IS NOT NULL
    AND p_storage_path IS NOT NULL
    AND LENGTH(TRIM(p_storage_path)) BETWEEN 8 AND 512
    AND POSITION('..' IN p_storage_path) = 0
    AND POSITION('\' IN p_storage_path) = 0
    AND SPLIT_PART(p_storage_path, '/', 1) = p_owner_id::TEXT
    AND p_storage_path ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9._-]+\.(webp|jpg|jpeg|png|avif)$';
$$;

GRANT EXECUTE ON FUNCTION public.is_valid_item_storage_path(UUID, TEXT) TO anon, authenticated, service_role;

-- 2. RLS Uyumlu Eşya Embedding Güncelleme Fonksiyonu (SECURITY INVOKER -> items_update_owner RLS geçerli)
CREATE OR REPLACE FUNCTION public.set_item_embedding(
  p_item_id UUID,
  p_embedding vector(768)
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  UPDATE public.items
  SET
    embedding = p_embedding,
    updated_at = CURRENT_TIMESTAMP
  WHERE id = p_item_id;

  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.set_item_embedding(UUID, vector) TO authenticated, service_role;

-- 3. Supabase Storage "item-images" Bucket ve Nesne Bazlı RLS Politikaları
-- (Yalnızca Supabase storage şeması mevcut olduğunda çalıştırılır; PGlite/saf PG16 uyumludur)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'item-images',
      'item-images',
      true,
      5242880,
      ARRAY['image/webp', 'image/jpeg', 'image/png', 'image/avif']
    )
    ON CONFLICT (id) DO UPDATE
    SET
      public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    DROP POLICY IF EXISTS "item_images_storage_select_public" ON storage.objects;
    CREATE POLICY "item_images_storage_select_public"
      ON storage.objects
      FOR SELECT
      TO anon, authenticated
      USING (bucket_id = 'item-images');

    DROP POLICY IF EXISTS "item_images_storage_insert_own_folder" ON storage.objects;
    CREATE POLICY "item_images_storage_insert_own_folder"
      ON storage.objects
      FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'item-images'
        AND public.is_valid_item_storage_path(auth.uid(), name)
      );

    DROP POLICY IF EXISTS "item_images_storage_update_own_folder" ON storage.objects;
    CREATE POLICY "item_images_storage_update_own_folder"
      ON storage.objects
      FOR UPDATE
      TO authenticated
      USING (
        bucket_id = 'item-images'
        AND public.is_valid_item_storage_path(auth.uid(), name)
      )
      WITH CHECK (
        bucket_id = 'item-images'
        AND public.is_valid_item_storage_path(auth.uid(), name)
      );

    DROP POLICY IF EXISTS "item_images_storage_delete_own_folder" ON storage.objects;
    CREATE POLICY "item_images_storage_delete_own_folder"
      ON storage.objects
      FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'item-images'
        AND public.is_valid_item_storage_path(auth.uid(), name)
      );
  END IF;
END
$$;
