import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { getOwnerDefaultNeighborhoodContext } from "@/lib/items/item-service";
import {
  createNeedRequestWithAiMatching,
  listNearbyNeedRequests,
} from "@/lib/needs/need-service";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";
import type { CreateNeedFormInput, NeedFeedQueryInput } from "@/lib/validations/needs";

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
  const query: NeedFeedQueryInput = {
    category: (sp.get("category") ?? undefined) as NeedFeedQueryInput["category"],
    urgency: (sp.get("urgency") ?? undefined) as NeedFeedQueryInput["urgency"],
    status: (sp.get("status") ?? undefined) as NeedFeedQueryInput["status"],
    radiusMeters: sp.get("radiusMeters")
      ? (Number(sp.get("radiusMeters")) as NeedFeedQueryInput["radiusMeters"])
      : undefined,
    limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
  };

  try {
    const ownerCtx = sessionUser
      ? await getOwnerDefaultNeighborhoodContext(sessionUser)
      : null;

    const result = await listNearbyNeedRequests({
      viewerUserId: sessionUser?.id ?? null,
      center: ownerCtx
        ? { lat: ownerCtx.approxLat, lng: ownerCtx.approxLng }
        : null,
      query,
    });

    return NextResponse.json(
      { ok: true, data: result },
      { status: 200, headers: rl.headers },
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_QUERY",
          message:
            err instanceof Error
              ? err.message
              : "İhtiyaç ilanları sorgulanamadı.",
        },
      },
      { status: 400, headers: rl.headers },
    );
  }
}

export async function POST(request: NextRequest) {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message: "İhtiyaç ilanı oluşturmak için oturum açmalısınız.",
        },
      },
      { status: 401 },
    );
  }

  const rl = await checkRateLimit(
    "mutation",
    extractClientIdentifier(request.headers, sessionUser.id),
  );
  if (!rl.success) {
    return createRateLimitErrorResponse(rl);
  }

  let body: CreateNeedFormInput;
  try {
    body = (await request.json()) as CreateNeedFormInput;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_JSON",
          message: "Geçersiz JSON istek gövdesi.",
        },
      },
      { status: 400, headers: rl.headers },
    );
  }

  const ownerCtx = await getOwnerDefaultNeighborhoodContext(sessionUser);

  const outcome = await createNeedRequestWithAiMatching({
    requesterId: sessionUser.id,
    requesterDisplayName: sessionUser.displayName,
    fallbackCenter: { lat: ownerCtx.approxLat, lng: ownerCtx.approxLng },
    fallbackNeighborhood: {
      neighborhoodName: ownerCtx.neighborhoodName,
      districtName: ownerCtx.districtName,
      cityName: ownerCtx.cityName,
    },
    input: body,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: outcome.code,
          message: outcome.message,
          fieldErrors: outcome.fieldErrors,
        },
      },
      { status: 400, headers: rl.headers },
    );
  }

  return NextResponse.json(
    { ok: true, data: outcome },
    { status: 201, headers: rl.headers },
  );
}
