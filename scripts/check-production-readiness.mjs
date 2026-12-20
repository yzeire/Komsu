import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();

function readJson(relPath) {
  return JSON.parse(readFileSync(resolve(root, relPath), "utf8"));
}

const checks = [];

function check(name, ok, detail) {
  checks.push({ name, ok, detail });
}

const pkg = readJson("package.json");
check(
  "Package version v1.0.0",
  pkg.version === "1.0.0",
  `package.json version=${pkg.version}`,
);

const vercelExists = existsSync(resolve(root, "vercel.json"));
check("vercel.json mevcut", vercelExists, vercelExists ? "bulundu" : "eksik");
if (vercelExists) {
  const vercel = readJson("vercel.json");
  check(
    "Vercel framework Next.js & fra1 bölgesi",
    vercel.framework === "nextjs" &&
      Array.isArray(vercel.regions) &&
      vercel.regions.includes("fra1"),
    `framework=${vercel.framework}, regions=${JSON.stringify(vercel.regions)}`,
  );
}

const requiredFiles = [
  "src/instrumentation.ts",
  "src/app/global-error.tsx",
  "src/app/api/health/route.ts",
  "src/app/api/feedback/route.ts",
  "src/lib/monitoring/sentry.ts",
  "src/components/monitoring/telemetry-provider.tsx",
  "src/components/feedback/feedback-button.tsx",
  "CONTRIBUTING.md",
  "CHANGELOG.md",
  "docs/DEPLOYMENT_AND_OPS.md",
  "docs/PILOT_TESTING_AND_V1_1_BACKLOG.md",
];

for (const file of requiredFiles) {
  const present = existsSync(resolve(root, file));
  check(`Dosya kontrolü: ${file}`, present, present ? "mevcut" : "eksik");
}

const envExample = readFileSync(resolve(root, ".env.example"), "utf8");
for (const key of [
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "DATABASE_URL",
  "DIRECT_URL",
  "GEMINI_API_KEY",
  "UPSTASH_REDIS_REST_URL",
  "SENTRY_DSN",
  "NEXT_PUBLIC_SENTRY_DSN",
]) {
  const hasKey = envExample.includes(`${key}=`);
  check(`.env.example anahtarı: ${key}`, hasKey, hasKey ? "tanımlı" : "eksik");
}

const failed = checks.filter((item) => !item.ok);
for (const item of checks) {
  const icon = item.ok ? "[OK]" : "[FAIL]";
  console.log(`${icon} ${item.name} — ${item.detail}`);
}

if (failed.length > 0) {
  console.error(`\nÜretim hazırlık kontrolünde ${failed.length} eksik bulundu.`);
  process.exit(1);
}

console.log(`\nTüm üretim hazırlık kontrolleri geçti (${checks.length}/${checks.length}).`);
