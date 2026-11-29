import { describe, expect, it, vi } from 'vitest';
import { createSpatialRepository } from '../../src/lib/db';
import { generateRadialGrid } from '../../src/lib/geodesy';
import { fetchAirQualityForPoints } from '../../src/lib/open-meteo-client';

describe('Open-Meteo batch adapter with Geohash deduplication', () => {
  it('deduplicates shared Geohashes at 1km radius and caches responses (A2)', async () => {
    const repo = createSpatialRepository(':memory:');
    const grid = generateRadialGrid({ latitude: -6.2, longitude: 106.816666 }, 1);
    const uniqueGeohashes = new Set(grid.map((p) => p.geohash)).size;

    const mockFetch = vi.fn(async (url: string | URL) => {
      const u = new URL(url.toString());
      const lats = u.searchParams.get('latitude')!.split(',');
      const payload = lats.map(() => ({
        current: {
          pm2_5: 28.5,
          pm10: 52.0,
          carbon_monoxide: 380.0,
          nitrogen_dioxide: 21.0,
          ozone: 46.0,
          european_aqi: 42,
        },
        hourly: {
          time: ['2026-11-29T10:00', '2026-11-29T11:00'],
          pm2_5: [26.0, null],
          pm10: [48.0, 52.0],
          ozone: [42.0, 46.0],
        },
      }));
      return new Response(JSON.stringify(payload.length === 1 ? payload[0] : payload), {
        status: 200,
      });
    });

    const firstScan = await fetchAirQualityForPoints(grid, repo, mockFetch as unknown as typeof fetch);
    expect(firstScan.scoredPoints).toHaveLength(17);
    expect(firstScan.cacheMissCount).toBe(17);
    expect(firstScan.cacheHitCount).toBe(0);
    expect(firstScan.fetchedGeohashCount).toBe(uniqueGeohashes);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Second scan within 15 minutes must be 100% cache hit with zero external HTTP calls
    const secondScan = await fetchAirQualityForPoints(grid, repo, mockFetch as unknown as typeof fetch);
    expect(secondScan.cacheHitCount).toBe(17);
    expect(secondScan.cacheMissCount).toBe(0);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('sanitizes null hourly values to the last valid reading without producing NaN (B2)', async () => {
    const repo = createSpatialRepository(':memory:');
    const grid = generateRadialGrid({ latitude: -6.2, longitude: 106.816666 }, 3);

    const mockFetch = vi.fn(async () => {
      const payload = {
        current: {
          pm2_5: 30.0,
          pm10: 50.0,
          carbon_monoxide: 400.0,
          nitrogen_dioxide: 20.0,
          ozone: 50.0,
          european_aqi: 40,
        },
        hourly: {
          time: ['2026-11-29T08:00', '2026-11-29T09:00', '2026-11-29T10:00'],
          pm2_5: [25.0, 28.0, null],
          pm10: [45.0, null, 50.0],
          ozone: [null, 40.0, null],
        },
      };
      return new Response(JSON.stringify(Array(17).fill(payload)), { status: 200 });
    });

    const res = await fetchAirQualityForPoints(grid, repo, mockFetch as unknown as typeof fetch);
    expect(res.hourlyTrend.length).toBeGreaterThan(0);
    for (const h of res.hourlyTrend) {
      expect(Number.isNaN(h.pm25)).toBe(false);
      expect(Number.isNaN(h.pm10)).toBe(false);
      expect(Number.isNaN(h.o3)).toBe(false);
      expect(Number.isNaN(h.usAqi)).toBe(false);
    }
  });

  it('falls back to stale cache or synthetic-fallback on fetch error or timeout (B3)', async () => {
    const repo = createSpatialRepository(':memory:');
    const grid = generateRadialGrid({ latitude: -6.2, longitude: 106.816666 }, 1);

    // Error fetch without existing cache -> falls back to synthetic-fallback
    const mockFailingFetch = vi.fn(async () => {
      throw new Error('Network timeout');
    });

    const resFallback = await fetchAirQualityForPoints(
      grid,
      repo,
      mockFailingFetch as unknown as typeof fetch
    );
    expect(resFallback.scoredPoints).toHaveLength(17);
    expect(resFallback.isFallbackData).toBe(true);
    expect(resFallback.scoredPoints[0].usAqi).toBeGreaterThan(0);

    // Pre-populate stale cache for one geohash
    const centerGh = grid[0].geohash;
    repo.upsertCache({
      geohash: centerGh,
      centerLat: grid[0].latitude,
      centerLon: grid[0].longitude,
      pollutants: { pm25: 33, pm10: 55, co: 300, no2: 20, o3: 40 },
      usAqi: 95,
      euAqi: 45,
      dominantPollutant: 'pm25',
      aqiCategory: 'Sedang',
      hourlyTrend: [],
      providerSource: 'open-meteo',
      fetchedAt: 1000,
      expiresAt: 2000, // expired
    });

    const resWithStale = await fetchAirQualityForPoints(
      grid,
      repo,
      mockFailingFetch as unknown as typeof fetch
    );
    const centerPoint = resWithStale.scoredPoints.find((p) => p.pointId === 'center');
    expect(centerPoint?.usAqi).toBe(95);
  });
});
