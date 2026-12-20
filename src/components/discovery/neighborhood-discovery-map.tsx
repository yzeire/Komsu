"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo } from "react";
import Link from "next/link";
import { Circle, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";
import { ShieldCheck } from "lucide-react";
import { ITEM_CATEGORY_LABELS } from "@/lib/constants/status-badges";
import {
  KOMSU_DARK_PALETTE,
  KOMSU_LIGHT_PALETTE,
} from "@/lib/design-system/tokens";
import type { DiscoveryItemCard } from "@/lib/discovery/discovery-service";
import type { DiscoveryRadiusMeters } from "@/lib/validations/discovery";

export interface NeighborhoodDiscoveryMapProps {
  items: readonly DiscoveryItemCard[];
  searchCenter: {
    lat: number;
    lng: number;
    radiusMeters: DiscoveryRadiusMeters;
  };
}

interface GroupedZone {
  key: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  neighborhoodName: string;
  items: DiscoveryItemCard[];
}

function zoomForRadius(radiusMeters: DiscoveryRadiusMeters): number {
  switch (radiusMeters) {
    case 500:
      return 15;
    case 1000:
      return 14;
    case 3000:
      return 13;
    case 5000:
      return 12;
  }
}

function MapViewportSync({
  lat,
  lng,
  radiusMeters,
}: {
  lat: number;
  lng: number;
  radiusMeters: DiscoveryRadiusMeters;
}) {
  const map = useMap();

  useEffect(() => {
    map.setView([lat, lng], zoomForRadius(radiusMeters), { animate: true });
  }, [map, lat, lng, radiusMeters]);

  return null;
}

/**
 * Gizlilik Korumalı Etkileşimli Mahalle Haritası (Leaflet 1.9.4 + react-leaflet 5)
 * - Tam ev adresi pini/işaretçisi ASLA kullanılmaz.
 * - Her eşya yalnızca sunucudan gelen ~500m bulanıklaştırılmış mahalle yarıçap çemberi ile gösterilir.
 */
export function NeighborhoodDiscoveryMap({
  items,
  searchCenter,
}: NeighborhoodDiscoveryMapProps) {
  const groupedZones = useMemo<GroupedZone[]>(() => {
    const map = new Map<string, GroupedZone>();
    for (const item of items) {
      const key = `${item.mapZone.centerLat.toFixed(4)}:${item.mapZone.centerLng.toFixed(4)}:${item.mapZone.radiusMeters}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(key, {
          key,
          centerLat: item.mapZone.centerLat,
          centerLng: item.mapZone.centerLng,
          radiusMeters: Math.max(300, item.mapZone.radiusMeters),
          neighborhoodName: item.neighborhoodName
            ? `${item.neighborhoodName} Mah.`
            : "Yakın Mahalle Bölgesi",
          items: [item],
        });
      }
    }
    return Array.from(map.values());
  }, [items]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-status-success-border bg-status-success-bg/70 px-4 py-2.5 text-xs text-status-success-fg">
        <div className="flex items-center gap-2 font-medium">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Konum gizliliği aktif: Haritada tam ev pini yerine yalnızca ~500m
            mahalle yarıçap çemberi gösterilir.
          </span>
        </div>
        <span className="font-semibold">
          {groupedZones.length} mahalle bölgesi • {items.length} eşya
        </span>
      </div>

      <div
        role="region"
        aria-label="Yakın çevre gizlilik korumalı mahalle haritası"
        className="relative h-[440px] w-full overflow-hidden rounded-2xl border border-border bg-surface-muted shadow-xs sm:h-[520px]"
      >
        <MapContainer
          center={[searchCenter.lat, searchCenter.lng]}
          zoom={zoomForRadius(searchCenter.radiusMeters)}
          scrollWheelZoom={false}
          className="h-full w-full z-0"
        >
          <MapViewportSync
            lat={searchCenter.lat}
            lng={searchCenter.lng}
            radiusMeters={searchCenter.radiusMeters}
          />

          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıda bulunanlar'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {/* Kullanıcının seçtiği arama yarıçapı (500m / 1km / 3km / 5km) */}
          <Circle
            center={[searchCenter.lat, searchCenter.lng]}
            radius={searchCenter.radiusMeters}
            pathOptions={{
              color: KOMSU_LIGHT_PALETTE.primary,
              weight: 2,
              dashArray: "6 6",
              fillColor: KOMSU_DARK_PALETTE.primary,
              fillOpacity: 0.06,
            }}
          />

          {/* Gizlilik korumalı mahalle eşya bölgeleri (tam pin yerine yarıçap çemberi) */}
          {groupedZones.map((zone) => (
            <Circle
              key={zone.key}
              center={[zone.centerLat, zone.centerLng]}
              radius={zone.radiusMeters}
              pathOptions={{
                color: KOMSU_LIGHT_PALETTE.primary,
                weight: 2,
                fillColor: KOMSU_LIGHT_PALETTE.primary,
                fillOpacity: 0.24,
              }}
            >
              <Popup minWidth={240} maxWidth={290}>
                <div className="space-y-2 py-0.5 text-xs">
                  <div className="border-b border-neutral-200 pb-1.5">
                    <p className="font-bold text-neutral-900">
                      {zone.neighborhoodName}
                    </p>
                    <p className="text-[11px] text-neutral-600">
                      ~{zone.radiusMeters}m gizlilik yarıçapı •{" "}
                      {zone.items.length} eşya
                    </p>
                  </div>

                  <ul className="max-h-48 space-y-2 overflow-y-auto pr-1">
                    {zone.items.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-lg border border-neutral-200 bg-neutral-50 p-2"
                      >
                        <p className="text-[10px] font-bold tracking-wide text-emerald-800 uppercase">
                          {ITEM_CATEGORY_LABELS[item.category]} •{" "}
                          {item.distanceLabel}
                        </p>
                        <p className="mt-0.5 font-semibold text-neutral-900">
                          {item.title}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-neutral-600">
                            {item.owner.displayName} (★{" "}
                            {item.owner.trustScore.toFixed(1)})
                          </span>
                          <Link
                            href={`/ilan/${item.id}`}
                            className="font-semibold text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                          >
                            İncele →
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </Popup>
            </Circle>
          ))}
        </MapContainer>
      </div>
    </div>
  );
}

export default NeighborhoodDiscoveryMap;
