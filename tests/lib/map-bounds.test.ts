import { describe, expect, it } from 'vitest';
import { computeMinZoomForViewport, WORLD_MAX_BOUNDS } from '../../src/lib/map-bounds';

describe('batas zoom minimum dan maxBounds peta', () => {
  it('WORLD_MAX_BOUNDS mengunci lintang [-85, 85] dan bujur [-180, 180]', () => {
    expect(WORLD_MAX_BOUNDS).toEqual([
      [-85, -180],
      [85, 180],
    ]);
  });

  it('menghitung minZoom minimal 4 pada layar standar 1080p dan 1440p', () => {
    expect(computeMinZoomForViewport(1920, 1080)).toBe(4);
    expect(computeMinZoomForViewport(2560, 1440)).toBe(4);
    expect(computeMinZoomForViewport(390, 844)).toBe(4);
  });

  it('menaikkan minZoom bila viewport sangat lebar (> 4096px)', () => {
    expect(computeMinZoomForViewport(5120, 2160)).toBe(5);
  });

  it('mengembalikan baseMinZoom untuk dimensi tidak valid', () => {
    expect(computeMinZoomForViewport(0, 1080)).toBe(4);
    expect(computeMinZoomForViewport(Number.NaN, 1080)).toBe(4);
  });
});
