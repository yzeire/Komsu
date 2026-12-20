import { NextRequest, NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { validateAndStoreItemImage } from "@/lib/media/item-image-storage";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";

export async function POST(request: NextRequest) {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "UNAUTHORIZED",
          message:
            "Eşya fotoğrafı yüklemek için önce komşu hesabınıza giriş yapmalısınız.",
        },
      },
      { status: 401 },
    );
  }

  const rateLimit = await checkRateLimit(
    "mutation",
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
          message: "Geçersiz dosya yükleme isteği gönderildi.",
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
          code: "MISSING_FILE",
          message: "Lütfen yüklenecek bir eşya fotoğrafı seçin.",
        },
      },
      { status: 400, headers: rateLimit.headers },
    );
  }

  const rawAltText = formData.get("altText");
  const fallbackAlt =
    typeof rawAltText === "string" && rawAltText.trim().length >= 3
      ? rawAltText.trim()
      : "Komşu paylaşım eşyası fotoğrafı";

  const arrayBuffer = await rawFile.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  const outcome = await validateAndStoreItemImage({
    ownerId: sessionUser.id,
    fileName: rawFile.name,
    declaredMimeType: rawFile.type,
    altText: fallbackAlt,
    bytes,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: outcome.code,
          message: outcome.message,
        },
      },
      { status: outcome.status, headers: rateLimit.headers },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      image: outcome.image,
    },
    { status: 201, headers: rateLimit.headers },
  );
}
