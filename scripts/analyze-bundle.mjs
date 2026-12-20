/**
 * KOMŞU Bundle Analyzer çalıştırıcısı (Faz 11).
 * Cross-platform (Windows + Linux/macOS CI) uyumlu şekilde
 * `ANALYZE=true next build` komutunu doğrudan Node ile çalıştırır.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

const result = spawnSync(process.execPath, [nextBin, "build"], {
  stdio: "inherit",
  env: {
    ...process.env,
    ANALYZE: "true",
  },
});

if (result.error) {
  console.error("[analyze] çalıştırma hatası:", result.error);
  process.exit(1);
}

process.exit(result.status ?? 0);
