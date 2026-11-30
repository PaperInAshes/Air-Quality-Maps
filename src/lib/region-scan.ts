import { Region } from '../data/indonesia-regions';
import { haversineDistanceKm } from './geodesy';

export interface Bounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

// Supplemental interior & outer-island anchors so dense grid points cover all Indonesian landmasses
const EXTRA_LAND_ANCHORS: Array<{ latitude: number; longitude: number; province: string }> = [
  { latitude: 4.1, longitude: 96.7, province: 'Aceh' },
  { latitude: 1.5, longitude: 99.2, province: 'Sumatera Utara' },
  { latitude: -0.5, longitude: 102.2, province: 'Riau' },
  { latitude: -2.2, longitude: 102.7, province: 'Jambi' },
  { latitude: -3.2, longitude: 103.5, province: 'Sumatera Selatan' },
  { latitude: -4.6, longitude: 105.0, province: 'Lampung' },
  { latitude: -1.1, longitude: 111.5, province: 'Kalimantan Tengah' },
  { latitude: 0.4, longitude: 111.8, province: 'Kalimantan Barat' },
  { latitude: 1.8, longitude: 114.8, province: 'Kalimantan Timur' },
  { latitude: 0.5, longitude: 116.2, province: 'Kalimantan Timur' },
  { latitude: 3.1, longitude: 116.5, province: 'Kalimantan Utara' },
  { latitude: -2.3, longitude: 115.2, province: 'Kalimantan Selatan' },
  { latitude: -1.4, longitude: 121.0, province: 'Sulawesi Tengah' },
  { latitude: -3.4, longitude: 120.4, province: 'Sulawesi Selatan' },
  { latitude: -4.2, longitude: 122.1, province: 'Sulawesi Tenggara' },
  { latitude: 0.9, longitude: 124.2, province: 'Sulawesi Utara' },
  { latitude: 1.2, longitude: 127.8, province: 'Maluku Utara' },
  { latitude: -3.2, longitude: 129.2, province: 'Maluku' },
  { latitude: -5.5, longitude: 132.8, province: 'Maluku' },
  { latitude: -8.6, longitude: 120.5, province: 'Nusa Tenggara Timur' },
  { latitude: -9.6, longitude: 124.2, province: 'Nusa Tenggara Timur' },
  { latitude: -1.8, longitude: 133.5, province: 'Papua Barat' },
  { latitude: -3.5, longitude: 136.5, province: 'Papua Tengah' },
  { latitude: -4.2, longitude: 139.2, province: 'Papua Pegunungan' },
  { latitude: -2.6, longitude: 139.0, province: 'Papua' },
  { latitude: -6.8, longitude: 139.5, province: 'Papua Selatan' },
];

/**
 * Validates whether the given input is a valid geographic bounding box.
 */
export function validateBounds(b: unknown): { valid: boolean; error?: string } {
  if (!b || typeof b !== 'object') {
    return { valid: false, error: 'Bounds harus berupa objek' };
  }

  const raw = b as Record<string, unknown>;
  const south = Number(raw.south);
  const west = Number(raw.west);
  const north = Number(raw.north);
  const east = Number(raw.east);

  if (
    Number.isNaN(south) ||
    Number.isNaN(west) ||
    Number.isNaN(north) ||
    Number.isNaN(east)
  ) {
    return { valid: false, error: 'Koordinat bounds tidak boleh NaN' };
  }

  if (south < -90 || south > 90 || north < -90 || north > 90) {
    return { valid: false, error: 'Lintang harus berada di antara -90 dan 90 derajat' };
  }

  if (west < -180 || west > 180 || east < -180 || east > 180) {
    return { valid: false, error: 'Bujur harus berada di antara -180 dan 180 derajat' };
  }

  if (south > north) {
    return { valid: false, error: 'Batas selatan (south) tidak boleh lebih besar dari batas utara (north)' };
  }

  if (west > east) {
    return { valid: false, error: 'Batas barat (west) tidak boleh lebih besar dari batas timur (east)' };
  }

  return { valid: true };
}

/**
 * Clamps coordinates of bounds into valid standard ranges [-90, 90] and [-180, 180].
 */
export function normalizeBounds(b: Bounds): Bounds {
  return {
    south: Math.max(-90, Math.min(90, b.south)),
    north: Math.max(-90, Math.min(90, b.north)),
    west: Math.max(-180, Math.min(180, b.west)),
    east: Math.max(-180, Math.min(180, b.east)),
  };
}

/**
 * Rounds bounds coordinates to 0.25-degree increments to share cache for minor pan/zoom displacements.
 */
