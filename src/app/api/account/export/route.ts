import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { exportUserKvkkDataBundle } from "@/lib/profile/profile-service";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";

/**
 * KVKK Madde 11 Kişisel Veri Taşınabilirliği Dışa Aktarma Uç Noktası.
 * Yalnızca doğrulanmış oturum sahibinin kendi verilerini JSON olarak indirir.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message:
            "Kişisel veri dışa aktarımı için lütfen önce hesabınıza giriş yapın.",
        },
      },
      { status: 401 },
    );
  }

  const rate = await checkRateLimit(
    "auth",
    extractClientIdentifier(request.headers, sessionUser.id),
  );
  if (!rate.success) {
    return createRateLimitErrorResponse(rate);
  }

  const bundle = await exportUserKvkkDataBundle(sessionUser);
  if (!bundle) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "PROFILE_NOT_FOUND",
          message: "Hesap verilerine ulaşılamadı.",
        },
      },
      { status: 404 },
    );
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  const fileName = `komsu-kvkk-veri-aktarimi-${dateStamp}.json`;

  return new NextResponse(JSON.stringify(bundle, null, 2), {
    status: 200,
    headers: {
      ...rate.headers,
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store, private",
    },
  });
}
