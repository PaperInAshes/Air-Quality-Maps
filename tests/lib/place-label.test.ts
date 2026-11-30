import { describe, expect, it } from 'vitest';
import { INDONESIA_REGIONS } from '../../src/data/indonesia-regions';
import { nearestPlaceLabel } from '../../src/lib/place-label';

const base = INDONESIA_REGIONS[0];

describe('label tempat terdekat', () => {
  it('mengembalikan nama daerah terdekat untuk koordinat Yogyakarta', () => {
    expect(nearestPlaceLabel({ latitude: -7.8027, longitude: 110.3832 }, INDONESIA_REGIONS)).toMatch(/Yogyakarta/);
  });

  it('mengembalikan null bila lebih jauh dari 100 km dari semua daerah', () => {
    expect(nearestPlaceLabel({ latitude: -20, longitude: 90 }, INDONESIA_REGIONS)).toBeNull();
  });

  it('memakai format "Nama, Provinsi" dan tidak menggandakan bila nama = provinsi', () => {
    const a = { ...base, id: 'a', name: 'Jakarta', province: 'DKI Jakarta', latitude: -6.2, longitude: 106.8 };
    const b = { ...base, id: 'b', name: 'DKI Jakarta', province: 'DKI Jakarta', latitude: -6.2, longitude: 106.8 };
    expect(nearestPlaceLabel({ latitude: -6.2, longitude: 106.8 }, [a])).toBe('Jakarta, DKI Jakarta');
    expect(nearestPlaceLabel({ latitude: -6.2, longitude: 106.8 }, [b])).toBe('DKI Jakarta');
  });
});
