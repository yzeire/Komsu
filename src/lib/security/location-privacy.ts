/**
 * KOMŞU Konum Gizliliği Yardımcıları (.cursor/rules/01-security.mdc #3)
 *
 * Kullanıcıların tam ev adresi veya kesin koordinatları asla herkese açık
 * API yanıtlarında saklanmaz ve döndürülmez. Koordinatlar ~500m mahalle
 * hücresine yuvarlanarak bulanıklaştırılır.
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
