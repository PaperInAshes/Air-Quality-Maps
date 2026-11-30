import { describe, expect, it } from 'vitest';
import { interpolateIdwGrid, interpolateIdwPoint } from '../../src/lib/idw';

describe('IDW (Inverse Distance Weighting) spatial interpolation', () => {
  const samples = [
    { x: 0, y: 0, val: 50 },
    { x: 10, y: 0, val: 100 },
  ];

  it('evaluates exactly to sample value at sample location', () => {
    const valAtP1 = interpolateIdwPoint(samples, { x: 0, y: 0 });
    expect(valAtP1).toBeCloseTo(50, 4);

    const valAtP2 = interpolateIdwPoint(samples, { x: 10, y: 0 });
    expect(valAtP2).toBeCloseTo(100, 4);
  });

  it('interpolates value between two points strictly within range without NaN', () => {
    const mid = interpolateIdwPoint(samples, { x: 5, y: 0 });
    expect(mid).toBeGreaterThan(50);
    expect(mid).toBeLessThan(100);
    expect(mid).toBeCloseTo(75, 1);
    expect(Number.isNaN(mid)).toBe(false);
  });

  it('interpolates a 2D pixel grid without NaN values', () => {
    const multiSamples = [
      { x: 106.81, y: -6.20, val: 80 },
      { x: 106.82, y: -6.20, val: 120 },
      { x: 106.81, y: -6.19, val: 95 },
      { x: 106.82, y: -6.19, val: 60 },
    ];

    const grid = interpolateIdwGrid(multiSamples, 10, 10, {
      minX: 106.81,
      maxX: 106.82,
      minY: -6.20,
      maxY: -6.19,
    });

    expect(grid).toHaveLength(100);
    for (const val of grid) {
      expect(Number.isNaN(val)).toBe(false);
      expect(val).toBeGreaterThanOrEqual(60);
      expect(val).toBeLessThanOrEqual(120);
    }
  });

  it('dengan opsi maxDistanceKm, titik di luar batas jarak mengembalikan null, titik di dalam batas bernilai valid', () => {
    const jakartaSample = [{ x: 106.8272, y: -6.1754, val: 80 }];
    // Titik dekat (~1.6 km)
    const nearVal = interpolateIdwPoint(
      jakartaSample,
      { x: 106.8272, y: -6.19 },
      2,
      10
    );
    expect(nearVal).not.toBeNull();
    expect(nearVal).toBeCloseTo(80, 1);

    // Titik jauh (~120 km)
    const farVal = interpolateIdwPoint(
      jakartaSample,
      { x: 107.6188, y: -6.9025 },
      2,
      50
    );
    expect(farVal).toBeNull();
  });
});
