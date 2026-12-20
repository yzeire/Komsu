import { NextRequest, NextResponse } from "next/server";
import { analyzeItemPhotoWithGemini } from "@/lib/ai/gemini-item-service";
import { moderateItemContentWithGemini } from "@/lib/ai/gemini-moderation-service";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";
import { verifyUploadedImageBuffer } from "@/lib/security/image-validator";

export async function POST(request: NextRequest) {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message:
            "Yapay zekâ görsel analizi için komşu hesabınıza giriş yapmalısınız.",
        },
      },
      { status: 401 },
    );
  }

  // Kullanıcı bazlı AI hız sınırlaması (10 analiz / 60 saniye)
  const rateLimit = await checkRateLimit(
    "ai",
    extractClientIdentifier(request.headers, sessionUser.id),
  );
  if (!rateLimit.success) {
    return createRateLimitErrorResponse(rateLimit);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "INVALID_FORM_DATA",
          message: "Geçersiz analiz isteği gönderildi.",
        },
      },
      { status: 400, headers: rateLimit.headers },
    );
  }

  const rawFile = formData.get("file");
  if (!(rawFile instanceof File)) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "MISSING_IMAGE",
          message: "Analiz edilecek eşya fotoğrafı bulunamadı.",
        },
      },
      { status: 400, headers: rateLimit.headers },
    );
  }

  const rawHint = formData.get("hint");
  const hintText =
    typeof rawHint === "string" ? rawHint.trim().slice(0, 140) : undefined;

  const bytes = new Uint8Array(await rawFile.arrayBuffer());
  const verified = verifyUploadedImageBuffer({
    fileName: rawFile.name,
    declaredMimeType: rawFile.type,
    bytes,
  });

  if (!verified.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: verified.code,
          message: verified.message,
        },
      },
      { status: 415, headers: rateLimit.headers },
    );
  }

  // Faz 10: Görsel ve ipucu metni için otomatik yasaklı/uygunsuz ürün denetimi
  const moderation = await moderateItemContentWithGemini({
    fileName: rawFile.name,
    description: hintText,
    imageBytes: bytes,
    imageMimeType: verified.detectedMimeType,
  });

  if (!moderation.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "CONTENT_MODERATION_REJECTED",
          message: moderation.reasonTr,
          categories: moderation.categories,
        },
      },
      { status: 422, headers: rateLimit.headers },
    );
  }

  const analysis = await analyzeItemPhotoWithGemini({
    bytes,
    mimeType: verified.detectedMimeType,
    fileName: rawFile.name,
    hintText,
  });

  return NextResponse.json(
    {
      ok: true,
      suggestion: analysis.suggestion,
      moderation: {
        decision: moderation.decision,
        provider: moderation.provider,
      },
      meta: {
        provider: analysis.provider,
        model: analysis.model,
        remainingRequests: rateLimit.remaining,
      },
    },
    { status: 200, headers: rateLimit.headers },
  );
}
