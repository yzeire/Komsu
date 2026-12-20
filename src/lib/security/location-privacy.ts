/**
 * KOMŞU Konum Gizliliği Yardımcıları (.cursor/rules/01-security.mdc #3)
 *
 * Kullanıcıların tam ev adresi veya kesin koordinatları asla veritabanında
 * saklanmaz ve herkese açık API/istemci yanıtlarında döndürülmez.
 * Koordinatlar ~500m mahalle ızgara merkezine yuvarlanarak bulanıklaştırılır.
 */

export const DEFAULT_PRIVACY_RADIUS_METERS = 500;
export const MIN_PRIVACY_RADIUS_METERS = 300;
const EARTH_METERS_PER_DEGREE_LAT = 111_320;

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface ApproximateLocation {
  approxLat: number;
  approxLng: number;
  approxRadiusMeters: number;
}

export interface NeighborhoodStoragePayload extends ApproximateLocation {
  cityName: string;
  districtName: string;
  neighborhoodName: string;
}

export interface NeighborhoodPreset {
  id: string;
  cityName: string;
  districtName: string;
  neighborhoodName: string;
  center: Coordinates;
}

export const NEIGHBORHOOD_PRESETS: readonly NeighborhoodPreset[] = [
  {
    id: "ist-kadikoy-caferaga",
    cityName: "İstanbul",
    districtName: "Kadıköy",
    neighborhoodName: "Caferağa",
    center: { lat: 40.9879, lng: 29.0268 },
  },
  {
    id: "ist-kadikoy-moda",
    cityName: "İstanbul",
    districtName: "Kadıköy",
    neighborhoodName: "Moda",
    center: { lat: 40.9834, lng: 29.0285 },
  },
  {
    id: "ist-kadikoy-rasimpasa",
    cityName: "İstanbul",
    districtName: "Kadıköy",
    neighborhoodName: "Rasimpaşa",
    center: { lat: 40.9951, lng: 29.0309 },
  },
  {
    id: "ist-besiktas-abbasaga",
    cityName: "İstanbul",
    districtName: "Beşiktaş",
    neighborhoodName: "Abbasağa",
    center: { lat: 41.0468, lng: 29.0056 },
  },
  {
    id: "ank-cankaya-bahcelievler",
    cityName: "Ankara",
    districtName: "Çankaya",
    neighborhoodName: "Bahçelievler",
    center: { lat: 39.9218, lng: 32.8256 },
  },
  {
    id: "ank-cankaya-odtu",
    cityName: "Ankara",
    districtName: "Çankaya",
    neighborhoodName: "ODTÜ Kampüsü",
    center: { lat: 39.8915, lng: 32.7847 },
  },
  {
    id: "izm-bornova-erzene",
    cityName: "İzmir",
    districtName: "Bornova",
    neighborhoodName: "Erzene (Kampüs)",
    center: { lat: 38.4589, lng: 27.2225 },
  },
  {
    id: "brs-nilufer-gorukle",
    cityName: "Bursa",
    districtName: "Nilüfer",
    neighborhoodName: "Görükle",
    center: { lat: 40.2244, lng: 28.8421 },
  },
] as const;

const EXACT_ADDRESS_PATTERNS: readonly RegExp[] = [
  /\b(no|kapı\s*no|bina\s*no|iç\s*kapı)\s*[:.]?\s*\d+/i,
  /\b(daire|kat|apt|apartman|apartmanı|blok)\s*[:.]?\s*[a-z0-9/-]+/i,
  /\b[a-zçğıöşü]+\s+(sokak|sokağı|sok\.|sk\.|cadde|caddesi|cad\.|cd\.|bulvar|bulvarı)\s+.*\d+/i,
];

/**
 * Kullanıcının mahalle veya profil alanına yanlışlıkla tam ev/bina/daire adresi
 * yazıp yazmadığını tespit eder (KVKK veri minimizasyonu ve konum gizliliği).
 */
