import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { AppBottomNavigation } from "@/components/layout/bottom-navigation";
import { FeedbackButton } from "@/components/feedback/feedback-button";
import { TelemetryProvider } from "@/components/monitoring/telemetry-provider";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { ToastProvider } from "@/components/ui/toast";
import { PwaServiceWorkerRegistrar } from "@/components/pwa/service-worker-registrar";
import { publicEnv } from "@/lib/env";
import {
  buildRootMetadata,
  SITE_THEME_COLOR_DARK,
  SITE_THEME_COLOR_LIGHT,
} from "@/lib/seo/site-metadata";
import "./globals.css";

export const metadata: Metadata = buildRootMetadata();

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: SITE_THEME_COLOR_LIGHT },
    { media: "(prefers-color-scheme: dark)", color: SITE_THEME_COLOR_DARK },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable}`}
    >
      <body className="min-h-screen bg-background pb-16 text-foreground antialiased md:pb-0">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-primary focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-md"
        >
          Ana içeriğe atla
        </a>
        <ThemeProvider>
          <ToastProvider>
            <div id="main-content" className="flex min-h-screen flex-col">
              {children}
            </div>
            <FeedbackButton />
            <AppBottomNavigation />
          </ToastProvider>
        </ThemeProvider>
        <PwaServiceWorkerRegistrar />
        <TelemetryProvider
          enabled={
            Boolean(process.env.VERCEL) &&
            publicEnv.NEXT_PUBLIC_ENABLE_ANALYTICS
          }
        />
      </body>
    </html>
  );
}
