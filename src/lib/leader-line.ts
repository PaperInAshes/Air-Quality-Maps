export interface LeaderCircle {
  cx: number;
  cy: number;
  r: number;
}

export interface LeaderPoint {
  x: number;
  y: number;
}

export interface LeaderSegment {
  start: LeaderPoint;
  end: LeaderPoint;
}

/**
 * Computes a 1px leader line from the edge of the AQI callout circle to the target screen coordinate.
 * Returns null if target is inside/on the circle or any coordinate is non-finite.
 */
export function computeLeaderLine(
  circle: LeaderCircle,
  target: LeaderPoint
): LeaderSegment | null {
  if (
    !Number.isFinite(circle.cx) ||
    !Number.isFinite(circle.cy) ||
    !Number.isFinite(circle.r) ||
    circle.r <= 0 ||
    !Number.isFinite(target.x) ||
    !Number.isFinite(target.y)
  ) {
    return null;
  }

  const dx = target.x - circle.cx;
  const dy = target.y - circle.cy;
  const dist = Math.hypot(dx, dy);

  if (dist <= circle.r) {
    return null;
  }

  const ux = dx / dist;
  const uy = dy / dist;

  return {
    start: {
      x: circle.cx + circle.r * ux,
      y: circle.cy + circle.r * uy,
    },
    end: {
      x: target.x,
      y: target.y,
    },
  };
}
