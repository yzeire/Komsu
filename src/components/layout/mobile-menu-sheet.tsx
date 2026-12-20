"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck2,
  Compass,
  FileCheck2,
  Home,
  Layers,
  LogIn,
  Megaphone,
  Menu,
  MessageCircle,
  PlusCircle,
  ShieldCheck,
  UserCircle2,
  UserPlus,
} from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface MobileMenuSheetProps {
  isAuthenticated: boolean;
  displayName?: string;
  profileHref: string;
}

export function MobileMenuSheet({
  isAuthenticated,
  displayName,
  profileHref,
}: MobileMenuSheetProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  const links = [
    { href: "/", label: "Ana Sayfa", icon: Home },
    { href: "/kesfet", label: "Yakın Çevreni Keşfet", icon: Compass },
    {
      href: "/ihtiyaclar",
      label: "İhtiyaç Panosu (İhtiyacım Var)",
      icon: Megaphone,
    },
    { href: "/tasarim-sistemi", label: "Tasarım Sistemi", icon: Layers },
    { href: "/kvkk", label: "KVKK & Gizlilik İlkeleri", icon: ShieldCheck },
    ...(isAuthenticated
      ? [
          {
            href: "/ilan/ekle",
            label: "Yeni Eşya Paylaş (AI Destekli)",
            icon: PlusCircle,
          },
          {
            href: "/talepler",
            label: "Paylaşım Taleplerim",
            icon: CalendarCheck2,
          },
          {
            href: "/mesajlar",
            label: "Mesajlarım",
            icon: MessageCircle,
          },
          {
            href: profileHref,
            label: `Komşu Profilim (${displayName ?? "Profil"})`,
            icon: UserCircle2,
          },
          {
            href: "/profil/kvkk",
            label: "KVKK Veri Hakları Merkezim",
            icon: FileCheck2,
          },
        ]
      : [
          { href: "/giris", label: "Giriş Yap", icon: LogIn },
          { href: "/kayit", label: "Mahallene Katıl", icon: UserPlus },
        ]),
  ];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Gezinme menüsünü aç"
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors duration-150 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-ring md:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent side="right" className="w-80">
        <SheetHeader>
          <SheetTitle>KOMŞU Menüsü</SheetTitle>
          <SheetDescription>
            Mahalle dayanışma ağı gezinme bağlantıları
          </SheetDescription>
        </SheetHeader>

        <nav aria-label="Mobil yan menü" className="mt-4 flex flex-col gap-1.5">
          {links.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors duration-150",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-surface-muted",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </SheetContent>
    </Sheet>
  );
}
