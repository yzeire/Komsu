import { NextResponse } from "next/server";
import { publicEnv } from "@/lib/env";
import { getServerEnv, validateProductionEnv } from "@/lib/env.server";

export const dynamic = "force-dynamic";

const PROCESS_STARTED_AT = Date.now();

export async function GET() {
  const serverEnv = getServerEnv();
  const readiness = validateProductionEnv();

  const payload = {
    status: "ok",
    service: "komsu",
    version: publicEnv.NEXT_PUBLIC_APP_VERSION,
    environment: serverEnv.NODE_ENV,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor((Date.now() - PROCESS_STARTED_AT) / 1000),
    checks: {
      databaseConfigured: Boolean(serverEnv.DATABASE_URL && serverEnv.DIRECT_URL),
      supabaseConfigured: Boolean(
        publicEnv.NEXT_PUBLIC_SUPABASE_URL &&
          publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
          serverEnv.SUPABASE_SERVICE_ROLE_KEY,
      ),
      aiConfigured: Boolean(serverEnv.GEMINI_API_KEY),
      rateLimitConfigured: Boolean(
        serverEnv.UPSTASH_REDIS_REST_URL && serverEnv.UPSTASH_REDIS_REST_TOKEN,
      ),
      monitoringConfigured: Boolean(
        serverEnv.SENTRY_DSN || publicEnv.NEXT_PUBLIC_SENTRY_DSN,
      ),
      productionEnvReady: readiness.ready,
    },
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}
