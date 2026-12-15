/**
 * KOMŞU Tasarım Sistemi (Design System) Renk, Tipografi ve Hareket Token'ları
 *
 * Sıcak mahalle kültürünü yansıtan toprak/krem/kil ve orman yeşili paleti.
 * Tüm metin/arka plan çiftleri hem Aydınlık (Light) hem Karanlık (Dark) temada
 * WCAG 2.1 AA (>= 4.5:1) kontrast standardını matematiksel olarak sağlar.
 */

export type ThemeMode = "light" | "dark" | "system";

export interface SemanticColorPalette {
  background: string;
  foreground: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  ring: string;
  primary: string;
  primaryHover: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  accent: string;
  accentForeground: string;
  mutedForeground: string;
  destructive: string;
  destructiveForeground: string;
  statusSuccessBg: string;
  statusSuccessFg: string;
  statusWarningBg: string;
  statusWarningFg: string;
  statusInfoBg: string;
  statusInfoFg: string;
  statusDangerBg: string;
  statusDangerFg: string;
  statusNeutralBg: string;
  statusNeutralFg: string;
}

export const KOMSU_LIGHT_PALETTE: SemanticColorPalette = {
  background: "#faf7f2",
  foreground: "#1c241e",
  surface: "#ffffff",
  surfaceElevated: "#fffdf9",
  surfaceMuted: "#f2ece1",
  border: "#dfd5c3",
  ring: "#2d6a4f",
  primary: "#2d6a4f",
  primaryHover: "#23553f",
  primaryForeground: "#ffffff",
  secondary: "#eae0cf",
  secondaryForeground: "#2a2118",
  accent: "#9a4a06",
  accentForeground: "#ffffff",
  mutedForeground: "#46544a",
  destructive: "#b91c1c",
  destructiveForeground: "#ffffff",
  statusSuccessBg: "#e8f5ee",
  statusSuccessFg: "#164a32",
  statusWarningBg: "#fef3db",
  statusWarningFg: "#78350f",
  statusInfoBg: "#e8f1fb",
  statusInfoFg: "#1e3a5f",
  statusDangerBg: "#fdecec",
  statusDangerFg: "#7f1d1d",
  statusNeutralBg: "#f2ece1",
  statusNeutralFg: "#3a473e",
};

export const KOMSU_DARK_PALETTE: SemanticColorPalette = {
  background: "#121814",
  foreground: "#f3f5f1",
  surface: "#1b231e",
  surfaceElevated: "#212b25",
  surfaceMuted: "#242f28",
  border: "#324238",
  ring: "#52b788",
  primary: "#52b788",
  primaryHover: "#74c69d",
  primaryForeground: "#0b1911",
  secondary: "#2a362e",
  secondaryForeground: "#eef3ef",
  accent: "#f59e0b",
  accentForeground: "#1c1102",
  mutedForeground: "#b2c2b6",
  destructive: "#f87171",
  destructiveForeground: "#1f0707",
  statusSuccessBg: "#142e22",
  statusSuccessFg: "#95e0b8",
  statusWarningBg: "#332209",
  statusWarningFg: "#fcd38d",
  statusInfoBg: "#15263b",
  statusInfoFg: "#9ec8f8",
  statusDangerBg: "#361518",
  statusDangerFg: "#fca5a5",
  statusNeutralBg: "#242f28",
  statusNeutralFg: "#d0dcd3",
};

export interface TypographyScaleToken {
  name: string;
  labelTr: string;
  className: string;
  usageTr: string;
}

