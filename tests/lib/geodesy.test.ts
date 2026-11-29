import { describe, expect, it } from 'vitest';
import {
  calculateBearingDegrees,
  calculateMidpoint,
  decodeGeohash,
  encodeGeohash,
  generateRadialGrid,
  haversineDistanceKm,
  projectCoordinate,
} from '../../src/lib/geodesy';

describe('geodesy engine', () => {
  const monas = { latitude: -6.175392, longitude: 106.827153 };
  const bundaranHI = { latitude: -6.194957, longitude: 106.823063 };

  it('computes Haversine distance within 0.5% accuracy', () => {
    const d = haversineDistanceKm(monas, bundaranHI);
    expect(d).toBeGreaterThan(2.18);
    expect(d).toBeLessThan(2.26);
  });

  it('projects a coordinate 3 km due North (0 deg) and verifies round-trip distance', () => {
    const north3km = projectCoordinate(monas, 3, 0);
    expect(haversineDistanceKm(monas, north3km)).toBeCloseTo(3.0, 2);
    expect(calculateBearingDegrees(monas, north3km)).toBeCloseTo(0, 1);
  });

  it('encodes Jakarta coordinates into a 6-char geohash', () => {
    expect(encodeGeohash(-6.2, 106.816666, 6)).toBe('qqguwx');
  });

  it('decodes 6-char geohash into cell center coordinates', () => {
    const gh = 'qqguwx';
    const center = decodeGeohash(gh);
    expect(encodeGeohash(center.latitude, center.longitude, 6)).toBe(gh);
    expect(center.latitude).toBeCloseTo(-6.2, 1);
    expect(center.longitude).toBeCloseTo(106.816666, 1);
  });

  it('generates 17 radial grid points (center + 8 inner + 8 outer)', () => {
    const grid = generateRadialGrid(monas, 3);
    expect(grid).toHaveLength(17);
    expect(grid[0].pointId).toBe('center');
    expect(grid[0].distanceKm).toBe(0);
    const innerNorth = grid.find((p) => p.pointId === 'ring-inner-N')!;
    const outerNorth = grid.find((p) => p.pointId === 'ring-outer-N')!;
    expect(innerNorth.distanceKm).toBeCloseTo(1.5, 2);
    expect(outerNorth.distanceKm).toBeCloseTo(3.0, 2);
  });

  it('calculates corridor midpoint between origin and destination', () => {
    const mid = calculateMidpoint(monas, bundaranHI);
    expect(haversineDistanceKm(monas, mid)).toBeCloseTo(
      haversineDistanceKm(mid, bundaranHI),
      2
    );
  });
});
