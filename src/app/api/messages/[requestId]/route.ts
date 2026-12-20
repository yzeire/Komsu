import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import {
  listThreadMessagesPage,
  sendThreadMessage,
} from "@/lib/messaging/messaging-service";
import {
  checkRateLimit,
  createRateLimitErrorResponse,
  extractClientIdentifier,
} from "@/lib/ratelimit";
import {
  listMessagesQuerySchema,
  sendMessageInputSchema,
  uuidSchema,
  validateWithZod,
} from "@/lib/validations";

interface RouteContext {
  params: Promise<{ requestId: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Oturum açmanız gerekiyor." } },
      { status: 401 },
    );
  }

  const { requestId } = await context.params;
  const idCheck = validateWithZod(uuidSchema, requestId);
  if (!idCheck.ok) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_REQUEST_ID", message: idCheck.message } },
      { status: 400 },
    );
  }

  const url = new URL(request.url);
  const queryCheck = validateWithZod(listMessagesQuerySchema, {
    cursorCreatedAt: url.searchParams.get("cursorCreatedAt") ?? undefined,
    cursorId: url.searchParams.get("cursorId") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });

  if (!queryCheck.ok) {
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_ERROR", message: queryCheck.message } },
      { status: 400 },
    );
  }

  const page = await listThreadMessagesPage(sessionUser.id, idCheck.data, {
    cursorCreatedAt: queryCheck.data.cursorCreatedAt,
    cursorId: queryCheck.data.cursorId,
    limit: queryCheck.data.limit,
  });

  if (!page.ok) {
    return NextResponse.json(
      { ok: false, error: { code: "FORBIDDEN", message: page.message } },
      { status: 403 },
    );
  }

  return NextResponse.json({
    ok: true,
    messages: page.messages,
    hasMore: page.hasMore,
    nextCursor: page.nextCursor,
  });
}

export async function POST(request: Request, context: RouteContext) {
  const sessionUser = await getCurrentSessionUser();
  if (!sessionUser) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Oturum açmanız gerekiyor." } },
      { status: 401 },
    );
  }

  const rl = await checkRateLimit(
    "messaging",
    extractClientIdentifier(request.headers, sessionUser.id),
  );
  if (!rl.success) {
    return createRateLimitErrorResponse(rl);
  }

  const { requestId } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    content?: unknown;
  } | null;

  const parsed = validateWithZod(sendMessageInputSchema, {
    borrowRequestId: requestId,
    content: body?.content,
  });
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
      { status: 400 },
    );
  }

  const outcome = await sendThreadMessage({
    sessionUser,
    borrowRequestId: parsed.data.borrowRequestId,
    content: parsed.data.content,
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { ok: false, error: { code: "SEND_FAILED", message: outcome.message } },
      { status: 403 },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      chatMessage: outcome.chatMessage,
    },
    { status: 201, headers: rl.headers },
  );
}
