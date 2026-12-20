"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { NeighborhoodDiscoveryMapProps } from "./neighborhood-discovery-map";

/**
 * Performans kuralı (.cursor/rules/02-performance.mdc):
 * Leaflet yalnızca harita görünümü gerektiğinde `next/dynamic` (`ssr: false`) ile lazy-load edilir.
 */
export const DynamicNeighborhoodDiscoveryMap =
  dynamic<NeighborhoodDiscoveryMapProps>(
    () =>
      import("./neighborhood-discovery-map").then(
        (mod) => mod.NeighborhoodDiscoveryMap,
      ),
    {
      ssr: false,
      loading: () => (
        <div
          aria-busy="true"
          aria-label="Mahalle haritası yükleniyor"
          className="space-y-3"
        >
          <Skeleton className="h-11 w-full rounded-2xl" />
          <Skeleton className="h-[440px] w-full rounded-2xl sm:h-[520px]" />
        </div>
      ),
    },
  );
