"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

const SENSITIVE_QUERY_KEYS = [
  "token",
  "code",
  "email",
  "phone",
  "password",
  "secret",
  "handover",
  "lat",
  "lng",
];

export function sanitizeAnalyticsUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const key of SENSITIVE_QUERY_KEYS) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, "redacted");
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function scrubAnalyticsEvent(
  event: BeforeSendEvent,
): BeforeSendEvent | null {
  if (event.url.includes("/moderasyon") || event.url.includes("/profil/kvkk")) {
    return null;
  }
  return {
    ...event,
    url: sanitizeAnalyticsUrl(event.url),
  };
}

export function TelemetryProvider({ enabled = true }: { enabled?: boolean }) {
  if (!enabled) {
    return null;
  }

  return (
    <>
      <Analytics beforeSend={scrubAnalyticsEvent} />
      <SpeedInsights />
    </>
  );
}
