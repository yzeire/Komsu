import { publicEnv } from "@/lib/env";

export interface ParsedSentryDsn {
  protocol: "https" | "http";
  publicKey: string;
  host: string;
  projectId: string;
  envelopeUrl: string;
}

export type MonitoringSeverity = "fatal" | "error" | "warning" | "info";

export interface MonitoringContext {
  tags?: Record<string, string>;
  extra?: Record<string, unknown>;
  route?: string;
  runtime?: "nodejs" | "edge" | "browser";
}

export interface CaptureResult {
  sent: boolean;
  eventId: string;
  reason?: string;
}

const SENSITIVE_KEY_PATTERN =
  /(password|secret|token|cookie|authorization|apikey|api_key|service_role|handover|phone|email|address|exact_lat|exact_lng|latitude|longitude)/i;

const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const TURKISH_PHONE_PATTERN = /(?:\+?90|0)?\s*5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g;
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi;

export function scrubSensitiveString(input: string): string {
  return input
    .replace(EMAIL_PATTERN, "[REDACTED_EMAIL]")
    .replace(TURKISH_PHONE_PATTERN, "[REDACTED_PHONE]")
    .replace(BEARER_PATTERN, "Bearer [REDACTED_TOKEN]");
}

export function scrubSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 5) {
    return "[MAX_DEPTH]";
  }
  if (typeof value === "string") {
    return scrubSensitiveString(value);
  }
  if (
    value === null ||
    value === undefined ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => scrubSensitiveData(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = scrubSensitiveData(entry, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function parseSentryDsn(dsn: string | undefined | null): ParsedSentryDsn | null {
  if (!dsn || !dsn.trim()) {
    return null;
  }
  try {
    const url = new URL(dsn.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    const publicKey = url.username;
    const projectId = url.pathname.replace(/^\/+|\/+$/g, "");
    if (!publicKey || !projectId || !/^\d+$/.test(projectId)) {
      return null;
    }
    const protocol = url.protocol === "https:" ? "https" : "http";
    return {
      protocol,
      publicKey,
      host: url.host,
      projectId,
      envelopeUrl: `${protocol}://${url.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

function generateEventId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID().replace(/-/g, "");
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`.padEnd(32, "0").slice(0, 32);
}

export function resolveSentryDsn(): string | undefined {
  if (typeof window === "undefined") {
    return process.env.SENTRY_DSN || publicEnv.NEXT_PUBLIC_SENTRY_DSN;
  }
  return publicEnv.NEXT_PUBLIC_SENTRY_DSN;
}

export function buildSentryEnvelopePayload(params: {
  eventId: string;
  dsn: string;
  message: string;
  errorName?: string;
  stack?: string;
  level: MonitoringSeverity;
  context?: MonitoringContext;
}): string {
  const sentAt = new Date().toISOString();
  const release = `komsu@${publicEnv.NEXT_PUBLIC_APP_VERSION}`;
  const environment =
    (typeof window === "undefined" ? process.env.SENTRY_ENVIRONMENT : undefined) ||
    process.env.NODE_ENV ||
    "production";

  const envelopeHeader = {
    event_id: params.eventId,
    sent_at: sentAt,
    dsn: params.dsn,
    sdk: {
      name: "komsu.sentry.envelope",
      version: publicEnv.NEXT_PUBLIC_APP_VERSION,
    },
  };

  const itemHeader = { type: "event" };

  const scrubbedMessage = scrubSensitiveString(params.message).slice(0, 1000);
  const scrubbedExtra = params.context?.extra
    ? (scrubSensitiveData(params.context.extra) as Record<string, unknown>)
    : undefined;

  const eventPayload = {
    event_id: params.eventId,
    timestamp: Math.floor(Date.now() / 1000),
    platform: "javascript",
    level: params.level,
    release,
    environment,
    logger: "komsu",
    message: scrubbedMessage,
    exception: params.errorName
      ? {
          values: [
            {
              type: params.errorName,
              value: scrubbedMessage,
              stacktrace: params.stack
                ? {
                    frames: params.stack
                      .split("\n")
                      .slice(0, 15)
                      .map((line) => ({
                        function: scrubSensitiveString(line.trim()).slice(0, 200),
                      })),
                  }
                : undefined,
            },
          ],
        }
      : undefined,
    tags: {
      runtime: params.context?.runtime ?? (typeof window === "undefined" ? "nodejs" : "browser"),
      ...(params.context?.route ? { route: params.context.route } : {}),
      ...(params.context?.tags ?? {}),
    },
    extra: scrubbedExtra,
  };

  return [
    JSON.stringify(envelopeHeader),
    JSON.stringify(itemHeader),
    JSON.stringify(eventPayload),
  ].join("\n");
}

export async function captureException(
  error: unknown,
  context?: MonitoringContext,
): Promise<CaptureResult> {
  const eventId = generateEventId();
  const rawDsn = resolveSentryDsn();
  const parsed = parseSentryDsn(rawDsn);

  if (!parsed || !rawDsn) {
    return { sent: false, eventId, reason: "dsn_not_configured" };
  }

  const normalizedError =
    error instanceof Error
      ? error
      : new Error(typeof error === "string" ? error : "Bilinmeyen çalışma zamanı hatası");

  const body = buildSentryEnvelopePayload({
    eventId,
    dsn: rawDsn,
    message: normalizedError.message || "Unhandled exception",
    errorName: normalizedError.name || "Error",
    stack: normalizedError.stack,
    level: "error",
    context,
  });

  try {
    const response = await fetch(parsed.envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=komsu/${publicEnv.NEXT_PUBLIC_APP_VERSION}`,
      },
      body,
      keepalive: true,
    });

    return {
      sent: response.ok,
      eventId,
      reason: response.ok ? undefined : `http_${response.status}`,
    };
  } catch {
    return { sent: false, eventId, reason: "network_error" };
  }
}

export async function captureMessage(
  message: string,
  level: MonitoringSeverity = "info",
  context?: MonitoringContext,
): Promise<CaptureResult> {
  const eventId = generateEventId();
  const rawDsn = resolveSentryDsn();
  const parsed = parseSentryDsn(rawDsn);

  if (!parsed || !rawDsn) {
    return { sent: false, eventId, reason: "dsn_not_configured" };
  }

  const body = buildSentryEnvelopePayload({
    eventId,
    dsn: rawDsn,
    message,
    level,
    context,
  });

  try {
    const response = await fetch(parsed.envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=komsu/${publicEnv.NEXT_PUBLIC_APP_VERSION}`,
      },
      body,
      keepalive: true,
    });

    return {
      sent: response.ok,
      eventId,
      reason: response.ok ? undefined : `http_${response.status}`,
    };
  } catch {
    return { sent: false, eventId, reason: "network_error" };
  }
}
