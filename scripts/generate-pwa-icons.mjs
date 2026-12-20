/**
 * KOMŞU PWA ikon üreticisi (Faz 11).
 * `public/icon.svg` kaynağından Playwright Chromium ile PNG ikonları üretir:
 *   node scripts/generate-pwa-icons.mjs
 */
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const svg = await readFile(path.join(root, "public", "icon.svg"), "utf8");
const outDir = path.join(root, "public", "icons");
await mkdir(outDir, { recursive: true });

/** maskable: içerik %80 güvenli bölgede, kenarlar tam dolgu arka plan. */
const targets = [
  { file: "icon-192.png", size: 192, maskable: false },
  { file: "icon-512.png", size: 512, maskable: false },
  { file: "apple-touch-icon.png", size: 180, maskable: true },
  { file: "icon-maskable-512.png", size: 512, maskable: true },
];

const browser = await chromium.launch();
try {
  for (const target of targets) {
    const page = await browser.newPage({
      viewport: { width: target.size, height: target.size },
    });
    const inner = target.maskable ? Math.round(target.size * 0.8) : target.size;
    const svgMarkup = target.maskable
      ? svg.replace('rx="112"', 'rx="0"')
      : svg;
    await page.setContent(
      `<!doctype html><html><body style="margin:0;display:grid;place-items:center;width:${target.size}px;height:${target.size}px;background:${target.maskable ? "#2d6a4f" : "transparent"}">
        <div style="width:${inner}px;height:${inner}px">${svgMarkup.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</div>
      </body></html>`,
    );
    await page.screenshot({
      path: path.join(outDir, target.file),
      omitBackground: !target.maskable,
    });
    await page.close();
    console.log(`✓ ${target.file}`);
  }
} finally {
  await browser.close();
}
