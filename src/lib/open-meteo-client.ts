import {
  AqiAssessment,
  HourlyTrendItem,
  RadialGridPoint,
  RawPollutants,
  ScoredGridPoint,
} from '../types/geospatial';
import { calculateAqiAssessment } from './aqi-calculator';
import { createSpatialRepository } from './db';
import { decodeGeohash } from './geodesy';
import { ensureIpv4FastFetch } from './net-fetch';

interface OpenMeteoItem {
  current?: {
    pm2_5?: number | null;
    pm10?: number | null;
    carbon_monoxide?: number | null;
    nitrogen_dioxide?: number | null;
    ozone?: number | null;
    european_aqi?: number | null;
  };
  hourly?: {
    time?: string[];
    pm2_5?: (number | null)[];
    pm10?: (number | null)[];
    ozone?: (number | null)[];
  };
}

/**
 * Sanitizes null values in time-series hourly trend data and calculates hourly US AQI.
 */
function sanitizeHourlyTrend(hourly?: OpenMeteoItem['hourly']): HourlyTrendItem[] {
  if (!hourly?.time || hourly.time.length === 0) {
    return [];
  }

  const times = hourly.time;
  const pm25Arr = hourly.pm2_5 || [];
  const pm10Arr = hourly.pm10 || [];
  const o3Arr = hourly.ozone || [];

  let lastPm25 = 25.0;
  let lastPm10 = 45.0;
  let lastO3 = 40.0;

  // Find first valid values if available
  const firstValidPm25 = pm25Arr.find((v) => v !== null && v !== undefined && !Number.isNaN(v));
  if (firstValidPm25 !== undefined) lastPm25 = Number(firstValidPm25);

  const firstValidPm10 = pm10Arr.find((v) => v !== null && v !== undefined && !Number.isNaN(v));
  if (firstValidPm10 !== undefined) lastPm10 = Number(firstValidPm10);

  const firstValidO3 = o3Arr.find((v) => v !== null && v !== undefined && !Number.isNaN(v));
  if (firstValidO3 !== undefined) lastO3 = Number(firstValidO3);

  const result: HourlyTrendItem[] = [];

  for (let i = 0; i < times.length; i++) {
    const rawPm25 = pm25Arr[i];
    const rawPm10 = pm10Arr[i];
    const rawO3 = o3Arr[i];

    const pm25 =
      rawPm25 !== null && rawPm25 !== undefined && !Number.isNaN(rawPm25)
        ? (lastPm25 = Number(rawPm25))
        : lastPm25;

    const pm10 =
      rawPm10 !== null && rawPm10 !== undefined && !Number.isNaN(rawPm10)
        ? (lastPm10 = Number(rawPm10))
        : lastPm10;

    const o3 =
      rawO3 !== null && rawO3 !== undefined && !Number.isNaN(rawO3)
        ? (lastO3 = Number(rawO3))
        : lastO3;

    const assessment = calculateAqiAssessment({
      pm25,
      pm10,
      co: 350,
      no2: 20,
      o3,
    });

    result.push({
      time: times[i],
      usAqi: assessment.usAqi,
      pm25: Number(pm25.toFixed(1)),
      pm10: Number(pm10.toFixed(1)),
      o3: Number(o3.toFixed(1)),
    });
  }

  // Slice to 24 hours past + 12 hours forecast around current hour if length > 36
  if (result.length > 36) {
    const now = new Date();
    const currentHourPrefix = now.toISOString().slice(0, 13);
    const currentIndex = result.findIndex((item) => item.time.startsWith(currentHourPrefix));

    if (currentIndex >= 0) {
      const start = Math.max(0, currentIndex - 24);
      const end = Math.min(result.length, currentIndex + 13);
      return result.slice(start, end);
    }
    return result.slice(0, 36);
  }

  return result;
}

/**
 * Creates deterministic synthetic fallback pollutant readings when external API is unreachable.
 */
function createSyntheticFallback(geohash: string, centerLat: number, centerLon: number) {
  let hash = 0;
  for (let i = 0; i < geohash.length; i++) {
    hash = (hash << 5) - hash + geohash.charCodeAt(i);
    hash |= 0;
  }
  const variance = (Math.abs(hash) % 25) - 10;
  const pm25 = Math.max(5, 35.0 + variance);
  const pm10 = Math.max(10, 58.0 + variance * 1.2);
  const co = 380 + variance * 5;
  const no2 = Math.max(5, 22.0 + variance * 0.5);
  const o3 = Math.max(5, 45.0 + variance * 0.8);

  const pollutants: RawPollutants = {
    pm25: Number(pm25.toFixed(1)),
    pm10: Number(pm10.toFixed(1)),
    co: Number(co.toFixed(1)),
    no2: Number(no2.toFixed(1)),
    o3: Number(o3.toFixed(1)),
  };

  const assessment = calculateAqiAssessment(pollutants);

  return {
    pollutants,
    usAqi: assessment.usAqi,
    euAqi: 50,
    dominantPollutant: assessment.dominantPollutant,
    aqiCategory: assessment.category,
    hourlyTrend: [],
    providerSource: 'synthetic-fallback',
  };
}

/**
 * Fetches air quality data for given radial grid points, leveraging Geohash caching,
 * batch request deduplication, and graceful degradation fallback.
 */
