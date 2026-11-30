import { Region } from '../data/indonesia-regions';

export interface Bounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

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
