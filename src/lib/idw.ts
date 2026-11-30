import { haversineDistanceKm } from './geodesy';

export interface IdwSamplePoint {
  x: number;
  y: number;
  val: number;
}

export interface BoundingBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Calculates IDW interpolated value at a target coordinate (x, y) using power = 2.
 * If maxDistanceKm is provided, returns null if the target point is further than maxDistanceKm
 * from all sample points.
 */
export function interpolateIdwPoint(
  samples: IdwSamplePoint[],
  target: { x: number; y: number },
  power: number = 2,
  maxDistanceKm?: number
): number | null {
  if (samples.length === 0) return 0;

  if (maxDistanceKm !== undefined && maxDistanceKm > 0) {
    let minDistance = Infinity;
    for (const s of samples) {
      const d = haversineDistanceKm(
        { latitude: target.y, longitude: target.x },
        { latitude: s.y, longitude: s.x }
      );
      if (d < minDistance) {
        minDistance = d;
      }
    }

    if (minDistance > maxDistanceKm) {
      return null;
    }
  }

  let numerator = 0;
  let denominator = 0;

  for (const s of samples) {
    const dx = target.x - s.x;
    const dy = target.y - s.y;
    const distSq = dx * dx + dy * dy;

    if (distSq < 1e-12) {
      return s.val;
    }

    const weight = 1 / Math.pow(distSq, power / 2);
    numerator += weight * s.val;
    denominator += weight;
  }

  if (denominator === 0) return 0;
  return numerator / denominator;
}

/**
 * Interpolates IDW values onto a regular 2D grid of size (cols x rows) within bounding box.
 * Points exceeding maxDistanceKm are set to NaN.
 */
export function interpolateIdwGrid(
  samples: IdwSamplePoint[],
  cols: number,
  rows: number,
  bounds: BoundingBox,
  power: number = 2,
  maxDistanceKm?: number
): Float32Array {
  const result = new Float32Array(cols * rows);
  const dx = cols > 1 ? (bounds.maxX - bounds.minX) / (cols - 1) : 0;
  const dy = rows > 1 ? (bounds.maxY - bounds.minY) / (rows - 1) : 0;

  for (let r = 0; r < rows; r++) {
    const y = bounds.minY + r * dy;
    for (let c = 0; c < cols; c++) {
      const x = bounds.minX + c * dx;
      const ptVal = interpolateIdwPoint(samples, { x, y }, power, maxDistanceKm);
      result[r * cols + c] = ptVal === null ? Number.NaN : ptVal;
    }
  }

  return result;
}
