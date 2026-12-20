import "server-only";
import { getLocalDevState } from "@/lib/auth/local-dev-store";
import { prisma } from "@/lib/prisma";
import { isDatabaseConfigured } from "@/lib/supabase/server";
import type { ItemStatusValue } from "@/lib/validations/enums";

/** Herkese açık detay sayfası olan ilan durumları (PAUSED/ARCHIVED asla indekslenmez). */
export const INDEXABLE_ITEM_STATUSES: readonly ItemStatusValue[] = [
  "AVAILABLE",
  "RESERVED",
  "BORROWED",
];

/** Google sitemap protokolü üst sınırı 50.000; tek dosyada güvenli pay bırakılır. */
export const SITEMAP_MAX_DYNAMIC_ENTRIES = 5000;

export interface SitemapDynamicEntry {
  path: string;
  lastModified: Date;
}

export interface SitemapDynamicEntries {
  items: SitemapDynamicEntry[];
  neighbors: SitemapDynamicEntry[];
}

/**
 * Sitemap için yalnızca herkese açık ilan ve komşu profil yollarını döndürür.
 * PII (e-posta, koordinat) asla seçilmez; yalnızca `id` ve `updatedAt` okunur.
 * Veritabanı erişilemezse sitemap'in tamamen düşmemesi için boş listeye döner.
 */
export async function getSitemapDynamicEntries(
  limit: number = SITEMAP_MAX_DYNAMIC_ENTRIES,
): Promise<SitemapDynamicEntries> {
  const safeLimit = Math.max(0, Math.min(limit, SITEMAP_MAX_DYNAMIC_ENTRIES));
  if (safeLimit === 0) {
    return { items: [], neighbors: [] };
  }

  if (isDatabaseConfigured()) {
    try {
      const items = await prisma.item.findMany({
        where: {
          status: { in: [...INDEXABLE_ITEM_STATUSES] },
          owner: { isActive: true },
        },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take: safeLimit,
        select: { id: true, ownerId: true, updatedAt: true },
      });

      return buildEntriesFromRows(items);
    } catch (error) {
      console.error("[sitemap] dinamik girdiler okunamadı", error);
      return { items: [], neighbors: [] };
    }
  }

  const localItems = [...getLocalDevState().items.values()]
    .filter((item) => INDEXABLE_ITEM_STATUSES.includes(item.status))
    .map((item) => ({
      id: item.id,
      ownerId: item.ownerId,
      updatedAt: item.updatedAt ?? item.createdAt,
    }))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, safeLimit);

  return buildEntriesFromRows(localItems);
}

export function buildEntriesFromRows(
  rows: ReadonlyArray<{ id: string; ownerId: string; updatedAt: Date }>,
): SitemapDynamicEntries {
  const neighborLastModified = new Map<string, Date>();
  const items: SitemapDynamicEntry[] = [];

  for (const row of rows) {
    items.push({ path: `/ilan/${row.id}`, lastModified: row.updatedAt });
    const previous = neighborLastModified.get(row.ownerId);
    if (!previous || previous.getTime() < row.updatedAt.getTime()) {
      neighborLastModified.set(row.ownerId, row.updatedAt);
    }
  }

  const neighbors = [...neighborLastModified.entries()].map(
    ([ownerId, lastModified]) => ({
      path: `/komsu/${ownerId}`,
      lastModified,
    }),
  );

  return { items, neighbors };
}
