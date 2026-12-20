import { NextRequest, NextResponse } from "next/server";
import { moderateItemContentWithGemini } from "@/lib/ai/gemini-moderation-service";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";
import {
  aiContentModerationRequestSchema,
  validateWithZod,
} from "@/lib/validations";

/**
 * POST /api/ai/moderate-item
 * İlan başlık/açıklama/etiketleri için Google Gemini API (veya yerel güvenlik kuralı)
 * destekli uygunsuz/yasaklı ürün kontrolü çalıştırır.
 */
export async function POST(request: NextRequest) {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message:
            "İçerik güvenlik kontrolü için komşu hesabınıza giriş yapmalısınız.",
        },
      },
      { status: 401 },
    );
  }

  const rateLimit = await checkRateLimit(
    "ai",
    extractClientIdentifier(request.headers, sessionUser.id),
  );
  if (!rateLimit.success) {
    return createRateLimitErrorResponse(rateLimit);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_JSON",
          message: "Geçerli bir JSON gövdesi gönderilmelidir.",
        },
      },
      { status: 400, headers: rateLimit.headers },
    );
  }

  const parsed = validateWithZod(aiContentModerationRequestSchema, body);
  if (!parsed.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: parsed.message,
          fieldErrors: parsed.fieldErrors,
        },
      },
      { status: 400, headers: rateLimit.headers },
    );
  }

  const outcome = await moderateItemContentWithGemini({
    title: parsed.data.title,
    description: parsed.data.description,
    tags: parsed.data.tags,
  });

  return NextResponse.json(
    {
      ok: true,
      moderation: outcome,
    },
    { status: outcome.allowed ? 200 : 422, headers: rateLimit.headers },
  );
}
