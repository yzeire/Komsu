import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnerDefaultNeighborhoodContext } from "@/lib/items/item-service";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";
import { getPersonalizedNearbyRecommendations } from "@/lib/recommendations/recommendation-service";
import { getSustainabilityImpactSummary } from "@/lib/sustainability/impact-service";

export async function GET(request: NextRequest) {
  const sessionUser = await getCurrentSessionUser();
  const rl = await checkRateLimit(
    "discovery",
    extractClientIdentifier(request.headers, sessionUser?.id),
  );
  if (!rl.success) {
    return createRateLimitErrorResponse(rl);
  }

  const sp = request.nextUrl.searchParams;
  const limitParam = Number(sp.get("limit") ?? 6);
  const limit = Number.isFinite(limitParam)
    ? Math.min(Math.max(Math.trunc(limitParam), 1), 12)
    : 6;

  const ownerCtx = sessionUser
    ? await getOwnerDefaultNeighborhoodContext(sessionUser)
    : null;

  const [recommendations, sustainability] = await Promise.all([
    getPersonalizedNearbyRecommendations({
      userId: sessionUser?.id ?? null,
      center: ownerCtx
        ? { lat: ownerCtx.approxLat, lng: ownerCtx.approxLng }
        : null,
      limit,
    }),
    getSustainabilityImpactSummary({
      userId: sessionUser?.id ?? null,
      neighborhoodName: ownerCtx?.neighborhoodName ?? null,
      districtName: ownerCtx?.districtName ?? null,
    }),
  ]);

  return NextResponse.json(
    {
      ok: true,
      data: {
        recommendations,
        sustainability,
      },
    },
    {
      status: 200,
      headers: {
        ...rl.headers,
        "Cache-Control": "private, max-age=60, stale-while-revalidate=120",
      },
    },
  );
}
