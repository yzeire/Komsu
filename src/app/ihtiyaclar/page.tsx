import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/site-header";
import { NeedsBoardClient } from "@/components/needs/needs-board-client";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { DEFAULT_DISCOVERY_NEIGHBORHOOD } from "@/lib/discovery/discovery-service";
import { getOwnerDefaultNeighborhoodContext } from "@/lib/items/item-service";
import { listNearbyNeedRequests } from "@/lib/needs/need-service";
import { formatPublicNeighborhoodLabel } from "@/lib/security/location-privacy";
import { buildPageMetadata } from "@/lib/seo/site-metadata";

export const metadata: Metadata = buildPageMetadata({
  title: "İhtiyaç Panosu (İhtiyacım Var)",
  description:
    "Mahallendeki komşuların ihtiyaç ilanlarını gör, tek tıkla paylaşım teklifi gönder veya kendi ihtiyaç ilanını yapay zekâ eşleştirmesiyle yayınla.",
  path: "/ihtiyaclar",
});

export default async function NeedsPage() {
  const sessionUser = await getCurrentSessionUser();
  const ownerCtx = sessionUser
    ? await getOwnerDefaultNeighborhoodContext(sessionUser)
    : null;

  const center = ownerCtx
    ? { lat: ownerCtx.approxLat, lng: ownerCtx.approxLng }
    : null;

  const { needs } = await listNearbyNeedRequests({
    viewerUserId: sessionUser?.id ?? null,
    center,
    query: {
      radiusMeters: 5000,
      limit: 30,
    },
  });

  const neighborhoodLabel = formatPublicNeighborhoodLabel({
    neighborhoodName:
      ownerCtx?.neighborhoodName ??
      DEFAULT_DISCOVERY_NEIGHBORHOOD.neighborhoodName,
    districtName:
      ownerCtx?.districtName ?? DEFAULT_DISCOVERY_NEIGHBORHOOD.districtName,
    cityName:
      ownerCtx?.cityName ?? DEFAULT_DISCOVERY_NEIGHBORHOOD.cityName,
  });

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 pb-24 sm:px-6 md:pb-12">
        <NeedsBoardClient
          initialNeeds={needs}
          isAuthenticated={Boolean(sessionUser)}
          neighborhoodLabel={neighborhoodLabel}
        />
      </main>
    </div>
  );
}
