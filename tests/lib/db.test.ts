import { describe, expect, it } from 'vitest';
import { createSpatialRepository } from '../../src/lib/db';
import { calculateAqiAssessment } from '../../src/lib/aqi-calculator';

describe('SQLite Geohash spatial cache & telemetry repository', () => {
  it('returns cache hits within 15-minute TTL and misses after expiration', () => {
    const repo = createSpatialRepository(':memory:');
    const now = 1_700_000_000_000;
    repo.upsertCache({
      geohash: 'qqguwx',
      centerLat: -6.2,
      centerLon: 106.816,
      pollutants: { pm25: 35.0, pm10: 60.0, co: 350, no2: 20, o3: 40 },
      usAqi: 99,
      euAqi: 55,
      dominantPollutant: 'pm25',
      aqiCategory: 'Sedang',
      hourlyTrend: [{ time: '2026-11-29T10:00', usAqi: 99, pm25: 35, pm10: 60, o3: 40 }],
      providerSource: 'open-meteo',
      fetchedAt: now,
      expiresAt: now + 900_000,
    });

    const hitMap = repo.getValidCaches(['qqguwx'], now + 300_000);
    expect(hitMap.has('qqguwx')).toBe(true);

    const expiredMap = repo.getValidCaches(['qqguwx'], now + 900_001);
    expect(expiredMap.has('qqguwx')).toBe(false);
    expect(repo.getStaleCache('qqguwx')?.usAqi).toBe(99);
  });

  it('persists and retrieves GPS telemetry history logs ordered by timestamp DESC', () => {
    const repo = createSpatialRepository(':memory:');
    const assessment = calculateAqiAssessment({ pm25: 25, pm10: 45, co: 300, no2: 15, o3: 35 });
    repo.insertTelemetryLog({
      sessionId: 'sess-01',
      diagnostics: {
        latitude: -6.2,
        longitude: 106.816,
        accuracyMeters: 14.5,
        altitudeMeters: 18,
        headingDegrees: 90,
        speedMps: 1.2,
        signalClass: 'GNSS_HIGH',
        geohash: 'qqguwx',
        isFallback: false,
      },
      searchRadiusKm: 3,
      assessment,
      safeZone: { latitude: -6.18, longitude: 106.79, usAqi: 68 },
    });

    const logs = repo.getSessionHistory('sess-01', 10);
    expect(logs).toHaveLength(1);
    expect(logs[0].location_source).toBe('GNSS_HIGH');
    expect(logs[0].us_aqi).toBe(assessment.usAqi);
  });

  it('menyimpan cuaca daerah selama 15 menit', () => {
    const repo = createSpatialRepository(':memory:');
    const now = 1_700_000_000_000;
    repo.upsertWeather({
      key: 'region:yogyakarta',
      windSpeedMs: 1.4,
      windDirectionDeg: 270,
      precipitationMm: 0,
      humidityPct: 80,
      fetchedAt: now,
      expiresAt: now + 900_000,
    });
    expect(repo.getValidWeather(['region:yogyakarta'], now + 300_000).has('region:yogyakarta')).toBe(true);
    expect(repo.getValidWeather(['region:yogyakarta'], now + 900_001).has('region:yogyakarta')).toBe(false);
  });
});
