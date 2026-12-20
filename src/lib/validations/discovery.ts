import { z } from "zod";
import {
  ITEM_CATEGORIES,
  ITEM_SHARING_TYPES,
  type ItemCategoryValue,
  type ItemSharingTypeValue,
} from "./enums";
import { uuidSchema } from "./schemas";

export const DISCOVERY_RADIUS_OPTIONS = [500, 1000, 3000, 5000] as const;
export type DiscoveryRadiusMeters = (typeof DISCOVERY_RADIUS_OPTIONS)[number];

export const DISCOVERY_RADIUS_LABELS: Record<DiscoveryRadiusMeters, string> = {
  500: "500 m",
  1000: "1 km",
  3000: "3 km",
  5000: "5 km",
};

export const DISCOVERY_SORT_OPTIONS = [
  "relevance",
  "distance",
  "newest",
] as const;
export type DiscoverySortOption = (typeof DISCOVERY_SORT_OPTIONS)[number];

export const DISCOVERY_STATUS_FILTERS = ["AVAILABLE", "ALL_ACTIVE"] as const;
export type DiscoveryStatusFilter = (typeof DISCOVERY_STATUS_FILTERS)[number];

export const discoveryCursorPayloadSchema = z.object({
  id: uuidSchema,
  createdAt: z.string().datetime({ offset: true }),
  offsetRank: z.number().int().min(0).max(5000).optional(),
});

export type DiscoveryCursorPayload = z.infer<
  typeof discoveryCursorPayloadSchema
>;

export function encodeDiscoveryCursor(payload: DiscoveryCursorPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodeDiscoveryCursor(
  raw: string | null | undefined,
): DiscoveryCursorPayload | null {
  if (!raw || raw.length > 256) {
    return null;
  }
  try {
    const decoded = Buffer.from(raw, "base64url").toString("utf8");
    const parsed = JSON.parse(decoded) as unknown;
    const result = discoveryCursorPayloadSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export const discoveryQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(160, "Arama ifadesi en fazla 160 karakter olabilir.")
      .optional()
      .transform((val) => (val && val.length > 0 ? val : undefined)),
    category: z
      .enum(ITEM_CATEGORIES, {
        errorMap: () => ({
          message: "Geçersiz eşya kategorisi filtresi.",
        }),
      })
      .optional(),
    sharingType: z
      .enum(ITEM_SHARING_TYPES, {
        errorMap: () => ({
          message: "Geçersiz paylaşım türü filtresi.",
        }),
      })
      .optional(),
    status: z.enum(DISCOVERY_STATUS_FILTERS).default("AVAILABLE"),
    lat: z.coerce
      .number({
        invalid_type_error: "Enlem değeri sayı olmalıdır.",
      })
      .min(-90, "Enlem -90 ile 90 arasında olmalıdır.")
      .max(90, "Enlem -90 ile 90 arasında olmalıdır.")
      .optional(),
    lng: z.coerce
      .number({
        invalid_type_error: "Boylam değeri sayı olmalıdır.",
      })
      .min(-180, "Boylam -180 ile 180 arasında olmalıdır.")
      .max(180, "Boylam -180 ile 180 arasında olmalıdır.")
      .optional(),
    radiusMeters: z.coerce
      .number({
        invalid_type_error: "Arama yarıçapı sayı olmalıdır.",
      })
      .int("Arama yarıçapı tam sayı olmalıdır.")
      .refine(
        (v): v is DiscoveryRadiusMeters =>
          (DISCOVERY_RADIUS_OPTIONS as readonly number[]).includes(v),
        {
          message:
            "Arama yarıçapı 500m, 1km (1000), 3km (3000) veya 5km (5000) olmalıdır.",
        },
      )
      .default(3000),
    sort: z.enum(DISCOVERY_SORT_OPTIONS).default("relevance"),
    cursor: z
      .string()
      .trim()
      .max(256, "Geçersiz sayfalama imleci.")
      .optional()
      .transform((val) => (val && val.length > 0 ? val : undefined)),
    limit: z.coerce
      .number({
        invalid_type_error: "Sayfa boyutu sayı olmalıdır.",
      })
      .int()
      .min(1, "En az 1 ilan istenebilir.")
      .max(30, "Tek seferde en fazla 30 ilan getirilebilir.")
      .default(12),
  })
  .refine(
    (data) =>
      (data.lat === undefined && data.lng === undefined) ||
      (data.lat !== undefined && data.lng !== undefined),
    {
      message: "Konum filtresi için enlem ve boylam birlikte gönderilmelidir.",
      path: ["lat"],
    },
  )
  .refine(
    (data) => !data.cursor || decodeDiscoveryCursor(data.cursor) !== null,
    {
      message: "Sayfalama imleci geçersiz veya süresi dolmuş.",
      path: ["cursor"],
    },
  );

export type DiscoveryQueryInput = z.infer<typeof discoveryQuerySchema>;

export interface DiscoveryFilterValues {
  q?: string;
  category?: ItemCategoryValue;
  sharingType?: ItemSharingTypeValue;
  status: DiscoveryStatusFilter;
  lat: number;
  lng: number;
  radiusMeters: DiscoveryRadiusMeters;
  sort: DiscoverySortOption;
}

export function getNextLargerRadius(
  current: DiscoveryRadiusMeters,
): DiscoveryRadiusMeters | null {
  const idx = DISCOVERY_RADIUS_OPTIONS.indexOf(current);
  if (idx < 0 || idx >= DISCOVERY_RADIUS_OPTIONS.length - 1) {
    return null;
  }
  return DISCOVERY_RADIUS_OPTIONS[idx + 1] ?? null;
}
