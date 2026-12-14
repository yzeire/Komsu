-- =============================================================================
-- KOMŞU — PostGIS GIST ve pgvector HNSW İndeks Sorgu Planı (EXPLAIN ANALYZE)
-- Supabase SQL Editor veya psql üzerinde doğrudan çalıştırılarak indeks kullanımı doğrulanır.
-- =============================================================================

BEGIN;

-- Küçük tablo boyutlarında dahi PostgreSQL planlayıcısının GIST ve HNSW indekslerini
-- doğrulayabilmesi için işlem (transaction) bazlı seqscan kapatılır:
SET LOCAL enable_seqscan = off;

-- 1. PostGIS GIST İndeksi Doğrulaması (~1.5km yarıçap içi uygun eşyalar, cursor pagination ile)
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT
  i.id,
  i.title,
  i.category,
  i.status,
  i.approx_lat,
  i.approx_lng,
  i.created_at
FROM public.items i
WHERE i.status = 'AVAILABLE'
  AND ST_DWithin(
    i.approx_location,
    ST_SetSRID(ST_MakePoint(29.0275, 40.9905), 4326)::geography,
    1500
  )
ORDER BY i.created_at DESC, i.id DESC
LIMIT 20;

-- 2. pgvector HNSW İndeksi Doğrulaması (768 boyutlu Gemini embedding kosinüs yakınlığı <=>)
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT
  i.id,
  i.title,
  i.category,
  1 - (i.embedding <=> array_fill(0.05::real, ARRAY[768])::vector(768)) AS similarity
FROM public.items i
WHERE i.embedding IS NOT NULL
ORDER BY i.embedding <=> array_fill(0.05::real, ARRAY[768])::vector(768)
LIMIT 10;

-- 3. NeedRequest pgvector HNSW İndeksi Doğrulaması
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT
  nr.id,
  nr.title,
  nr.urgency,
  1 - (nr.embedding <=> array_fill(0.05::real, ARRAY[768])::vector(768)) AS similarity
FROM public.need_requests nr
WHERE nr.embedding IS NOT NULL
ORDER BY nr.embedding <=> array_fill(0.05::real, ARRAY[768])::vector(768)
LIMIT 10;

ROLLBACK;