export async function fetchAirQualityForPoints(
  points: RadialGridPoint[],
  repo: ReturnType<typeof createSpatialRepository>,
  fetchImpl: typeof fetch = fetch
): Promise<{
  scoredPoints: ScoredGridPoint[];
  hourlyTrend: HourlyTrendItem[];
  cacheHitCount: number;
  cacheMissCount: number;
  fetchedGeohashCount: number;
  isFallbackData: boolean;
}> {
  const nowMs = Date.now();
  const allGeohashes = Array.from(new Set(points.map((p) => p.geohash)));
  const cachedMap = repo.getValidCaches(allGeohashes, nowMs);

  let cacheHitCount = 0;
  let cacheMissCount = 0;

  for (const p of points) {
    if (cachedMap.has(p.geohash)) {
      cacheHitCount++;
    } else {
      cacheMissCount++;
    }
  }

  const missingGeohashes = allGeohashes.filter((gh) => !cachedMap.has(gh));
  const fetchedGeohashCount = missingGeohashes.length;
  let isFallbackData = false;
  let primaryHourlyTrend: HourlyTrendItem[] = [];

  if (missingGeohashes.length > 0) {
    // Determine cell center coordinates for each missing Geohash (C5)
    const centers = missingGeohashes.map((gh) => ({
      geohash: gh,
      center: decodeGeohash(gh),
    }));

    const latParam = centers.map((c) => c.center.latitude.toFixed(6)).join(',');
    const lonParam = centers.map((c) => c.center.longitude.toFixed(6)).join(',');

    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latParam}&longitude=${lonParam}&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,european_aqi&hourly=pm10,pm2_5,ozone&past_days=1&forecast_days=1&timezone=auto`;

    try {
      ensureIpv4FastFetch();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);

      const response = await fetchImpl(url, {
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!response.ok) {
        throw new Error(`Open-Meteo returned status ${response.status}`);
      }

      const data = await response.json();
      const items: OpenMeteoItem[] = Array.isArray(data) ? data : [data];

      for (let i = 0; i < centers.length; i++) {
        const gh = centers[i].geohash;
        const centerCoords = centers[i].center;
        const item = items[i] || {};

        const rawPollutants: RawPollutants = {
          pm25: item.current?.pm2_5 ?? 30.0,
          pm10: item.current?.pm10 ?? 50.0,
          co: item.current?.carbon_monoxide ?? 400.0,
          no2: item.current?.nitrogen_dioxide ?? 25.0,
          o3: item.current?.ozone ?? 45.0,
        };

        const euAqi = item.current?.european_aqi ?? null;
        const assessment = calculateAqiAssessment(rawPollutants, { euAqi });
        const hourlyTrend = sanitizeHourlyTrend(item.hourly);

        if (i === 0 && hourlyTrend.length > 0) {
          primaryHourlyTrend = hourlyTrend;
        }

        const record = {
          geohash: gh,
          centerLat: centerCoords.latitude,
          centerLon: centerCoords.longitude,
          pollutants: rawPollutants,
          usAqi: assessment.usAqi,
          euAqi,
          dominantPollutant: assessment.dominantPollutant,
          aqiCategory: assessment.category,
          hourlyTrend,
          providerSource: 'open-meteo',
          fetchedAt: nowMs,
          expiresAt: nowMs + 900_000,
        };

        repo.upsertCache(record);
        cachedMap.set(gh, record);
      }
    } catch {
      // Offline, network failure, or timeout fallback (B3)
      isFallbackData = true;

      for (const item of centers) {
        const gh = item.geohash;
        const stale = repo.getStaleCache(gh);

        if (stale) {
          cachedMap.set(gh, stale);
          if (stale.hourlyTrend.length > 0 && primaryHourlyTrend.length === 0) {
            primaryHourlyTrend = stale.hourlyTrend;
          }
        } else {
          const synth = createSyntheticFallback(gh, item.center.latitude, item.center.longitude);
          const synthRecord = {
            geohash: gh,
            centerLat: item.center.latitude,
            centerLon: item.center.longitude,
            pollutants: synth.pollutants,
            usAqi: synth.usAqi,
            euAqi: synth.euAqi,
            dominantPollutant: synth.dominantPollutant,
            aqiCategory: synth.aqiCategory,
            hourlyTrend: synth.hourlyTrend,
            providerSource: synth.providerSource,
            fetchedAt: nowMs,
            expiresAt: nowMs + 60_000,
          };
          // Keep synthetic fallback in memory only; do not persist fake data into SQLite cache
          cachedMap.set(gh, synthRecord);
        }
      }
    }
  }

  // Build scored points
  const scoredPoints: ScoredGridPoint[] = points.map((p) => {
    const cached = cachedMap.get(p.geohash);
    if (cached) {
      const assessment = calculateAqiAssessment(cached.pollutants, { euAqi: cached.euAqi });
      return {
        ...p,
        usAqi: cached.usAqi,
        category: cached.aqiCategory,
        colorHex: assessment.colorHex,
        heatmapIntensity: assessment.heatmapIntensity,
        pollutants: cached.pollutants,
        cacheStatus: missingGeohashes.includes(p.geohash) ? 'MISS' : 'HIT',
      };
    }

    // Safety fallback
    const synth = createSyntheticFallback(p.geohash, p.latitude, p.longitude);
    return {
      ...p,
      usAqi: synth.usAqi,
      category: synth.aqiCategory,
      colorHex: '#F97316',
      heatmapIntensity: 0.5,
      pollutants: synth.pollutants,
      cacheStatus: 'MISS',
    };
  });

  // If primaryHourlyTrend wasn't populated from fresh fetch, look in center point cache
  if (primaryHourlyTrend.length === 0 && points.length > 0) {
    const centerRec = cachedMap.get(points[0].geohash);
    if (centerRec?.hourlyTrend?.length) {
      primaryHourlyTrend = centerRec.hourlyTrend;
    }
  }

  return {
    scoredPoints,
    hourlyTrend: primaryHourlyTrend,
    cacheHitCount,
    cacheMissCount,
    fetchedGeohashCount,
    isFallbackData,
  };
}