export const KOMSU_TYPOGRAPHY_SCALE: readonly TypographyScaleToken[] = [
  {
    name: "display",
    labelTr: "Vitrin Başlık (Display)",
    className: "text-4xl font-bold tracking-tight sm:text-5xl leading-[1.12]",
    usageTr: "Ana karşılama ve mahalle kampanya başlıkları",
  },
  {
    name: "h1",
    labelTr: "Sayfa Başlığı (H1)",
    className: "text-2xl font-bold tracking-tight sm:text-3xl leading-tight",
    usageTr: "Sayfa üst başlıkları (Profil, Eşya Detay, KVKK)",
  },
  {
    name: "h2",
    labelTr: "Bölüm Başlığı (H2)",
    className: "text-lg font-bold tracking-tight sm:text-xl leading-snug",
    usageTr: "Kart grupları ve ana sekme başlıkları",
  },
  {
    name: "h3",
    labelTr: "Kart Başlığı (H3)",
    className: "text-base font-semibold tracking-tight leading-snug",
    usageTr: "Eşya kartı ve komşu bileşen başlıkları",
  },
  {
    name: "body",
    labelTr: "Gövde Metni (Body)",
    className: "text-sm leading-relaxed",
    usageTr: "Açıklamalar, form alanları ve mesaj içerikleri",
  },
  {
    name: "caption",
    labelTr: "Yardımcı Metin (Caption)",
    className: "text-xs leading-normal text-muted-foreground",
    usageTr: "Zaman damgası, ~500m mahalle etiketi ve ipuçları",
  },
  {
    name: "overline",
    labelTr: "Kategori Üst Başlığı (Overline)",
    className:
      "text-[11px] font-semibold tracking-wider uppercase text-primary",
    usageTr: "Eşya kategorisi ve bölüm etiketleri",
  },
] as const;

export const MOTION_DURATION_TOKENS = {
  fastMs: 150,
  normalMs: 200,
  smoothMs: 250,
} as const;

export const MIN_TOUCH_TARGET_PX = 44;
export const WCAG_AA_MIN_TEXT_CONTRAST = 4.5;

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length !== 6) {
    throw new Error(`Geçersiz 6 haneli renk kodu: ${hex}`);
  }
  const num = Number.parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function computeRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928
      ? srgb / 12.92
      : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });

  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/**
 * İki renk arasındaki WCAG 2.1 kontrast oranını (1.0 - 21.0) hesaplar.
 */
export function computeContrastRatio(
  foregroundHex: string,
  backgroundHex: string,
): number {
  const lumA = computeRelativeLuminance(foregroundHex);
  const lumB = computeRelativeLuminance(backgroundHex);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastAuditPairResult {
  pairName: string;
  ratio: number;
  passesAA: boolean;
}

export function auditPaletteWcagContrast(
  palette: SemanticColorPalette,
): ContrastAuditPairResult[] {
  const pairs: Array<[string, string, string]> = [
    ["foreground / background", palette.foreground, palette.background],
    ["foreground / surface", palette.foreground, palette.surface],
    ["foreground / surfaceMuted", palette.foreground, palette.surfaceMuted],
    [
      "mutedForeground / background",
      palette.mutedForeground,
      palette.background,
    ],
    ["mutedForeground / surface", palette.mutedForeground, palette.surface],
    [
      "mutedForeground / surfaceMuted",
      palette.mutedForeground,
      palette.surfaceMuted,
    ],
    ["primaryForeground / primary", palette.primaryForeground, palette.primary],
    ["primary / surface", palette.primary, palette.surface],
    [
      "secondaryForeground / secondary",
      palette.secondaryForeground,
      palette.secondary,
    ],
    ["accentForeground / accent", palette.accentForeground, palette.accent],
    ["accent / surface", palette.accent, palette.surface],
    [
      "destructiveForeground / destructive",
      palette.destructiveForeground,
      palette.destructive,
    ],
    [
      "statusSuccessFg / statusSuccessBg",
      palette.statusSuccessFg,
      palette.statusSuccessBg,
    ],
    [
      "statusWarningFg / statusWarningBg",
      palette.statusWarningFg,
      palette.statusWarningBg,
    ],
    ["statusInfoFg / statusInfoBg", palette.statusInfoFg, palette.statusInfoBg],
    [
      "statusDangerFg / statusDangerBg",
      palette.statusDangerFg,
      palette.statusDangerBg,
    ],
    [
      "statusNeutralFg / statusNeutralBg",
      palette.statusNeutralFg,
      palette.statusNeutralBg,
    ],
  ];

  return pairs.map(([pairName, fg, bg]) => {
    const ratio = computeContrastRatio(fg, bg);
    return {
      pairName,
      ratio,
      passesAA: ratio >= WCAG_AA_MIN_TEXT_CONTRAST,
    };
  });
}