export function containsExactStreetAddress(value: string): boolean {
  const normalized = value.trim();
  if (!normalized) {
    return false;
  }
  return EXACT_ADDRESS_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Kesin koordinatları verilen yarıçap büyüklüğünde (~500m) coğrafi ızgara
 * merkezine yuvarlayarak tam ev konumunu gizler.
 */
export function blurCoordinates(
  coords: Coordinates,
  radiusMeters = DEFAULT_PRIVACY_RADIUS_METERS,
): ApproximateLocation {
  if (
    !Number.isFinite(coords.lat) ||
    !Number.isFinite(coords.lng) ||
    coords.lat < -90 ||
    coords.lat > 90 ||
    coords.lng < -180 ||
    coords.lng > 180
  ) {
    throw new RangeError("Geçersiz enlem veya boylam değeri.");
  }

  const safeRadius = Math.max(
    MIN_PRIVACY_RADIUS_METERS,
    Math.round(radiusMeters),
  );

  // Yaklaşık hücre boyutu (yarıçap genişliğinde ızgara adımı)
  const latStep = safeRadius / EARTH_METERS_PER_DEGREE_LAT;
  const cosLat = Math.max(0.2, Math.cos((coords.lat * Math.PI) / 180));
  const lngStep = safeRadius / (EARTH_METERS_PER_DEGREE_LAT * cosLat);

  // Hücre merkezine kaydırarak 4 ondalık basamağa (~11m hassasiyet tavanı) sabitle
  const snappedLat = (Math.floor(coords.lat / latStep) + 0.5) * latStep;
  const snappedLng = (Math.floor(coords.lng / lngStep) + 0.5) * lngStep;

  return {
    approxLat: Number(Math.max(-90, Math.min(90, snappedLat)).toFixed(4)),
    approxLng: Number(Math.max(-180, Math.min(180, snappedLng)).toFixed(4)),
    approxRadiusMeters: safeRadius,
  };
}

/**
 * Ham konumu ve mahalle/semt bilgisini doğrulayıp bulanıklaştırarak
 * veritabanına kaydedilecek gizlilik korumalı yapıya dönüştürür.
 * Ham koordinatlar bu katmandan dışarı çıkmaz.
 */
export function prepareNeighborhoodStoragePayload(input: {
  cityName: string;
  districtName: string;
  neighborhoodName: string;
  rawCoordinates: Coordinates;
  radiusMeters?: number;
}): NeighborhoodStoragePayload {
  const cityName = input.cityName.trim();
  const districtName = input.districtName.trim();
  const neighborhoodName = input.neighborhoodName.trim();

  if (
    containsExactStreetAddress(neighborhoodName) ||
    containsExactStreetAddress(districtName) ||
    containsExactStreetAddress(cityName)
  ) {
    throw new Error(
      "Güvenliğiniz için sokak, bina veya daire numarası gibi açık ev adresi bilgileri kabul edilmez. Yalnızca mahalle veya kampüs adı girin.",
    );
  }

  const blurred = blurCoordinates(
    input.rawCoordinates,
    input.radiusMeters ?? DEFAULT_PRIVACY_RADIUS_METERS,
  );

  return {
    cityName,
    districtName,
    neighborhoodName,
    approxLat: blurred.approxLat,
    approxLng: blurred.approxLng,
    approxRadiusMeters: blurred.approxRadiusMeters,
  };
}

/**
 * İstemci arayüzünde koordinat sızdırmadan mahalle ve yaklaşık yarıçap
 * bilgisini okunabilir Türkçe metin olarak biçimlendirir.
 */
export function formatPublicNeighborhoodLabel(location: {
  neighborhoodName?: string | null;
  districtName?: string | null;
  cityName?: string | null;
  approxRadiusMeters?: number | null;
}): string {
  const parts = [
    location.neighborhoodName ? `${location.neighborhoodName} Mah.` : null,
    location.districtName ?? null,
    location.cityName ?? null,
  ].filter(Boolean);

  if (parts.length === 0) {
    return "Mahalle henüz tanımlanmadı";
  }

  const radius = Math.max(
    MIN_PRIVACY_RADIUS_METERS,
    location.approxRadiusMeters ?? DEFAULT_PRIVACY_RADIUS_METERS,
  );

  return `${parts.join(", ")} • ~${radius}m gizlilik korumalı`;
}

const EARTH_RADIUS_METERS = 6_371_000;

/**
 * İki yaklaşık mahalle noktası arasındaki büyük daire (Haversine) mesafesini metre cinsinden hesaplar.
 */
export function calculateHaversineDistanceMeters(
  from: Coordinates,
  to: Coordinates,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(EARTH_RADIUS_METERS * c);
}

/**
 * Konum üçgenlemesini (triangulation) önlemek için mesafeyi 100m / 0.1km
 * kademelerine yuvarlayarak kullanıcı dostu Türkçe mesafe etiketi üretir.
 */
export function roundDistanceForPrivacy(distanceMeters: number): number {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) {
    return 100;
  }
  if (distanceMeters < 1000) {
    return Math.max(100, Math.round(distanceMeters / 100) * 100);
  }
  return Math.round(distanceMeters / 100) * 100;
}

export function formatApproximateDistanceLabel(distanceMeters: number): string {
  const rounded = roundDistanceForPrivacy(distanceMeters);
  if (rounded < 1000) {
    return `~${rounded} m`;
  }
  const km = (rounded / 1000).toFixed(1).replace(".", ",");
  return `~${km} km`;
}
