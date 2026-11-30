import { Region } from '../data/indonesia-regions';
import { AqiAssessment, RawPollutants } from '../types/geospatial';
import { calculateAqiAssessment } from './aqi-calculator';
import { CachedGeohashRecord, createSpatialRepository } from './db';
import { ensureIpv4FastFetch } from './net-fetch';

export interface RegionAirResult {
  region: Region;
  status: 'ok' | 'stale' | 'unavailable';
  assessment: AqiAssessment | null;
  fetchedAt: number | null;
  cacheStatus: 'HIT' | 'MISS' | 'STALE' | 'NONE';
}

const CHUNK_SIZE = 50;
const TIMEOUT_MS = 15000;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

// In-flight deduplication map for concurrent identical queries
const inFlightRequests = new Map<string, Promise<Map<string, RawPollutants & { european_aqi?: number }>>>();

/**
 * Fetches air quality data for multiple regions using Open-Meteo Air Quality API.
 * Uses SQLite cache ('region:<id>' key, 15m TTL), supports stale cache on failure,
 * deduplicates concurrent identical queries, chunks requests by 50, and never uses simulated data.
 */
export async function fetchAirQualityForRegions(
  regions: Region[],
  repo: ReturnType<typeof createSpatialRepository>,
  fetchImpl: typeof fetch = fetch
): Promise<{
  results: RegionAirResult[];
  cacheHitCount: number;
  cacheMissCount: number;
  fetchedCount: number;
}> {
  if (regions.length === 0) {
    return { results: [], cacheHitCount: 0, cacheMissCount: 0, fetchedCount: 0 };
  }

  const now = Date.now();
  const keys = regions.map((r) => `region:${r.id}`);
  const validCaches = repo.getValidCaches(keys, now);

  const missingRegions: Region[] = [];
  const resultsMap = new Map<string, RegionAirResult>();
  let cacheHitCount = 0;

  for (const r of regions) {
    const key = `region:${r.id}`;
    const cached = validCaches.get(key);

    if (cached) {
      cacheHitCount++;
      const assessment = calculateAqiAssessment(cached.pollutants);
      resultsMap.set(r.id, {
        region: r,
        status: 'ok',
        assessment: {
          ...assessment,
          euAqi: cached.euAqi,
          dominantPollutant: cached.dominantPollutant as AqiAssessment['dominantPollutant'],
        },
        fetchedAt: cached.fetchedAt,
        cacheStatus: 'HIT',
      });
    } else {
      missingRegions.push(r);
    }
  }

  const cacheMissCount = missingRegions.length;
  let fetchedCount = 0;

  if (missingRegions.length > 0) {
    // In-flight deduplication key
    const inFlightKey = missingRegions
      .map((r) => r.id)
      .sort()
      .join('|');

    let fetchPromise = inFlightRequests.get(inFlightKey);

    if (!fetchPromise) {
      fetchPromise = (async () => {
        const fetchedMap = new Map<string, RawPollutants & { european_aqi?: number }>();
        const chunks: Region[][] = [];
        for (let i = 0; i < missingRegions.length; i += CHUNK_SIZE) {
          chunks.push(missingRegions.slice(i, i + CHUNK_SIZE));
        }

        const fetchChunk = async (chunk: Region[]) => {
          const lats = chunk.map((c) => c.latitude.toFixed(6)).join(',');
          const lons = chunk.map((c) => c.longitude.toFixed(6)).join(',');

          const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lats}&longitude=${lons}&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,european_aqi`;

          ensureIpv4FastFetch();
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

          try {
            const res = await fetchImpl(url, { signal: controller.signal });
            clearTimeout(timeoutId);

            if (!res.ok) return;

            const json = await res.json();
            const rawItems = Array.isArray(json) ? json : [json];

            chunk.forEach((r, idx) => {
              const item = rawItems[idx];
              if (item && item.current) {
                fetchedMap.set(r.id, {
                  pm25: Number(item.current.pm2_5 ?? 0),
                  pm10: Number(item.current.pm10 ?? 0),
                  co: Number(item.current.carbon_monoxide ?? 0),
                  no2: Number(item.current.nitrogen_dioxide ?? 0),
                  o3: Number(item.current.ozone ?? 0),
                  european_aqi: item.current.european_aqi !== undefined ? Number(item.current.european_aqi) : undefined,
                });
              }
            });
          } catch {
            clearTimeout(timeoutId);
            // Failed network request for this chunk
          }
        };

        const queue = [...chunks];
        const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
          while (queue.length > 0) {
            const next = queue.shift();
            if (next) await fetchChunk(next);
          }
        });

        await Promise.all(workers);
        return fetchedMap;
      })();

      inFlightRequests.set(inFlightKey, fetchPromise);
      fetchPromise.finally(() => {
        inFlightRequests.delete(inFlightKey);
      });
    }

    const fetchedData = await fetchPromise;

    for (const r of missingRegions) {
      const data = fetchedData.get(r.id);

      if (data) {
        fetchedCount++;
        const assessment = calculateAqiAssessment(data);
        const record: CachedGeohashRecord = {
          geohash: `region:${r.id}`,
          centerLat: r.latitude,
          centerLon: r.longitude,
          pollutants: {
            pm25: data.pm25,
            pm10: data.pm10,
            co: data.co,
            no2: data.no2,
            o3: data.o3,
          },
          usAqi: assessment.usAqi,
          euAqi: data.european_aqi ?? null,
          dominantPollutant: assessment.dominantPollutant,
          aqiCategory: assessment.category,
          hourlyTrend: [],
          providerSource: 'open-meteo',
          fetchedAt: now,
          expiresAt: now + CACHE_TTL_MS,
        };

        repo.upsertCache(record);

        resultsMap.set(r.id, {
          region: r,
          status: 'ok',
          assessment: {
            ...assessment,
            euAqi: data.european_aqi ?? null,
          },
          fetchedAt: now,
          cacheStatus: 'MISS',
        });
      } else {
        // Check for stale cache
        const stale = repo.getStaleCache(`region:${r.id}`);
        if (stale) {
          const assessment = calculateAqiAssessment(stale.pollutants);
          resultsMap.set(r.id, {
            region: r,
            status: 'stale',
            assessment: {
              ...assessment,
              euAqi: stale.euAqi,
              dominantPollutant: stale.dominantPollutant as AqiAssessment['dominantPollutant'],
            },
            fetchedAt: stale.fetchedAt,
            cacheStatus: 'STALE',
          });
        } else {
          // No cache, API failed -> unavailable (NO simulated data)
          resultsMap.set(r.id, {
            region: r,
            status: 'unavailable',
            assessment: null,
            fetchedAt: null,
            cacheStatus: 'NONE',
          });
        }
      }
    }
  }

  const results = regions.map((r) => resultsMap.get(r.id)!);
  return {
    results,
    cacheHitCount,
    cacheMissCount,
    fetchedCount,
  };
}
