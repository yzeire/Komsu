import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { searchNearbyItems } from "@/lib/discovery/discovery-service";
import { getOwnerDefaultNeighborhoodContext } from "@/lib/items/item-service";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";
import { discoveryQuerySchema, validateWithZod } from "@/lib/validations";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const sessionUser = await getCurrentSessionUser();
  const identifier = extractClientIdentifier(request.headers, sessionUser?.id);
  const rateLimit = await checkRateLimit("discovery", identifier);

  if (!rateLimit.success) {
    return createRateLimitErrorResponse(rateLimit);
  }

  const sp = request.nextUrl.searchParams;
  const rawParams = {
    q: sp.get("q") ?? undefined,
    category: sp.get("category") || undefined,
    sharingType: sp.get("sharingType") || undefined,
    status: sp.get("status") || undefined,
    lat: sp.get("lat") ?? undefined,
    lng: sp.get("lng") ?? undefined,
    radiusMeters: sp.get("radiusMeters") ?? undefined,
    sort: sp.get("sort") || undefined,
    cursor: sp.get("cursor") ?? undefined,
    limit: sp.get("limit") ?? undefined,
  };

  const validated = validateWithZod(discoveryQuerySchema, rawParams);
  if (!validated.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_QUERY_PARAMS",
          message: validated.message,
          fieldErrors: validated.fieldErrors,
        },
      },
      {
        status: 400,
        headers: {
          ...rateLimit.headers,
          "Cache-Control": "no-store",
        },
      },
    );
  }

  let fallbackCenter: { lat: number; lng: number } | undefined;
  if (
    validated.data.lat === undefined &&
    validated.data.lng === undefined &&
    sessionUser
  ) {
    const ctx = await getOwnerDefaultNeighborhoodContext(sessionUser);
    fallbackCenter = { lat: ctx.approxLat, lng: ctx.approxLng };
  }

  const result = await searchNearbyItems(validated.data, { fallbackCenter });

  return NextResponse.json(
    {
      ok: true,
      data: result,
    },
    {
      status: 200,
      headers: {
        ...rateLimit.headers,
        "Cache-Control": "private, no-store",
      },
    },
  );
}
