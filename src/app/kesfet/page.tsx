import type { Metadata } from "next";
import Link from "next/link";
import { PlusCircle, ShieldCheck } from "lucide-react";
import { DiscoveryClientShell } from "@/components/discovery/discovery-client-shell";
import { SiteHeader } from "@/components/layout/site-header";
import { Button } from "@/components/ui/button";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  DEFAULT_DISCOVERY_CENTER,
  DEFAULT_DISCOVERY_NEIGHBORHOOD,
  searchNearbyItems,
} from "@/lib/discovery/discovery-service";
import { getOwnerDefaultNeighborhoodContext } from "@/lib/items/item-service";
import { discoveryQuerySchema } from "@/lib/validations";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "Yakın Çevreni Keşfet",
  description:
    "Mahallendeki paylaşılabilir eşyaları yarıçap, kategori, doğal dil hibrit araması ve gizlilik korumalı harita üzerinden keşfet.",
  path: "/kesfet",
});

interface DiscoveryPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickFirstString(
  val: string | string[] | undefined,
): string | undefined {
  if (Array.isArray(val)) return val[0];
  return val;
}

export default async function DiscoveryPage({
  searchParams,
}: DiscoveryPageProps) {
  const [resolvedParams, sessionUser] = await Promise.all([
    searchParams,
    getCurrentSessionUser(),
  ]);

  let fallbackCenter = DEFAULT_DISCOVERY_CENTER;
  let neighborhoodLabel = `${DEFAULT_DISCOVERY_NEIGHBORHOOD.neighborhoodName}, ${DEFAULT_DISCOVERY_NEIGHBORHOOD.districtName}`;

  if (sessionUser) {
    const ownerCtx = await getOwnerDefaultNeighborhoodContext(sessionUser);
    fallbackCenter = { lat: ownerCtx.approxLat, lng: ownerCtx.approxLng };
    neighborhoodLabel = `${ownerCtx.neighborhoodName}, ${ownerCtx.districtName}`;
  }

  const parsed = discoveryQuerySchema.safeParse({
    q: pickFirstString(resolvedParams.q),
    category: pickFirstString(resolvedParams.category),
    sharingType: pickFirstString(resolvedParams.sharingType),
    status: pickFirstString(resolvedParams.status),
    lat: pickFirstString(resolvedParams.lat),
    lng: pickFirstString(resolvedParams.lng),
    radiusMeters: pickFirstString(resolvedParams.radiusMeters),
    sort: pickFirstString(resolvedParams.sort),
    cursor: pickFirstString(resolvedParams.cursor),
    limit: pickFirstString(resolvedParams.limit),
  });

  const safeQuery = parsed.success
    ? parsed.data
    : discoveryQuerySchema.parse({});

  const initialResult = await searchNearbyItems(safeQuery, {
    fallbackCenter,
  });

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-primary uppercase">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Konum Gizliliği Korumalı Mahalle Keşfi</span>
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Yakın Çevrendeki Paylaşım İlanları
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Anahtar kelime veya doğal dil ile aradığın eşyayı bul, yarıçapı
              ayarla ya da harita üzerinden mahalle bölgelerini incele.
            </p>
          </div>

          <Button asChild className="shrink-0">
            <Link href={sessionUser ? "/ilan/ekle" : "/giris?next=/ilan/ekle"}>
              <PlusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Eşya Paylaş</span>
            </Link>
          </Button>
        </div>

        <DiscoveryClientShell
          initialResult={initialResult}
          initialNeighborhoodName={neighborhoodLabel}
          isAuthenticated={Boolean(sessionUser)}
        />
      </main>
    </div>
  );
}
