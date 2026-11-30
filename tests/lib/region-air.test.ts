import { describe, expect, it, vi } from 'vitest';
import { INDONESIA_REGIONS } from '../../src/data/indonesia-regions';
import { createSpatialRepository } from '../../src/lib/db';
import { fetchAirQualityForRegions } from '../../src/lib/region-air';

const makeAirFetch = () =>
  vi.fn(async (url: string | URL) => {
    const u = new URL(url.toString());
    const lats = u.searchParams.get('latitude')!.split(',');
    const payload = lats.map(() => ({
      current: { pm2_5: 28.5, pm10: 52, carbon_monoxide: 380, nitrogen_dioxide: 21, ozone: 46, european_aqi: 70 },
    }));
    return new Response(JSON.stringify(payload.length === 1 ? payload[0] : payload), { status: 200 });
  });

const regions = INDONESIA_REGIONS.slice(0, 5);

describe('pengambilan data udara per daerah', () => {
  it('mengambil dalam satu panggilan lalu memakai cache pada pemindaian kedua', async () => {
    const repo = createSpatialRepository(':memory:');
    const mockFetch = makeAirFetch();
    const first = await fetchAirQualityForRegions(regions, repo, mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(first.results).toHaveLength(5);
    expect(first.results.every((r) => r.status === 'ok' && r.assessment !== null)).toBe(true);
    expect(first.cacheMissCount).toBe(5);

    const second = await fetchAirQualityForRegions(regions, repo, mockFetch as unknown as typeof fetch);
    expect(second.cacheHitCount).toBe(5);
    expect(second.cacheMissCount).toBe(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('memecah 120 daerah menjadi 3 panggilan', async () => {
    const repo = createSpatialRepository(':memory:');
    const mockFetch = makeAirFetch();
    const many = Array.from({ length: 120 }, (_, i) => ({
      ...INDONESIA_REGIONS[0],
      id: `x${i}`,
      latitude: -6 - i * 0.01,
      longitude: 106 + i * 0.01,
    }));
    await fetchAirQualityForRegions(many, repo, mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it('tanpa cache dan API gagal: status unavailable, tanpa data simulasi, tanpa melempar', async () => {
    const repo = createSpatialRepository(':memory:');
    const down = vi.fn(async () => {
      throw new Error('network down');
    });
    const { results } = await fetchAirQualityForRegions(regions, repo, down as unknown as typeof fetch);
    expect(results.every((r) => r.status === 'unavailable' && r.assessment === null)).toBe(true);
  });

  it('API gagal tetapi ada cache kedaluwarsa: status stale', async () => {
    const repo = createSpatialRepository(':memory:');
    const region = regions[0];
    repo.upsertCache({
      geohash: `region:${region.id}`,
      centerLat: region.latitude,
      centerLon: region.longitude,
      pollutants: { pm25: 20, pm10: 30, co: 300, no2: 10, o3: 40 },
      usAqi: 68,
      euAqi: 40,
      dominantPollutant: 'pm25',
      aqiCategory: 'Sedang',
      hourlyTrend: [],
      providerSource: 'open-meteo',
      fetchedAt: Date.now() - 2_000_000,
      expiresAt: Date.now() - 1_100_000,
    });
    const down = vi.fn(async () => {
      throw new Error('network down');
    });
    const { results } = await fetchAirQualityForRegions([region], repo, down as unknown as typeof fetch);
    expect(results[0].status).toBe('stale');
    expect(results[0].assessment).not.toBeNull();
  });

  it('dua pemindaian bersamaan untuk daerah yang sama berbagi satu panggilan eksternal', async () => {
    const repo = createSpatialRepository(':memory:');
    const mockFetch = makeAirFetch();
    await Promise.all([
      fetchAirQualityForRegions(regions, repo, mockFetch as unknown as typeof fetch),
      fetchAirQualityForRegions(regions, repo, mockFetch as unknown as typeof fetch),
    ]);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
