import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { submitPilotFeedback } from "@/lib/feedback/feedback-service";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";

export async function POST(request: NextRequest) {
  let sessionUser = null;
  try {
    sessionUser = await getCurrentSessionUser();
  } catch {
    sessionUser = null;
  }
  const identifier = extractClientIdentifier(request.headers, sessionUser?.id);
  const rateLimit = await checkRateLimit("mutation", identifier);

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
        error: "Geçersiz JSON gövdesi.",
      },
      { status: 400, headers: rateLimit.headers },
    );
  }

  const result = await submitPilotFeedback(body, {
    isAuthenticated: Boolean(sessionUser),
  });

  if (!result.ok) {
    return NextResponse.json(
      {
        ok: false,
        error: result.error,
      },
      { status: 400, headers: rateLimit.headers },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      feedbackId: result.record.id,
      message: "Geri bildiriminiz için teşekkürler! KOMŞU v1.1 geliştirme listesine iletildi.",
    },
    { status: 201, headers: rateLimit.headers },
  );
}
