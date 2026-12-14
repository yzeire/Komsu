import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";

export type RateLimitTier =
  | "auth"
  | "ai"
  | "messaging"
  | "mutation"
  | "discovery";

interface TierConfig {
  requests: number;
  windowSeconds: number;
  windowLabel: `${number} s`;
  labelTr: string;
}

export const RATE_LIMIT_TIERS: Record<RateLimitTier, TierConfig> = {
  auth: {
    requests: 5,
    windowSeconds: 60,
    windowLabel: "60 s",
    labelTr: "giriş ve kimlik doğrulama",
  },
  ai: {
    requests: 10,
    windowSeconds: 60,
    windowLabel: "60 s",
    labelTr: "yapay zekâ analizi",
  },
  messaging: {
    requests: 30,
    windowSeconds: 60,
    windowLabel: "60 s",
    labelTr: "mesaj gönderimi",
  },
  mutation: {
    requests: 20,
    windowSeconds: 60,
    windowLabel: "60 s",
    labelTr: "ilan ve talep işlemi",
  },
  discovery: {
    requests: 60,
    windowSeconds: 60,
    windowLabel: "60 s",
    labelTr: "mahalle arama ve keşif",
  },
};

export interface RateLimitCheckResult {
  success: boolean;
  tier: RateLimitTier;
  limit: number;
  remaining: number;
  reset: number;
  retryAfterSeconds: number;
  message: string;
  headers: Record<string, string>;
}

const memoryBuckets = new Map<string, number[]>();
const upstashLimiters = new Map<RateLimitTier, Ratelimit>();
let cachedRedis: Redis | null | undefined;

function getUpstashRedis(): Redis | null {
  if (cachedRedis !== undefined) {
    return cachedRedis;
  }

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (
    url &&
    token &&
    !url.includes("your-upstash-instance") &&
    !token.includes("your-upstash-rest-token")
  ) {
    cachedRedis = new Redis({ url, token });
  } else {
    cachedRedis = null;
  }

  return cachedRedis;
}

function getUpstashLimiter(tier: RateLimitTier): Ratelimit | null {
  const redis = getUpstashRedis();
  if (!redis) {
    return null;
  }

  const existing = upstashLimiters.get(tier);
  if (existing) {
    return existing;
  }

  const cfg = RATE_LIMIT_TIERS[tier];
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(cfg.requests, cfg.windowLabel),
    prefix: `komsu:ratelimit:${tier}`,
    analytics: true,
  });

  upstashLimiters.set(tier, limiter);
  return limiter;
}

function checkInMemorySlidingWindow(
  tier: RateLimitTier,
  identifier: string,
  now = Date.now(),
): { success: boolean; limit: number; remaining: number; reset: number } {
  const cfg = RATE_LIMIT_TIERS[tier];
  const windowMs = cfg.windowSeconds * 1000;
  const key = `${tier}:${identifier}`;
  const cutoff = now - windowMs;

  const timestamps = (memoryBuckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (timestamps.length >= cfg.requests) {
    const oldest = timestamps[0] ?? now;
    const reset = oldest + windowMs;
    memoryBuckets.set(key, timestamps);
    return {
      success: false,
      limit: cfg.requests,
      remaining: 0,
      reset,
    };
  }

  timestamps.push(now);
  memoryBuckets.set(key, timestamps);

  return {
    success: true,
    limit: cfg.requests,
    remaining: Math.max(0, cfg.requests - timestamps.length),
    reset: now + windowMs,
  };
}

export function resetInMemoryRateLimitsForTest(): void {
  memoryBuckets.clear();
}

export function extractClientIdentifier(
  headersLike: Pick<Headers, "get">,
  fallbackUserId?: string,
): string {
  if (fallbackUserId && fallbackUserId.trim().length > 0) {
    return `user:${fallbackUserId.trim()}`;
  }

  const forwardedFor = headersLike.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) {
      return `ip:${firstIp}`;
    }
  }

  const realIp = headersLike.get("x-real-ip")?.trim();
  if (realIp) {
    return `ip:${realIp}`;
  }

  return "ip:anonymous";
}

export function formatRateLimitMessageTr(
  tier: RateLimitTier,
  retryAfterSeconds: number,
): string {
  const cfg = RATE_LIMIT_TIERS[tier];
  const safeSeconds = Math.max(1, retryAfterSeconds);
  return `Çok fazla ${cfg.labelTr} isteği gönderdiniz. Lütfen ${safeSeconds} saniye bekleyip tekrar deneyin.`;
}

export async function checkRateLimit(
  tier: RateLimitTier,
  identifier: string,
): Promise<RateLimitCheckResult> {
  const cleanId = identifier.trim() || "anonymous";
  const now = Date.now();
  const upstash = getUpstashLimiter(tier);

  let raw: {
    success: boolean;
    limit: number;
    remaining: number;
    reset: number;
  };

  if (upstash) {
    const res = await upstash.limit(cleanId);
    raw = {
      success: res.success,
      limit: res.limit,
      remaining: res.remaining,
      reset: res.reset,
    };
  } else {
    raw = checkInMemorySlidingWindow(tier, cleanId, now);
  }

  const retryAfterSeconds = Math.max(1, Math.ceil((raw.reset - now) / 1000));
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(raw.limit),
    "X-RateLimit-Remaining": String(raw.remaining),
    "X-RateLimit-Reset": String(raw.reset),
  };

  if (!raw.success) {
    headers["Retry-After"] = String(retryAfterSeconds);
  }

  return {
    success: raw.success,
    tier,
    limit: raw.limit,
    remaining: raw.remaining,
    reset: raw.reset,
    retryAfterSeconds: raw.success ? 0 : retryAfterSeconds,
    message: raw.success
      ? ""
      : formatRateLimitMessageTr(tier, retryAfterSeconds),
    headers,
  };
}

export function createRateLimitErrorResponse(
  result: RateLimitCheckResult,
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "RATE_LIMIT_EXCEEDED",
        message: result.message,
        retryAfterSeconds: result.retryAfterSeconds,
      },
    },
    {
      status: 429,
      headers: result.headers,
    },
  );
}
