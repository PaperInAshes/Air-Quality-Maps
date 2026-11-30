import { describe, expect, it } from 'vitest';
import { INDONESIA_REGIONS } from '../../src/data/indonesia-regions';
import {
  boundsCacheKey,
  buildDenseScanPoints,
  normalizeBounds,
  selectRegionsInBounds,
  validateBounds,
} from '../../src/lib/region-scan';

const jawa = { south: -9, west: 105, north: -5.5, east: 115 };
const wholeIndonesia = { south: -11, west: 95, north: 6, east: 141 };

describe('validasi dan seleksi bounds', () => {
  it('menerima bounds valid', () => {
    expect(validateBounds(jawa).valid).toBe(true);
  });

  it('menolak bounds di luar rentang, terbalik, atau NaN', () => {
    expect(validateBounds({ ...jawa, south: -95 }).valid).toBe(false);
    expect(validateBounds({ ...jawa, west: -200 }).valid).toBe(false);
    expect(validateBounds({ south: -5, west: 105, north: -9, east: 115 }).valid).toBe(false);
    expect(validateBounds({ ...jawa, east: Number.NaN }).valid).toBe(false);
    expect(validateBounds(null).valid).toBe(false);
  });

  it('normalizeBounds meng-clamp ke rentang valid', () => {
    expect(normalizeBounds({ south: -95, west: -200, north: 95, east: 200 })).toEqual({
      south: -90, west: -180, north: 90, east: 180,
    });
  });

  it('boundsCacheKey sama untuk geseran kecil (pembulatan 0.25 derajat)', () => {
    expect(boundsCacheKey({ south: -9.01, west: 105.02, north: -5.5, east: 115.01 })).toBe(
      boundsCacheKey({ south: -9.05, west: 105.0, north: -5.52, east: 115.0 })
    );
  });

  it('memilih hanya daerah di dalam bounds', () => {
    const picked = selectRegionsInBounds(INDONESIA_REGIONS, jawa, 120);
    expect(picked.length).toBeGreaterThan(0);
    for (const r of picked) {
      expect(r.latitude).toBeGreaterThanOrEqual(jawa.south);
      expect(r.latitude).toBeLessThanOrEqual(jawa.north);
      expect(r.longitude).toBeGreaterThanOrEqual(jawa.west);
      expect(r.longitude).toBeLessThanOrEqual(jawa.east);
    }
    expect(picked.some((r) => r.province === 'DI Yogyakarta')).toBe(true);
  });

  it('bila melebihi batas, ibu kota provinsi diprioritaskan', () => {
    const picked = selectRegionsInBounds(INDONESIA_REGIONS, wholeIndonesia, 38);
    expect(picked).toHaveLength(38);
    expect(picked.every((r) => r.isProvinceCapital)).toBe(true);
  });

  it('mengembalikan array kosong bila tidak ada daerah di area (di luar Indonesia)', () => {
    expect(selectRegionsInBounds(INDONESIA_REGIONS, { south: 40, west: -10, north: 55, east: 20 }, 120)).toEqual([]);
  });

  it('buildDenseScanPoints menambah titik grid merata di seluruh bounds hingga batas maksimum', () => {
    const dense = buildDenseScanPoints(INDONESIA_REGIONS, wholeIndonesia, 120);
    expect(dense.length).toBeGreaterThan(INDONESIA_REGIONS.length);
    expect(dense.length).toBeLessThanOrEqual(120);
    for (const pt of dense) {
      expect(pt.latitude).toBeGreaterThanOrEqual(wholeIndonesia.south);
      expect(pt.latitude).toBeLessThanOrEqual(wholeIndonesia.north);
      expect(pt.longitude).toBeGreaterThanOrEqual(wholeIndonesia.west);
      expect(pt.longitude).toBeLessThanOrEqual(wholeIndonesia.east);
    }
  });
});
