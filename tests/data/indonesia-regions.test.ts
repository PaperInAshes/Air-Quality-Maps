import { describe, expect, it } from 'vitest';
import { EXPECTED_PROVINCE_COUNT, INDONESIA_REGIONS } from '../../src/data/indonesia-regions';

describe('dataset daerah Indonesia', () => {
  it('id unik dan koordinat berada di kotak batas Indonesia', () => {
    const ids = new Set(INDONESIA_REGIONS.map((r) => r.id));
    expect(ids.size).toBe(INDONESIA_REGIONS.length);
    for (const r of INDONESIA_REGIONS) {
      expect(r.latitude).toBeGreaterThan(-11.1);
      expect(r.latitude).toBeLessThan(6.1);
      expect(r.longitude).toBeGreaterThan(94.9);
      expect(r.longitude).toBeLessThan(141.1);
      expect(r.name.length).toBeGreaterThan(0);
      expect(r.province.length).toBeGreaterThan(0);
    }
  });

  it('setiap provinsi punya tepat satu ibu kota provinsi', () => {
    const capitals = INDONESIA_REGIONS.filter((r) => r.isProvinceCapital);
    expect(capitals).toHaveLength(EXPECTED_PROVINCE_COUNT);
    expect(new Set(capitals.map((r) => r.province)).size).toBe(EXPECTED_PROVINCE_COUNT);
  });

  it('jumlah total titik antara 38 dan 120 dan memuat provinsi kunci', () => {
    expect(INDONESIA_REGIONS.length).toBeGreaterThanOrEqual(EXPECTED_PROVINCE_COUNT);
    expect(INDONESIA_REGIONS.length).toBeLessThanOrEqual(120);
    const provinces = INDONESIA_REGIONS.map((r) => r.province);
    expect(provinces).toEqual(
      expect.arrayContaining(['DKI Jakarta', 'DI Yogyakarta', 'Jawa Barat', 'Jawa Tengah', 'Jawa Timur', 'Sumatera Utara'])
    );
  });
});
