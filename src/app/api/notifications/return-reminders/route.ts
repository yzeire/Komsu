import { NextResponse } from "next/server";
import { dispatchDueReturnReminders } from "@/lib/notifications/notification-service";

export async function POST(request: Request) {
  const configuredSecret = process.env.RETURN_REMINDER_CRON_SECRET?.trim();
  const providedSecret = request.headers.get("x-cron-secret")?.trim();

  if (
    process.env.NODE_ENV === "production" &&
    (!configuredSecret || providedSecret !== configuredSecret)
  ) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Yetkisiz hatırlatma çağrısı." } },
      { status: 401 },
    );
  }

  if (
    configuredSecret &&
    !configuredSecret.includes("your-cron-secret") &&
    providedSecret !== configuredSecret
  ) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Geçersiz zamanlayıcı anahtarı." } },
      { status: 401 },
    );
  }

  const result = await dispatchDueReturnReminders();
  return NextResponse.json({
    ok: true,
    remindersSent: result.remindersSent,
    requestIds: result.requestIds,
  });
}
