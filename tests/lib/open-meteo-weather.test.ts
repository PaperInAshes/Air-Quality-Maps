import { describe, expect, it, vi } from 'vitest';
import { fetchWeatherForRegions } from '../../src/lib/open-meteo-weather';

const makeFetch = () =>
  vi.fn(async (url: string | URL) => {
    const u = new URL(url.toString());
    const lats = u.searchParams.get('latitude')!.split(',');
    const payload = lats.map(() => ({
      current: { wind_speed_10m: 1.4, wind_direction_10m: 270, precipitation: 0, relative_humidity_2m: 80 },
    }));
    return new Response(JSON.stringify(payload.length === 1 ? payload[0] : payload), { status: 200 });
  });

describe('Open-Meteo weather batch', () => {
  const points = [
    { id: 'a', latitude: -7.8, longitude: 110.4 },
    { id: 'b', latitude: -6.2, longitude: 106.8 },
  ];

  it('mengambil cuaca dalam satu panggilan dengan satuan m/s dan arah mata angin', async () => {
    const mockFetch = makeFetch();
    const result = await fetchWeatherForRegions(points, mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(new URL(mockFetch.mock.calls[0][0].toString()).searchParams.get('wind_speed_unit')).toBe('ms');
    expect(result.get('a')?.windSpeedMs).toBe(1.4);
    expect(result.get('a')?.windCompass).toBe('W');
  });

  it('memecah lebih dari 50 koordinat menjadi beberapa panggilan', async () => {
    const mockFetch = makeFetch();
    const many = Array.from({ length: 120 }, (_, i) => ({ id: `p${i}`, latitude: -6 - i * 0.01, longitude: 106 + i * 0.01 }));
    const result = await fetchWeatherForRegions(many, mockFetch as unknown as typeof fetch);
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(result.size).toBe(120);
  });

  it('mengembalikan map kosong (tanpa melempar) bila fetch gagal', async () => {
    const failing = vi.fn(async () => {
      throw new Error('network down');
    });
    const result = await fetchWeatherForRegions(points, failing as unknown as typeof fetch);
    expect(result.size).toBe(0);
  });
});
