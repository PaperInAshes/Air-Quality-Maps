import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../../src/app/api/air-quality/region-scan/route';

const call = (body: unknown) =>
  POST(
    new Request('http://localhost/api/air-quality/region-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  );

const jawaBounds = { south: -9, west: 105, north: -5.5, east: 115 };

describe('POST /api/air-quality/region-scan (validasi)', () => {
  it('mengembalikan 400 untuk bounds di luar rentang, terbalik, atau NaN tanpa panggilan eksternal', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    for (const bounds of [
      { south: -95, west: 105, north: -5, east: 115 },
      { south: -5, west: 105, north: -9, east: 115 },
      { south: -9, west: 105, north: -5, east: Number.NaN },
      null,
    ]) {
      const res = await call({ bounds, zoom: 7 });
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.status).toBe('error');
      expect(typeof json.message).toBe('string');
    }
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('POST /api/air-quality/region-scan (integrasi)', () => {
  beforeEach(() => {
    process.env.AIR_DB_PATH = ':memory:';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('berhasil memindai daerah dalam bounds Jawa dan menyertakan polutan + cuaca + insight', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
      const u = new URL(url.toString());
      const lats = u.searchParams.get('latitude')!.split(',');

      if (u.hostname === 'air-quality-api.open-meteo.com') {
        const payload = lats.map(() => ({
          current: {
            pm2_5: 35.5,
            pm10: 65,
            carbon_monoxide: 320,
            nitrogen_dioxide: 25,
            ozone: 40,
            european_aqi: 60,
          },
        }));
        return new Response(JSON.stringify(payload.length === 1 ? payload[0] : payload), { status: 200 });
      }

      if (u.hostname === 'api.open-meteo.com') {
        const payload = lats.map(() => ({
          current: {
            wind_speed_10m: 1.5,
            wind_direction_10m: 180,
            precipitation: 0,
            relative_humidity_2m: 75,
          },
        }));
        return new Response(JSON.stringify(payload.length === 1 ? payload[0] : payload), { status: 200 });
      }

      return new Response('Not found', { status: 404 });
    }));

    const res = await call({ bounds: jawaBounds, zoom: 7 });
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.status).toBe('success');
    expect(json.regionCount).toBeGreaterThan(0);
    expect(json.regionCount).toBeLessThanOrEqual(120);
    expect(Array.isArray(json.regions)).toBe(true);

    const first = json.regions[0];
    expect(first.status).toBe('ok');
    expect(first.usAqi).toBeGreaterThan(0);
    expect(first.pollutants.pm25).toBeDefined();
    expect(first.weather).toBeDefined();
    expect(first.weather.windSpeedMs).toBe(1.5);
    expect(first.insight.sourcesDisclaimer).toMatch(/umum/i);
  });

  it('bila fetch cuaca gagal, weather null dan respons tetap 200 dengan insight fallback', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string | URL) => {
      const u = new URL(url.toString());
      if (u.hostname === 'air-quality-api.open-meteo.com') {
        const lats = u.searchParams.get('latitude')!.split(',');
        const payload = lats.map(() => ({
          current: {
            pm2_5: 25,
            pm10: 45,
            carbon_monoxide: 250,
            nitrogen_dioxide: 15,
            ozone: 30,
            european_aqi: 40,
          },
        }));
        return new Response(JSON.stringify(payload.length === 1 ? payload[0] : payload), { status: 200 });
      }
      throw new Error('weather service down');
    }));

    const res = await call({ bounds: jawaBounds, zoom: 7 });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.regions[0].weather).toBeNull();
    expect(json.regions[0].insight.contextNotes).toContain('Data cuaca tidak tersedia.');
  });

  it('bila fetch udara gagal dan tanpa cache: daerah berstatus unavailable dan respons tetap 200', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('all network down');
    }));

    const res = await call({ bounds: jawaBounds, zoom: 7 });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe('success');
    expect(json.regions.every((r: { status: string }) => r.status === 'unavailable')).toBe(true);
    expect(json.unavailableCount).toBe(json.regionCount);
  });
});
