import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "KOMŞU — Mahallendeki Eşyaları Paylaş, Dayanışmayı Büyüt",
    template: "%s | KOMŞU",
  },
  description:
    "Yakın çevrendeki kullanılabilir eşyaları yapay zekâ desteğiyle keşfet, ödünç al veya komşularınla güvenle paylaş.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  );
}
