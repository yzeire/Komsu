"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck2,
  Compass,
  Home,
  PlusCircle,
  UserCircle2,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

export interface BottomNavigationBarProps {
  isAuthenticated: boolean;
  profileHref: string;
}

/**
 * Mobil Öncelikli Alt Gezinme Çubuğu (Bottom Navigation)
 * - Tek elle başparmakla erişilebilir alt konum (.cursor/rules/03-ux.mdc #5)
 * - Her öğede en az 44x44px (min-h-13) dokunma alanı
 * - Masaüstünde (md:hidden) gizlenir, masaüstünde üst menü devralır
 */
export function BottomNavigationBar({
  isAuthenticated,
  profileHref,
}: BottomNavigationBarProps) {
  const pathname = usePathname();

  const items = [
    {
      href: "/",
      label: "Ana Sayfa",
      icon: Home,
      isActive: pathname === "/",
    },
    {
      href: "/kesfet",
      label: "Keşfet",
      icon: Compass,
      isActive: pathname.startsWith("/kesfet"),
    },
    {
      href: "/ilan/ekle",
      label: "Paylaş",
      icon: PlusCircle,
      isActive: pathname.startsWith("/ilan/ekle"),
    },
    isAuthenticated
      ? {
          href: "/talepler",
          label: "Talepler",
          icon: CalendarCheck2,
          isActive: pathname.startsWith("/talepler"),
        }
      : {
          href: "/komsu/11111111-1111-4111-8111-111111111111",
          label: "Komşular",
          icon: Users,
          isActive: pathname.startsWith("/komsu"),
        },
    {
      href: profileHref,
      label: isAuthenticated ? "Profilim" : "Giriş",
      icon: UserCircle2,
      isActive:
        pathname.startsWith("/profil") ||
        pathname.startsWith("/onboarding") ||
        pathname.startsWith("/giris") ||
        pathname.startsWith("/kayit"),
    },
  ];

  return (
    <nav
      aria-label="Mobil alt gezinme"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur-md md:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.label} className="flex">
              <Link
                href={item.href}
                aria-current={item.isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-12 min-w-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring",
                  item.isActive
                    ? "bg-surface-muted text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    item.isActive && "text-primary",
                  )}
                  aria-hidden="true"
                />
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
