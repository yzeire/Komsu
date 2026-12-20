import "server-only";
import { z } from "zod";

const optionalNonEmpty = z
  .string()
  .trim()
  .optional()
  .transform((val) => (val && val.length > 0 ? val : undefined));

const optionalUrl = optionalNonEmpty.pipe(z.string().url().optional());

const serverEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: optionalNonEmpty,
  DIRECT_URL: optionalNonEmpty,
  SUPABASE_SERVICE_ROLE_KEY: optionalNonEmpty,
  GEMINI_API_KEY: optionalNonEmpty,
  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalNonEmpty,
  RESEND_API_KEY: optionalNonEmpty,
  NOTIFICATION_EMAIL_FROM: optionalNonEmpty,
  RETURN_REMINDER_CRON_SECRET: optionalNonEmpty,
  MODERATOR_EMAILS: optionalNonEmpty,
  SENTRY_DSN: optionalUrl,
  SENTRY_ENVIRONMENT: optionalNonEmpty,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function getServerEnv(): ServerEnv {
  return serverEnvSchema.parse({
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    DIRECT_URL: process.env.DIRECT_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    NOTIFICATION_EMAIL_FROM: process.env.NOTIFICATION_EMAIL_FROM,
    RETURN_REMINDER_CRON_SECRET: process.env.RETURN_REMINDER_CRON_SECRET,
    MODERATOR_EMAILS: process.env.MODERATOR_EMAILS,
    SENTRY_DSN: process.env.SENTRY_DSN,
    SENTRY_ENVIRONMENT: process.env.SENTRY_ENVIRONMENT,
  });
}

export interface ProductionEnvValidationResult {
  ready: boolean;
  missingRequired: string[];
  missingRecommended: string[];
  securityWarnings: string[];
}

const REQUIRED_PRODUCTION_KEYS = [
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "DATABASE_URL",
  "DIRECT_URL",
  "GEMINI_API_KEY",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "RETURN_REMINDER_CRON_SECRET",
] as const;

const RECOMMENDED_PRODUCTION_KEYS = [
  "SENTRY_DSN",
  "NEXT_PUBLIC_SENTRY_DSN",
  "RESEND_API_KEY",
  "NOTIFICATION_EMAIL_FROM",
  "MODERATOR_EMAILS",
] as const;

const FORBIDDEN_PUBLIC_SECRET_FRAGMENTS = [
  "SERVICE_ROLE",
  "GEMINI_API_KEY",
  "DATABASE_URL",
  "DIRECT_URL",
  "CRON_SECRET",
  "REDIS_REST_TOKEN",
  "RESEND_API_KEY",
] as const;

export function validateProductionEnv(
  envSource: Record<string, string | undefined> = process.env,
): ProductionEnvValidationResult {
  const missingRequired: string[] = [];
  const missingRecommended: string[] = [];
  const securityWarnings: string[] = [];

  for (const key of REQUIRED_PRODUCTION_KEYS) {
    if (!envSource[key]?.trim()) {
      missingRequired.push(key);
    }
  }

  for (const key of RECOMMENDED_PRODUCTION_KEYS) {
    if (!envSource[key]?.trim()) {
      missingRecommended.push(key);
    }
  }

  const appUrl = envSource.NEXT_PUBLIC_APP_URL?.trim();
  if (appUrl && !appUrl.startsWith("https://")) {
    securityWarnings.push("NEXT_PUBLIC_APP_URL production ortamında HTTPS kullanmalıdır.");
  }

  for (const key of Object.keys(envSource)) {
    if (
      key.startsWith("NEXT_PUBLIC_") &&
      FORBIDDEN_PUBLIC_SECRET_FRAGMENTS.some((fragment) =>
        key.toUpperCase().includes(fragment),
      )
    ) {
      securityWarnings.push(
        `Gizli sunucu anahtarı NEXT_PUBLIC_ öneki ile tanımlanmış: ${key}`,
      );
    }
  }

  return {
    ready: missingRequired.length === 0 && securityWarnings.length === 0,
    missingRequired,
    missingRecommended,
    securityWarnings,
  };
}
