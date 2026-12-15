import fs from "node:fs";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorFallbackCard } from "@/components/ui/error-boundary";
import { Input, Textarea } from "@/components/ui/input";
import { SafeUserText } from "@/components/ui/safe-text";
import { DetailViewSkeleton, ItemListSkeleton } from "@/components/ui/skeleton";
import {
  auditPaletteWcagContrast,
  KOMSU_DARK_PALETTE,
  KOMSU_LIGHT_PALETTE,
  KOMSU_TYPOGRAPHY_SCALE,
  MOTION_DURATION_TOKENS,
  WCAG_AA_MIN_TEXT_CONTRAST,
} from "@/lib/design-system/tokens";
import {
  escapeHtmlEntities,
  formatEscapedUserText,
  sanitizeUserPlainText,
} from "@/lib/security/safe-text";

const SRC_ROOT = path.resolve(__dirname, "..");

function collectTsxFiles(dirPath: string): string[] {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }

  return results;
}

describe("Faz 4 — WCAG 2.1 AA Karanlık/Aydınlık Kontrast ve Tasarım Token Doğrulaması", () => {
  it("Aydınlık (Light) temadaki tüm 17 semantik renk çiftinde >= 4.5:1 kontrast sağlar", () => {
    const lightResults = auditPaletteWcagContrast(KOMSU_LIGHT_PALETTE);
    expect(lightResults.length).toBeGreaterThanOrEqual(17);

    for (const pair of lightResults) {
      expect(
        pair.ratio,
        `Light tema '${pair.pairName}' kontrastı yetersiz: ${pair.ratio}:1`,
      ).toBeGreaterThanOrEqual(WCAG_AA_MIN_TEXT_CONTRAST);
      expect(pair.passesAA).toBe(true);
    }
  });

  it("Karanlık (Dark) temadaki tüm 17 semantik renk çiftinde >= 4.5:1 kontrast sağlar", () => {
    const darkResults = auditPaletteWcagContrast(KOMSU_DARK_PALETTE);
    expect(darkResults.length).toBeGreaterThanOrEqual(17);

    for (const pair of darkResults) {
      expect(
        pair.ratio,
        `Dark tema '${pair.pairName}' kontrastı yetersiz: ${pair.ratio}:1`,
      ).toBeGreaterThanOrEqual(WCAG_AA_MIN_TEXT_CONTRAST);
      expect(pair.passesAA).toBe(true);
    }
  });

  it("globals.css içinde Light/Dark token'ları, focus-visible halkası ve prefers-reduced-motion tanımlar", () => {
    const css = fs.readFileSync(
      path.join(SRC_ROOT, "app", "globals.css"),
      "utf8",
    );

    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain(":focus-visible");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(KOMSU_TYPOGRAPHY_SCALE.length).toBeGreaterThanOrEqual(7);
    expect(MOTION_DURATION_TOKENS.fastMs).toBeGreaterThanOrEqual(150);
    expect(MOTION_DURATION_TOKENS.smoothMs).toBeLessThanOrEqual(250);
  });
});

describe("Faz 4 — Güvenli Kullanıcı Metni Kaçışı (XSS & BiDi Koruması)", () => {
  it("HTML/script etiketlerini ve BiDi yön değiştirme karakterlerini güvenli şekilde temizler ve kaçar", () => {
    const malicious =
      "\u202E<script>alert(\"xss\")</script>\u0000 & 'tek' `backtick`";
    const sanitized = sanitizeUserPlainText(malicious);

    expect(sanitized).not.toContain("\u202E");
    expect(sanitized).not.toContain("\u0000");

    const escaped = escapeHtmlEntities(sanitized);
    expect(escaped).toContain(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
    );
    expect(escaped).toContain("&#x27;tek&#x27;");
    expect(escaped).toContain("&#x60;backtick&#x60;");
    expect(escaped).not.toContain("<script>");

    const truncated = formatEscapedUserText(
      "Çok uzun bir komşu eşya açıklaması",
      {
        maxLength: 12,
      },
    );
    expect(truncated).toContain("…");

    const html = renderToStaticMarkup(
      React.createElement(SafeUserText, {
        text: '<img src=x onerror="alert(1)">',
      }),
    );
    expect(html).toBe(
      "<span>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</span>",
    );
  });

  it("hiçbir uygulama veya UI bileşeninde dangerouslySetInnerHTML kullanmaz", () => {
    const componentFiles = [
      ...collectTsxFiles(path.join(SRC_ROOT, "components")),
      ...collectTsxFiles(path.join(SRC_ROOT, "app")),
    ];

    for (const file of componentFiles) {
      const source = fs.readFileSync(file, "utf8");
      expect(
        source,
        `${path.basename(file)} içinde dangerouslySetInnerHTML bulundu`,
      ).not.toMatch(/dangerouslySetInnerHTML\s*=/);
    }
  });
});

