import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as healthGet } from "@/app/api/health/route";
import { POST as feedbackPost } from "@/app/api/feedback/route";
import {
  sanitizeAnalyticsUrl,
  scrubAnalyticsEvent,
} from "@/components/monitoring/telemetry-provider";
import { validateProductionEnv } from "@/lib/env.server";
import {
  clearPilotFeedbackForTests,
  listPilotFeedbackForTests,
  submitPilotFeedback,
} from "@/lib/feedback/feedback-service";
import {
  buildSentryEnvelopePayload,
  captureException,
  parseSentryDsn,
  scrubSensitiveData,
} from "@/lib/monitoring/sentry";
import { resetInMemoryRateLimitsForTest } from "@/lib/ratelimit";
import {
  buildContentSecurityPolicy,
  getSecurityHeaders,
} from "@/lib/security/headers";

describe("Faz 12 — Production Env, Health Check, Monitoring & Pilot Feedback", () => {
  afterEach(() => {
    clearPilotFeedbackForTests();
    resetInMemoryRateLimitsForTest();
    vi.restoreAllMocks();
  });

  describe("1. Production ortam değişkeni ve gizli anahtar izolasyonu", () => {
    it("eksik zorunlu değişkenleri ve güvensiz HTTP/NEXT_PUBLIC sızıntılarını yakalar", () => {
      const result = validateProductionEnv({
        NEXT_PUBLIC_APP_URL: "http://komsu.app",
        NEXT_PUBLIC_GEMINI_API_KEY: "leaked-secret",
      });

      expect(result.ready).toBe(false);
      expect(result.missingRequired).toContain("DATABASE_URL");
      expect(result.missingRequired).toContain("SUPABASE_SERVICE_ROLE_KEY");
      expect(result.securityWarnings.length).toBeGreaterThanOrEqual(2);
      expect(
        result.securityWarnings.some((w) => w.includes("HTTPS")),
      ).toBe(true);
      expect(
        result.securityWarnings.some((w) =>
          w.includes("NEXT_PUBLIC_GEMINI_API_KEY"),
        ),
      ).toBe(true);
    });

    it("tüm zorunlu değişkenler HTTPS ile sağlandığında hazır döner", () => {
      const result = validateProductionEnv({
        NEXT_PUBLIC_APP_URL: "https://komsu.app",
        NEXT_PUBLIC_SUPABASE_URL: "https://prod.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
        SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
        DATABASE_URL: "postgresql://pooler",
        DIRECT_URL: "postgresql://direct",
        GEMINI_API_KEY: "gemini-key",
        UPSTASH_REDIS_REST_URL: "https://redis.upstash.io",
        UPSTASH_REDIS_REST_TOKEN: "redis-token",
        RETURN_REMINDER_CRON_SECRET: "cron-secret",
        SENTRY_DSN: "https://abc123@o1.ingest.de.sentry.io/42",
        NEXT_PUBLIC_SENTRY_DSN: "https://abc123@o1.ingest.de.sentry.io/42",
        RESEND_API_KEY: "re_123",
        NOTIFICATION_EMAIL_FROM: "KOMSU <bildirim@komsu.app>",
        MODERATOR_EMAILS: "mod@komsu.app",
      });

      expect(result.ready).toBe(true);
      expect(result.missingRequired).toEqual([]);
      expect(result.missingRecommended).toEqual([]);
      expect(result.securityWarnings).toEqual([]);
    });
  });

  describe("2. /api/health sağlık kontrolü uç noktası", () => {
    it("v1.0.0 sürümünü no-store başlığı ile döner ve gizli anahtar sızdırmaz", async () => {
      const response = await healthGet();
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");

      const json = (await response.json()) as {
        status: string;
        service: string;
        version: string;
        checks: Record<string, boolean>;
      };

      expect(json.status).toBe("ok");
      expect(json.service).toBe("komsu");
      expect(json.version).toBe("1.0.0");
      expect(typeof json.checks.databaseConfigured).toBe("boolean");
      expect(typeof json.checks.monitoringConfigured).toBe("boolean");

      const serialized = JSON.stringify(json);
      expect(serialized).not.toContain("postgresql://");
      expect(serialized).not.toContain("service-role");
    });
  });

  describe("3. Sentry Envelope hata izleme ve PII maskeleme", () => {
    it("geçerli Sentry DSN'ini ayrıştırır ve geçersizleri reddeder", () => {
      const parsed = parseSentryDsn(
        "https://publicKey123@o456.ingest.de.sentry.io/789012",
      );
      expect(parsed).toEqual({
        protocol: "https",
        publicKey: "publicKey123",
        host: "o456.ingest.de.sentry.io",
        projectId: "789012",
        envelopeUrl: "https://o456.ingest.de.sentry.io/api/789012/envelope/",
      });

      expect(parseSentryDsn("")).toBeNull();
      expect(parseSentryDsn("not-a-url")).toBeNull();
      expect(parseSentryDsn("https://missing-project.sentry.io/abc")).toBeNull();
    });

    it("e-posta, telefon, Bearer token ve hassas nesne anahtarlarını maskeler", () => {
      const scrubbed = scrubSensitiveData({
        note: "Kullanıcı test@komsu.app ve 0532 123 45 67 ile Bearer eyJhbGciOiJIUzI1NiJ9 gönderdi",
        password: "super-secret-password",
        exact_lat: 41.0082,
        handoverCode: "123456",
        safeField: "ok",
      }) as Record<string, unknown>;

      expect(scrubbed.note).toContain("[REDACTED_EMAIL]");
      expect(scrubbed.note).toContain("[REDACTED_PHONE]");
      expect(scrubbed.note).toContain("Bearer [REDACTED_TOKEN]");
      expect(scrubbed.password).toBe("[REDACTED]");
      expect(scrubbed.exact_lat).toBe("[REDACTED]");
      expect(scrubbed.handoverCode).toBe("[REDACTED]");
      expect(scrubbed.safeField).toBe("ok");
    });

    it("3 satırlı geçerli Sentry Envelope yükü üretir ve DSN yoksa güvenli şekilde atlar", async () => {
      const envelope = buildSentryEnvelopePayload({
        eventId: "a".repeat(32),
        dsn: "https://pub@o1.ingest.sentry.io/99",
        message: "Hata: test@komsu.app",
        errorName: "TypeError",
        level: "error",
        context: { route: "/kesfet", runtime: "nodejs" },
      });

      const lines = envelope.split("\n");
      expect(lines).toHaveLength(3);
      const eventObj = JSON.parse(lines[2] ?? "{}") as {
        release: string;
        message: string;
        tags: Record<string, string>;
      };
      expect(eventObj.release).toBe("komsu@1.0.0");
      expect(eventObj.message).toContain("[REDACTED_EMAIL]");
      expect(eventObj.tags.route).toBe("/kesfet");

      const result = await captureException(new Error("local test"));
      expect(result.sent).toBe(false);
      expect(result.reason).toBe("dsn_not_configured");
    });
  });

  describe("4. Gizlilik dostu Vercel Analytics & CSP başlıkları", () => {
    it("hassas URL parametrelerini maskeler ve moderasyon/KVKK sayfalarını hariç tutar", () => {
      const sanitized = sanitizeAnalyticsUrl(
        "https://komsu.app/kesfet?q=matkap&token=secret123&lat=41.0",
      );
      expect(sanitized).toContain("q=matkap");
      expect(sanitized).toContain("token=redacted");
      expect(sanitized).toContain("lat=redacted");

      expect(
        scrubAnalyticsEvent({
          type: "pageview",
          url: "https://komsu.app/moderasyon",
        }),
      ).toBeNull();
      expect(
        scrubAnalyticsEvent({
          type: "pageview",
          url: "https://komsu.app/profil/kvkk",
        }),
      ).toBeNull();
      expect(
        scrubAnalyticsEvent({
          type: "pageview",
          url: "https://komsu.app/kesfet?code=999",
        })?.url,
      ).toContain("code=redacted");
    });

    it("production CSP ve HSTS başlıklarında izleme alan adlarını güvenli şekilde tanımlar", () => {
      const csp = buildContentSecurityPolicy(false);
      expect(csp).toContain("https://*.ingest.sentry.io");
      expect(csp).toContain("https://vitals.vercel-insights.com");
      expect(csp).toContain("https://va.vercel-scripts.com");
      expect(csp).toContain("upgrade-insecure-requests");
      expect(csp).toContain("frame-ancestors 'none'");

      const headers = getSecurityHeaders(false);
      const hsts = headers.find((h) => h.key === "Strict-Transport-Security");
      expect(hsts?.value).toContain("preload");
    });
  });

  describe("5. Pilot kullanıcı geri bildirim servisi ve /api/feedback", () => {
    it("kısa metni reddeder, geçerli geri bildirimde PII'yi maskeleyerek kaydeder", async () => {
      const invalid = await submitPilotFeedback({
        category: "BUG",
        rating: 4,
        message: "kısa",
      });
      expect(invalid.ok).toBe(false);

      const valid = await submitPilotFeedback({
        category: "PILOT_EXPERIENCE",
        rating: 5,
        message:
          "Onboarding çok hızlıydı, bana ali@komsu.app adresinden ulaşabilirsiniz.",
        pagePath: "/ilan/ekle?draft=1",
      });
      expect(valid.ok).toBe(true);
      if (valid.ok) {
        expect(valid.record.message).toContain("[REDACTED_EMAIL]");
        expect(valid.record.pagePath).toBe("/ilan/ekle");
      }
      expect(listPilotFeedbackForTests()).toHaveLength(1);
    });

    it("POST /api/feedback 201 döner ve geçersiz gövdede 400 döner", async () => {
      const okReq = new NextRequest("http://localhost:3000/api/feedback", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.24",
        },
        body: JSON.stringify({
          category: "UX_IMPROVEMENT",
          rating: 5,
          message: "Harita görünümü mobilde çok akıcı çalışıyor, tebrikler!",
          pagePath: "/kesfet",
        }),
      });

      const okRes = await feedbackPost(okReq);
      expect(okRes.status).toBe(201);
      const okJson = (await okRes.json()) as { ok: boolean; feedbackId: string };
      expect(okJson.ok).toBe(true);
      expect(okJson.feedbackId).toBeTruthy();

      const badReq = new NextRequest("http://localhost:3000/api/feedback", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-forwarded-for": "198.51.100.24",
        },
        body: JSON.stringify({
          category: "BUG",
          rating: 9,
          message: "ok",
        }),
      });
      const badRes = await feedbackPost(badReq);
      expect(badRes.status).toBe(400);
    });
  });

  describe("6. v1.0.0 sürüm ve operasyon dosyaları doğrulaması", () => {
    it("package.json v1.0.0, vercel.json ve zorunlu dokümantasyon dosyaları mevcuttur", () => {
      const root = process.cwd();
      const pkg = JSON.parse(
        readFileSync(resolve(root, "package.json"), "utf8"),
      ) as { version: string };
      expect(pkg.version).toBe("1.0.0");

      const vercel = JSON.parse(
        readFileSync(resolve(root, "vercel.json"), "utf8"),
      ) as { framework: string; regions: string[]; crons: Array<{ path: string }> };
      expect(vercel.framework).toBe("nextjs");
      expect(vercel.regions).toContain("fra1");
      expect(
        vercel.crons.some(
          (c) => c.path === "/api/notifications/return-reminders",
        ),
      ).toBe(true);

      for (const file of [
        "CONTRIBUTING.md",
        "CHANGELOG.md",
        "docs/DEPLOYMENT_AND_OPS.md",
        "docs/PILOT_TESTING_AND_V1_1_BACKLOG.md",
        "src/instrumentation.ts",
        "src/app/global-error.tsx",
      ]) {
        expect(existsSync(resolve(root, file))).toBe(true);
      }
    });
  });
});
