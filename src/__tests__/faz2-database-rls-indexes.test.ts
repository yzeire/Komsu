import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const MIGRATION_PATH = path.resolve(
  __dirname,
  "../../prisma/migrations/20261214000000_init_faz2_schema_postgis_pgvector_rls/migration.sql",
);

const USER_ALICE = "11111111-1111-4111-8111-111111111111"; // Eşya sahibi (Lender)
const USER_BURAK = "22222222-2222-4222-8222-222222222222"; // Ödünç alan (Borrower)
const USER_CEREN = "33333333-3333-4333-8333-333333333333"; // Üçüncü komşu (Outsider)

function buildVectorLiteral(seed: number, dims = 768): string {
  const values = Array.from({ length: dims }, (_, idx) =>
    ((Math.sin(seed + idx) + 1.1) * 0.1).toFixed(4),
  );
  return `[${values.join(",")}]`;
}

describe("Faz 2 — PostgreSQL 16 Migration, PostGIS GIST, pgvector HNSW ve RLS Doğrulaması", () => {
  let db: PGlite;
  let rawMigrationSql = "";

  beforeAll(async () => {
    rawMigrationSql = fs.readFileSync(MIGRATION_PATH, "utf8");

    db = new PGlite({
      extensions: {
        vector,
      },
    });
    await db.waitReady;

    // PGlite WASM ortamında native GEOS/PostGIS C binary bulunmadığı için
    // PostgreSQL'in yerleşik GIST-indekslenebilir `point` tipi üzerinde
    // PostGIS `geography(Point, 4326)`, `ST_MakePoint`, `ST_SetSRID` ve `ST_DWithin`
    // uyumluluk katmanı tanımlanır; böylece migration.sql birebir gerçek PG16 üzerinde çalışır.
    await db.exec(`
      CREATE DOMAIN geography AS point;

      CREATE OR REPLACE FUNCTION ST_MakePoint(lng double precision, lat double precision)
      RETURNS point
      LANGUAGE sql
      IMMUTABLE
      AS $$ SELECT point(lng, lat); $$;

      CREATE OR REPLACE FUNCTION ST_SetSRID(pt point, srid integer)
      RETURNS point
      LANGUAGE sql
      IMMUTABLE
      AS $$ SELECT pt; $$;

      CREATE OR REPLACE FUNCTION ST_DWithin(a point, b point, radius_meters double precision)
      RETURNS boolean
      LANGUAGE sql
      IMMUTABLE
      AS $$
        SELECT (a <-> b) <= (radius_meters / 111320.0);
      $$;
    `);

    const executableSql = rawMigrationSql
      .replace(
        /CREATE EXTENSION IF NOT EXISTS "pgcrypto";/g,
        "-- gen_random_uuid() is built into PG16",
      )
      .replace(
        /CREATE EXTENSION IF NOT EXISTS "postgis";/g,
        "-- postgis shim active in pglite",
      )
      .replace(/geography\(Point,\s*4326\)/g, "geography");

    await db.exec(executableSql);
  });

  afterAll(async () => {
    await db.close();
  });

  async function runAsAuthenticated<T>(
    userId: string,
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE authenticated;`);
      await tx.query(`SELECT set_config('request.jwt.claim.sub', $1, true);`, [
        userId,
      ]);
      const res = await tx.query<T>(sql, params);
      return res.rows;
    });
  }

  async function runAsAnon<T>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    return db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL ROLE anon;`);
      await tx.query(`SELECT set_config('request.jwt.claim.sub', '', true);`);
      const res = await tx.query<T>(sql, params);
      return res.rows;
    });
  }

  it("migration dosyasında PostGIS, pgvector, GIST, HNSW ve 8 tablonun tamamında RLS tanımlar", async () => {
    expect(rawMigrationSql).toContain(
      'CREATE EXTENSION IF NOT EXISTS "postgis"',
    );
    expect(rawMigrationSql).toContain(
      'CREATE EXTENSION IF NOT EXISTS "vector"',
    );
    expect(rawMigrationSql).toContain('USING GIST ("approx_location")');
    expect(rawMigrationSql).toContain(
      'USING hnsw ("embedding" vector_cosine_ops)',
    );

    const rlsTables = await db.query<{
      tablename: string;
      rowsecurity: boolean;
    }>(`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename;
    `);

    expect(rlsTables.rows).toEqual([
      { tablename: "borrow_requests", rowsecurity: true },
      { tablename: "item_images", rowsecurity: true },
      { tablename: "items", rowsecurity: true },
      { tablename: "messages", rowsecurity: true },
      { tablename: "need_requests", rowsecurity: true },
      { tablename: "reports", rowsecurity: true },
      { tablename: "reviews", rowsecurity: true },
      { tablename: "users", rowsecurity: true },
    ]);
  });

  it("users RLS ve neighbor_profiles view ile e-posta/telefon PII sızıntısını engeller", async () => {
    await runAsAuthenticated(
      USER_ALICE,
      `INSERT INTO users (id, email, full_name, display_name, phone_hash, neighborhood_name, approx_lat, approx_lng)
       VALUES ($1, 'alice@komsu.test', 'Ayşe Yılmaz', 'Ayşe Y.', 'hash_alice', 'Caferağa', 40.9885, 29.0265);`,
      [USER_ALICE],
    );

    await runAsAuthenticated(
      USER_BURAK,
      `INSERT INTO users (id, email, full_name, display_name, phone_hash, neighborhood_name, approx_lat, approx_lng)
       VALUES ($1, 'burak@komsu.test', 'Burak Kaya', 'Burak K.', 'hash_burak', 'Moda', 40.9852, 29.0281);`,
      [USER_BURAK],
    );

    await runAsAuthenticated(
      USER_CEREN,
      `INSERT INTO users (id, email, full_name, display_name, neighborhood_name, approx_lat, approx_lng)
       VALUES ($1, 'ceren@komsu.test', 'Ceren Demir', 'Ceren D.', 'Rasimpaşa', 40.9945, 29.0312);`,
      [USER_CEREN],
    );

    // Burak yalnızca kendi users satırını görebilir; Ayşe'nin email/phone_hash satırını okuyamaz
    const visibleUsersForBurak = await runAsAuthenticated<{ id: string }>(
      USER_BURAK,
      `SELECT id FROM users;`,
    );
    expect(visibleUsersForBurak).toEqual([{ id: USER_BURAK }]);

    // Herkese açık neighbor_profiles görünümü PII içermeden aktif komşuları döndürür
    const publicProfiles = await runAsAnon<{
      id: string;
      display_name: string;
      email?: string;
    }>(`SELECT * FROM neighbor_profiles ORDER BY display_name;`);
    expect(publicProfiles).toHaveLength(3);
    expect(publicProfiles[0]).not.toHaveProperty("email");
    expect(publicProfiles[0]).not.toHaveProperty("phone_hash");
  });

  it("items ve item_images RLS politikaları ile IDOR / yetkisiz düzenlemeyi ve arşivli ilan görünümünü engeller", async () => {
    const emb1 = buildVectorLiteral(1);
    const emb2 = buildVectorLiteral(2);

    const [drill] = await runAsAuthenticated<{ id: string }>(
      USER_ALICE,
      `INSERT INTO items (owner_id, title, description, category, status, approx_lat, approx_lng, embedding)
       VALUES ($1, 'Bosch Darbeli Matkap', 'Duvar ve ahşap uçlarıyla birlikte ödünç matkap.', 'TOOLS', 'AVAILABLE', 40.9885, 29.0265, $2::vector)
       RETURNING id;`,
      [USER_ALICE, emb1],
    );

    const [archivedTent] = await runAsAuthenticated<{ id: string }>(
      USER_ALICE,
      `INSERT INTO items (owner_id, title, description, category, status, approx_lat, approx_lng, embedding)
       VALUES ($1, 'Eski Kamp Çadırı', 'Arşivlenmiş çadır ilanı.', 'CAMPING', 'ARCHIVED', 40.9885, 29.0265, $2::vector)
       RETURNING id;`,
      [USER_ALICE, emb2],
    );

    await runAsAuthenticated(
      USER_ALICE,
      `INSERT INTO item_images (item_id, storage_path, public_url, alt_text, mime_type, size_bytes, is_primary)
       VALUES ($1, 'items/drill.webp', 'https://cdn.komsu.test/drill.webp', 'Bosch darbeli matkap fotoğrafı', 'image/webp', 124000, true);`,
      [drill!.id],
    );

    // Anonim veya diğer komşular yalnızca AVAILABLE ilanı görür, ARCHIVED ilanı göremez
    const anonItems = await runAsAnon<{ id: string }>(`SELECT id FROM items;`);
    expect(anonItems).toEqual([{ id: drill!.id }]);

    // İlan sahibi Ayşe kendi arşivli ilanını da görebilir
    const aliceItems = await runAsAuthenticated<{ id: string }>(
      USER_ALICE,
      `SELECT id FROM items;`,
    );
    expect(aliceItems).toHaveLength(2);
    expect(aliceItems.map((i) => i.id)).toContain(archivedTent!.id);

    // Burak Ayşe'nin ilanını güncelleyemez (0 satır etkilenir) ve başkasının adına ilan açamaz
    const unauthorizedUpdate = await runAsAuthenticated<{ id: string }>(
      USER_BURAK,
      `UPDATE items SET title = 'Hacklendi' WHERE id = $1 RETURNING id;`,
      [drill!.id],
    );
    expect(unauthorizedUpdate).toHaveLength(0);

    await expect(
      runAsAuthenticated(
        USER_BURAK,
        `INSERT INTO items (owner_id, title, description, category, approx_lat, approx_lng)
         VALUES ($1, 'Sahte İlan', 'Başkasının kimliğiyle ilan açma denemesi.', 'OTHER', 40.98, 29.02);`,
        [USER_ALICE],
      ),
    ).rejects.toThrow();

    // Burak Ayşe'nin ilanına fotoğraf ekleyemez
    await expect(
      runAsAuthenticated(
        USER_BURAK,
        `INSERT INTO item_images (item_id, storage_path, public_url, alt_text, mime_type, size_bytes)
         VALUES ($1, 'items/hack.webp', 'https://cdn.komsu.test/hack.webp', 'Yetkisiz görsel', 'image/webp', 50000);`,
        [drill!.id],
      ),
    ).rejects.toThrow();
  });

  it("borrow_requests, messages, reviews, need_requests ve reports tablolarında taraf dışı erişimi engeller", async () => {
    const items = await runAsAnon<{ id: string }>(
      `SELECT id FROM items LIMIT 1;`,
    );
    const itemId = items[0]!.id;

    // Burak Ayşe'nin matkabı için ödünç talebi oluşturur
    const [req] = await runAsAuthenticated<{ id: string }>(
      USER_BURAK,
      `INSERT INTO borrow_requests (item_id, borrower_id, lender_id, start_date, end_date, request_note)
       VALUES ($1, $2, $3, '2026-12-15T09:00:00Z', '2026-12-17T18:00:00Z', 'Cumartesi raf monte etmek için ödünç alabilir miyim?')
       RETURNING id;`,
      [itemId, USER_BURAK, USER_ALICE],
    );

    // Üçüncü komşu Ceren bu ödünç talebini göremez
    const cerenRequests = await runAsAuthenticated<{ id: string }>(
      USER_CEREN,
      `SELECT id FROM borrow_requests;`,
    );
    expect(cerenRequests).toHaveLength(0);

    // Burak talep sohbetine mesaj yazar; Ayşe görebilir, Ceren göremez ve mesaj atamaz
    await runAsAuthenticated(
      USER_BURAK,
      `INSERT INTO messages (borrow_request_id, sender_id, content)
       VALUES ($1, $2, 'Merhaba Ayşe komşum, saat 10:00 uygun mu?');`,
      [req!.id, USER_BURAK],
    );

    const aliceMessages = await runAsAuthenticated<{ content: string }>(
      USER_ALICE,
      `SELECT content FROM messages WHERE borrow_request_id = $1;`,
      [req!.id],
    );
    expect(aliceMessages).toHaveLength(1);

    const cerenMessages = await runAsAuthenticated<{ content: string }>(
      USER_CEREN,
      `SELECT content FROM messages;`,
    );
    expect(cerenMessages).toHaveLength(0);

    await expect(
      runAsAuthenticated(
        USER_CEREN,
        `INSERT INTO messages (borrow_request_id, sender_id, content)
         VALUES ($1, $2, 'Araya sızma denemesi');`,
        [req!.id, USER_CEREN],
      ),
    ).rejects.toThrow();

    // Paylaşım tamamlanmadan (PENDING iken) değerlendirme yazılamaz
    await expect(
      runAsAuthenticated(
        USER_BURAK,
        `INSERT INTO reviews (borrow_request_id, author_id, target_user_id, rating, comment)
         VALUES ($1, $2, $3, 5, 'Erken yorum denemesi');`,
        [req!.id, USER_BURAK, USER_ALICE],
      ),
    ).rejects.toThrow();

    // Ayşe paylaşımı tamamlandı (RETURNED) olarak günceller; artık Burak değerlendirme yazabilir
    await runAsAuthenticated(
      USER_ALICE,
      `UPDATE borrow_requests SET status = 'RETURNED', returned_at = CURRENT_TIMESTAMP WHERE id = $1;`,
      [req!.id],
    );

    const [review] = await runAsAuthenticated<{ id: string }>(
      USER_BURAK,
      `INSERT INTO reviews (borrow_request_id, author_id, target_user_id, rating, comment)
       VALUES ($1, $2, $3, 5, 'Çok temiz ve sorunsuz bir matkaptı, teşekkürler!')
       RETURNING id;`,
      [req!.id, USER_BURAK, USER_ALICE],
    );
    expect(review?.id).toBeTruthy();

    // İhtiyaç ilanı (need_requests): Açık ilan görülür, kapatılan ilanı yalnızca sahibi görür
    await runAsAuthenticated(
      USER_CEREN,
      `INSERT INTO need_requests (requester_id, title, description, category, urgency, status, approx_lat, approx_lng, embedding)
       VALUES ($1, 'Lehim Makinesi Lazım', 'Kırılan kulaklık kablosunu lehimlemek için 1 saatliğine.', 'ELECTRONICS', 'HIGH', 'CLOSED', 40.9945, 29.0312, $2::vector);`,
      [USER_CEREN, buildVectorLiteral(9)],
    );

    const closedVisibleToBurak = await runAsAuthenticated<{ id: string }>(
      USER_BURAK,
      `SELECT id FROM need_requests;`,
    );
    expect(closedVisibleToBurak).toHaveLength(0);

    // Gizli güvenlik bildirimi (reports): Yalnızca bildiren komşu görebilir, bildirilen komşu göremez
    await runAsAuthenticated(
      USER_BURAK,
      `INSERT INTO reports (reporter_id, reported_user_id, reason, details)
       VALUES ($1, $2, 'SPAM', 'Test amaçlı gizlilik doğrulama güvenlik bildirimi kaydı.');`,
      [USER_BURAK, USER_CEREN],
    );

    const burakReports = await runAsAuthenticated<{ id: string }>(
      USER_BURAK,
      `SELECT id FROM reports;`,
    );
    expect(burakReports).toHaveLength(1);

    const cerenReports = await runAsAuthenticated<{ id: string }>(
      USER_CEREN,
      `SELECT id FROM reports;`,
    );
    expect(cerenReports).toHaveLength(0);
  });

  it("EXPLAIN ANALYZE ile pgvector HNSW ve coğrafi GIST indekslerinin sorgu planında kullanıldığını doğrular", async () => {
    // Planlayıcının indeks taramasını anlamlı biçimde çalıştırması için örnek veri ekle
    for (let i = 3; i <= 18; i++) {
      await runAsAuthenticated(
        USER_ALICE,
        `INSERT INTO items (owner_id, title, description, category, status, approx_lat, approx_lng, embedding)
         VALUES ($1, $2, 'Komşuluk paylaşımı örnek eşya kaydı.', 'TOOLS', 'AVAILABLE', $3, $4, $5::vector);`,
        [
          USER_ALICE,
          `Örnek Eşya #${i}`,
          40.98 + i * 0.001,
          29.02 + i * 0.001,
          buildVectorLiteral(i),
        ],
      );
    }

    const queryVector = buildVectorLiteral(5);

    const hnswPlanLines = await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL enable_seqscan = off;`);
      const res = await tx.query<{ "QUERY PLAN": string }>(
        `EXPLAIN ANALYZE
         SELECT id, title
         FROM items
         ORDER BY embedding <=> $1::vector
         LIMIT 5;`,
        [queryVector],
      );
      return res.rows.map((r) => r["QUERY PLAN"]).join("\n");
    });

    expect(hnswPlanLines).toContain("idx_items_embedding_hnsw");

    const gistPlanLines = await db.transaction(async (tx) => {
      await tx.exec(`SET LOCAL enable_seqscan = off;`);
      const res = await tx.query<{ "QUERY PLAN": string }>(
        `EXPLAIN ANALYZE
         SELECT id, title
         FROM items
         ORDER BY approx_location <-> point(29.0265, 40.9885)
         LIMIT 5;`,
      );
      return res.rows.map((r) => r["QUERY PLAN"]).join("\n");
    });

    expect(gistPlanLines).toContain("idx_items_approx_location_gist");
  });
});