describe("Faz 4 — Performans, 44x44px Dokunma Hedefleri ve Tasarım Sistemi Disiplini", () => {
  it("sunucu uyumlu çekirdek UI bileşenlerinde gereksiz 'use client' ve rastgele hex kodu kullanmaz; ikonları tree-shaking uyumlu import eder", () => {
    const serverCompatiblePrimitives = [
      "button.tsx",
      "card.tsx",
      "input.tsx",
      "badge.tsx",
      "skeleton.tsx",
      "empty-state.tsx",
      "safe-text.tsx",
      "status-badge.tsx",
    ];

    for (const fileName of serverCompatiblePrimitives) {
      const content = fs.readFileSync(
        path.join(SRC_ROOT, "components", "ui", fileName),
        "utf8",
      );
      expect(
        content,
        `${fileName} gereksiz 'use client' direktifi içeriyor`,
      ).not.toMatch(/^\s*["']use client["']/m);
    }

    const allUiAndLayoutFiles = [
      ...collectTsxFiles(path.join(SRC_ROOT, "components")),
      path.join(SRC_ROOT, "app", "tasarim-sistemi", "page.tsx"),
    ];

    for (const file of allUiAndLayoutFiles) {
      const content = fs.readFileSync(file, "utf8");
      // Rastgele hex renk kodu kontrolü (.cursor/rules/04-frontend-design.mdc #1)
      expect(
        content,
        `${path.basename(file)} içinde ham hex renk kodu bulundu`,
      ).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

      // lucide-react wildcard import yasağı (tree-shaking koruması)
      expect(
        content,
        `${path.basename(file)} içinde wildcard lucide-react import bulundu`,
      ).not.toMatch(/import\s+\*\s+as\s+\w+\s+from\s+["']lucide-react["']/);
    }
  });

  it("tüm Button boyutlarında >= 44px (min-h-11 / min-h-12) dokunma hedefi ve çekirdek bileşenlerde erişilebilir SSR çıktısı üretir", () => {
    for (const size of ["default", "sm", "lg", "icon"] as const) {
      const classes = buttonVariants({ size });
      expect(
        classes,
        `Button size='${size}' minimum 44px yüksekliği sağlamıyor`,
      ).toMatch(/min-h-1[12]/);
    }

    const cardMarkup = renderToStaticMarkup(
      React.createElement(
        Card,
        { interactive: true },
        React.createElement(
          CardHeader,
          null,
          React.createElement(CardTitle, null, "Darbeli Matkap"),
          React.createElement(CardDescription, null, "Caferağa Mah. • ~500m"),
        ),
        React.createElement(
          CardContent,
          null,
          React.createElement(Badge, { variant: "success" }, "Müsait"),
          React.createElement(Input, {
            "aria-label": "Arama",
            placeholder: "Eşya ara",
          }),
          React.createElement(Textarea, { "aria-label": "Not" }),
        ),
        React.createElement(
          CardFooter,
          null,
          React.createElement(Button, { variant: "secondary" }, "İncele"),
        ),
      ),
    );

    expect(cardMarkup).toContain("Darbeli Matkap");
    expect(cardMarkup).toContain("Müsait");
    expect(cardMarkup).toContain("min-h-11");

    const skeletonMarkup = renderToStaticMarkup(
      React.createElement(
        "div",
        null,
        React.createElement(ItemListSkeleton, { count: 2 }),
        React.createElement(DetailViewSkeleton),
      ),
    );
    expect(skeletonMarkup).toContain('role="status"');
    expect(skeletonMarkup).toContain('aria-busy="true"');

    const emptyMarkup = renderToStaticMarkup(
      React.createElement(EmptyState, {
        title: "Henüz ilan yok",
        description: "İlk eşyayı siz paylaşın.",
        actionLabel: "Paylaş",
        actionHref: "/kayit",
      }),
    );
    expect(emptyMarkup).toContain("Henüz ilan yok");
    expect(emptyMarkup).toContain('href="/kayit"');

    const errorMarkup = renderToStaticMarkup(
      React.createElement(ErrorFallbackCard, {
        onRetry: () => {},
        showHomeLink: true,
      }),
    );
    expect(errorMarkup).toContain('role="alert"');
    expect(errorMarkup).toContain("Tekrar Dene");
  });
});