export function boundsCacheKey(b: Bounds): string {
  const r25 = (n: number) => (Math.round(n * 4) / 4).toFixed(2);
  return `bounds:${r25(b.south)},${r25(b.west)},${r25(b.north)},${r25(b.east)}`;
}

/**
 * Selects regions inside the bounding box, prioritizing province capitals first,
 * then sorted by priority ascending, capped at max items.
 */
export function selectRegionsInBounds(
  regions: Region[],
  b: Bounds,
  max: number = 120
): Region[] {
  const inBounds = regions.filter(
    (r) =>
      r.latitude >= b.south &&
      r.latitude <= b.north &&
      r.longitude >= b.west &&
      r.longitude <= b.east
  );

  inBounds.sort((a, b) => {
    if (a.isProvinceCapital !== b.isProvinceCapital) {
      return a.isProvinceCapital ? -1 : 1;
    }
    return a.priority - b.priority;
  });

  return inBounds.slice(0, max);
}

/**
 * Combines named regions inside bounds with an evenly distributed spatial grid so
 * full-area scans cover entire islands and provinces without large blank gaps.
 */
export function buildDenseScanPoints(
  regions: Region[],
  b: Bounds,
  maxPoints: number = 120
): Region[] {
  const baseRegions = selectRegionsInBounds(regions, b, maxPoints);
  if (baseRegions.length >= maxPoints) {
    return baseRegions;
  }

  const latSpan = Math.max(0.1, b.north - b.south);
  const lonSpan = Math.max(0.1, b.east - b.west);

  // Estimate visible dimensions in km to space fill points evenly
  const centerLat = (b.south + b.north) / 2;
  const heightKm = latSpan * 111;
  const widthKm = lonSpan * 111 * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  const areaKm2 = Math.max(100, heightKm * widthKm);

  const overlapsIndonesia =
    b.south <= 6.5 && b.north >= -11.5 && b.west <= 141.5 && b.east >= 94.5;

  const remainingBudget = maxPoints - baseRegions.length;
  // Indonesia's archipelago spans ~35% land inside large bounding boxes; scale spacing so inland islands fill densely
  const effectiveAreaKm2 = overlapsIndonesia && latSpan > 8 ? areaKm2 * 0.32 : areaKm2;
  const minSpacingKm = Math.max(
    20,
    Math.sqrt(effectiveAreaKm2 / Math.max(16, remainingBudget * 1.6)) * 0.65
  );

  const cols = Math.min(24, Math.max(5, Math.ceil(Math.sqrt((maxPoints * 2.2 * widthKm) / heightKm))));
  const rows = Math.min(16, Math.max(5, Math.ceil((maxPoints * 2.2) / cols)));

  const anchors = [
    ...regions.map((r) => ({ latitude: r.latitude, longitude: r.longitude, province: r.province })),
    ...EXTRA_LAND_ANCHORS,
  ];

  const selected: Region[] = [...baseRegions];

  for (let row = 0; row < rows && selected.length < maxPoints; row++) {
    const lat = Number((b.south + ((row + 0.5) / rows) * latSpan).toFixed(2));
    for (let col = 0; col < cols && selected.length < maxPoints; col++) {
      const lon = Number((b.west + ((col + 0.5) / cols) * lonSpan).toFixed(2));

      // Keep Indonesia scans anchored to archipelago landmasses (within 190 km)
      let nearestAnchor = anchors[0];
      let minAnchorDist = Infinity;
      for (const a of anchors) {
        const d = haversineDistanceKm(
          { latitude: lat, longitude: lon },
          { latitude: a.latitude, longitude: a.longitude }
        );
        if (d < minAnchorDist) {
          minAnchorDist = d;
          nearestAnchor = a;
        }
      }

      if (overlapsIndonesia && minAnchorDist > 190) {
        continue;
      }

      // Skip if an existing city or grid point is already nearby
      let tooClose = false;
      for (const pt of selected) {
        const d = haversineDistanceKm(
          { latitude: lat, longitude: lon },
          { latitude: pt.latitude, longitude: pt.longitude }
        );
        if (d < minSpacingKm) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const provinceLabel = overlapsIndonesia ? nearestAnchor.province : 'Area Terpantau';
      selected.push({
        id: `grid:${lat.toFixed(2)},${lon.toFixed(2)}`,
        name: `Zona (${lat.toFixed(2)}, ${lon.toFixed(2)})`,
        province: provinceLabel,
        type: 'kota',
        isProvinceCapital: false,
        latitude: lat,
        longitude: lon,
        priority: 99,
      });
    }
  }

  return selected.slice(0, maxPoints);
}
