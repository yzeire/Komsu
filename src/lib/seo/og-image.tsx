import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

/**
 * KOMŞU paylaşım kartı (OpenGraph / Twitter) renderer'ı.
 * Türkçe karakterlerin (ş, ğ, ı, İ, ç, ö, ü) doğru çizilmesi için
 * Latin Extended destekli Geist TTF fontları gömülür.
 */

export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;
export const OG_IMAGE_CONTENT_TYPE = "image/png";

const FONT_DIR = path.join(process.cwd(), "src", "assets", "fonts");

let fontCache: Promise<
  Array<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }>
> | null = null;

function loadOgFonts() {
  if (!fontCache) {
    fontCache = Promise.all([
      readFile(path.join(FONT_DIR, "Geist-Regular.ttf")),
      readFile(path.join(FONT_DIR, "Geist-Bold.ttf")),
    ]).then(([regular, bold]) => [
      { name: "Geist", data: regular, weight: 400, style: "normal" },
      { name: "Geist", data: bold, weight: 700, style: "normal" },
    ]);
    fontCache.catch(() => {
      fontCache = null;
    });
  }
  return fontCache;
}

export interface OgCardContent {
  eyebrow: string;
  title: string;
  subtitle?: string | null;
  footnote?: string | null;
}

export function clampOgText(text: string, maxLength: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export async function renderOgCard(content: OgCardContent): Promise<ImageResponse> {
  const fonts = await loadOgFonts();
  const title = clampOgText(content.title, 90);
  const subtitle = content.subtitle ? clampOgText(content.subtitle, 140) : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background:
            "linear-gradient(135deg, #faf7f2 0%, #f2ece1 55%, #e8f5ee 100%)",
          color: "#1c241e",
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 76,
              height: 76,
              borderRadius: 20,
              background: "#2d6a4f",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#faf7f2",
              fontSize: 44,
              fontWeight: 700,
            }}
          >
            K
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 40, fontWeight: 700, color: "#2d6a4f" }}>
              KOMŞU
            </span>
            <span style={{ fontSize: 22, color: "#46544a" }}>
              Komşuluk dayanışma platformu
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <span
            style={{
              display: "flex",
              alignSelf: "flex-start",
              padding: "8px 18px",
              borderRadius: 999,
              background: "#2d6a4f",
              color: "#ffffff",
              fontSize: 24,
              fontWeight: 700,
            }}
          >
            {clampOgText(content.eyebrow, 48)}
          </span>
          <span
            style={{
              fontSize: title.length > 48 ? 60 : 72,
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: -1.5,
            }}
          >
            {title}
          </span>
          {subtitle ? (
            <span style={{ fontSize: 30, color: "#46544a", lineHeight: 1.35 }}>
              {subtitle}
            </span>
          ) : null}
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 24,
            color: "#46544a",
          }}
        >
          <span>{content.footnote ?? "Tam adres gizli • ~500 m mahalle gizliliği"}</span>
          <span style={{ color: "#9a4a06", fontWeight: 700 }}>
            Paylaş • Ödünç Al • Dayanış
          </span>
        </div>
      </div>
    ),
    {
      ...OG_IMAGE_SIZE,
      fonts,
    },
  );
}
