import { describe, expect, it, vi } from 'vitest';
import { INDONESIA_REGIONS } from '../../src/data/indonesia-regions';
import { searchNominatim, searchRegionsLocal } from '../../src/lib/region-search';

describe('pencarian provinsi & wilayah', () => {
  it('mencari berdasarkan nama provinsi dan memprioritaskan ibu kota provinsi', () => {
    const results = searchRegionsLocal('Jawa Barat', INDONESIA_REGIONS);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].label).toBe('Bandung, Jawa Barat');
    expect(results[0].kind).toBe('provinsi');
  });

  it('mencari berdasarkan nama kota', () => {
    const results = searchRegionsLocal('yogyakarta', INDONESIA_REGIONS);
    expect(results.some((r) => r.label.includes('Yogyakarta'))).toBe(true);
  });

  it('query kosong mengembalikan daftar ibu kota provinsi prioritas', () => {
    const results = searchRegionsLocal('', INDONESIA_REGIONS, 6);
    expect(results).toHaveLength(6);
    expect(results.every((r) => r.kind === 'provinsi')).toBe(true);
  });

  it('searchNominatim memetakan hasil geocoding dan aman saat fetch gagal', async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify([
          {
            place_id: 123,
            display_name: 'Sleman, Daerah Istimewa Yogyakarta, Indonesia',
            lat: '-7.7167',
            lon: '110.3556',
            address: { county: 'Sleman', state: 'Daerah Istimewa Yogyakarta' },
          },
        ]),
        { status: 200 }
      )
    );
    const ok = await searchNominatim('Sleman', undefined, mockFetch as unknown as typeof fetch);
    expect(ok).toHaveLength(1);
    expect(ok[0]).toMatchObject({
      label: 'Sleman, Daerah Istimewa Yogyakarta',
      kind: 'nominatim',
      latitude: -7.7167,
      longitude: 110.3556,
    });

    const failing = vi.fn(async () => {
      throw new Error('offline');
    });
    const empty = await searchNominatim('Sleman', undefined, failing as unknown as typeof fetch);
    expect(empty).toEqual([]);
  });
});
