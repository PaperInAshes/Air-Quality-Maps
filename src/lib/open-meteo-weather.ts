import { RegionWeather } from './region-insight';
import { ensureIpv4FastFetch } from './net-fetch';

export interface WeatherPoint {
  id: string;
  latitude: number;
  longitude: number;
}

export function degreesToCompass(deg: number): string {
  const directions = [
    'N',
    'NNE',
    'NE',
    'ENE',
    'E',
    'ESE',
    'SE',
    'SSE',
    'S',
    'SSW',
    'SW',
    'WSW',
    'W',
    'WNW',
    'NW',
    'NNW',
  ];
  const index = Math.round(((deg % 360) + 360) % 360 / 22.5) % 16;
  return directions[index];
}

const CHUNK_SIZE = 50;
const TIMEOUT_MS = 15000;

/**
 * Batches weather forecast fetch across multiple region coordinates from Open-Meteo.
 * Chunks by 50 points, respects 5000ms timeout, and never throws on failure.
 */
export async function fetchWeatherForRegions(
  points: WeatherPoint[],
  fetchImpl: typeof fetch = fetch
): Promise<Map<string, RegionWeather>> {
  const results = new Map<string, RegionWeather>();
  if (points.length === 0) return results;

  // Split into chunks of at most 50 coordinates
  const chunks: WeatherPoint[][] = [];
  for (let i = 0; i < points.length; i += CHUNK_SIZE) {
    chunks.push(points.slice(i, i + CHUNK_SIZE));
  }

  // Fetch chunks with maximum concurrency of 3
  const fetchChunk = async (chunk: WeatherPoint[]) => {
    const lats = chunk.map((p) => p.latitude.toFixed(6)).join(',');
    const lons = chunk.map((p) => p.longitude.toFixed(6)).join(',');

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=wind_speed_10m,wind_direction_10m,precipitation,relative_humidity_2m&wind_speed_unit=ms`;

    ensureIpv4FastFetch();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const res = await fetchImpl(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!res.ok) {
        return;
      }

      const json = await res.json();
      const rawItems = Array.isArray(json) ? json : [json];

      chunk.forEach((pt, idx) => {
        const item = rawItems[idx];
        if (item && item.current) {
          const windDeg = Number(item.current.wind_direction_10m ?? 0);
          results.set(pt.id, {
            windSpeedMs: Number(item.current.wind_speed_10m ?? 0),
            windDirectionDeg: windDeg,
            windCompass: degreesToCompass(windDeg),
            precipitationMm: Number(item.current.precipitation ?? 0),
            humidityPct: Number(item.current.relative_humidity_2m ?? 0),
          });
        }
      });
    } catch {
      clearTimeout(timeoutId);
      // Suppress errors and omit failed entries as required by spec
    }
  };

  // Run in chunks with concurrency 3
  const queue = [...chunks];
  const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (next) await fetchChunk(next);
    }
  });

  await Promise.all(workers);
  return results;
}
