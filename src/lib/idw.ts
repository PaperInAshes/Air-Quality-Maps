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
 */
export function interpolateIdwPoint(
  samples: IdwSamplePoint[],
  target: { x: number; y: number },
  power: number = 2
): number {
  if (samples.length === 0) return 0;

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
 */
export function interpolateIdwGrid(
  samples: IdwSamplePoint[],
  cols: number,
  rows: number,
  bounds: BoundingBox,
  power: number = 2
): Float32Array {
  const result = new Float32Array(cols * rows);
  const dx = cols > 1 ? (bounds.maxX - bounds.minX) / (cols - 1) : 0;
  const dy = rows > 1 ? (bounds.maxY - bounds.minY) / (rows - 1) : 0;

  for (let r = 0; r < rows; r++) {
    const y = bounds.minY + r * dy;
    for (let c = 0; c < cols; c++) {
      const x = bounds.minX + c * dx;
      result[r * cols + c] = interpolateIdwPoint(samples, { x, y }, power);
    }
  }

  return result;
}
