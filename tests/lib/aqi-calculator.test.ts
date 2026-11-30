import { describe, expect, it } from 'vitest';
import {
  calculateAqiAssessment,
  findRecommendedSafeZone,
} from '../../src/lib/aqi-calculator';

describe('US EPA AQI normalizer & safe zone recommender', () => {
  it('calculates US EPA AQI 113 and orange category (#F97316) for PM2.5 = 40.2 ug/m3', () => {
    const res = calculateAqiAssessment({
      pm25: 40.2,
      pm10: 68.5,
      co: 420.0,
      no2: 28.4,
      o3: 54.0,
    });
    expect(res.usAqi).toBe(113);
    expect(res.dominantPollutant).toBe('pm25');
    expect(res.colorHex).toBe('#F97316');
    expect(res.category).toBe('Tidak Sehat bagi Kelompok Sensitif');
    expect(res.pollutants.pm25.subIndex).toBe(113);
    expect(res.pollutants.pm25.whoRatio).toBeCloseTo(2.68, 2);
  });

  it('maps Good (<=12.0 ug/m3 PM2.5) to #10B981 and Hazardous (>=250.5) to #7F1D1D', () => {
    const good = calculateAqiAssessment({ pm25: 9.0, pm10: 20, co: 200, no2: 10, o3: 30 });
    expect(good.usAqi).toBeLessThanOrEqual(50);
    expect(good.colorHex).toBe('#10B981');

    const haz = calculateAqiAssessment({ pm25: 280.0, pm10: 450, co: 1200, no2: 90, o3: 120 });
    expect(haz.usAqi).toBeGreaterThanOrEqual(301);
    expect(haz.colorHex).toBe('#7F1D1D');
  });

  it('accepts optional euAqi per Amendment C2', () => {
    const resWithEu = calculateAqiAssessment(
      { pm25: 10, pm10: 20, co: 200, no2: 10, o3: 30 },
      { euAqi: 45 }
    );
    expect(resWithEu.euAqi).toBe(45);

    const resWithoutEu = calculateAqiAssessment({ pm25: 10, pm10: 20, co: 200, no2: 10, o3: 30 });
    expect(resWithoutEu.euAqi).toBeNull();
  });

  it('selects the grid point with the lowest AQI (tie-breaking by shortest distance)', () => {
    const center = {
      pointId: 'center',
      latitude: -6.2,
      longitude: 106.816,
      geohash: 'qqguwx',
      distanceKm: 0,
      bearingDegrees: 0,
      compassDirection: 'CENTER' as const,
      usAqi: 120,
      category: 'Tidak Sehat bagi Kelompok Sensitif',
      colorHex: '#F97316',
      heatmapIntensity: 0.6,
      pollutants: { pm25: 43, pm10: 70, co: 400, no2: 25, o3: 45 },
      cacheStatus: 'HIT' as const,
    };
    const cleanerNW = {
      ...center,
      pointId: 'ring-outer-NW',
      distanceKm: 2.99,
      bearingDegrees: 315,
      compassDirection: 'NW' as const,
      usAqi: 72,
      category: 'Sedang',
      colorHex: '#F59E0B',
    };
    const rec = findRecommendedSafeZone(center, [center, cleanerNW]);
    expect(rec.pointId).toBe('ring-outer-NW');
    expect(rec.aqiDelta).toBe(-48);
    expect(rec.compassDirection).toBe('NW');
    expect(rec.summary).toContain('lebih bersih');
  });

  it('states no significant difference if aqiDelta is less than 5 points (C9)', () => {
    const center = {
      pointId: 'center',
      latitude: -6.2,
      longitude: 106.816,
      geohash: 'qqguwx',
      distanceKm: 0,
      bearingDegrees: 0,
      compassDirection: 'CENTER' as const,
      usAqi: 80,
      category: 'Sedang',
      colorHex: '#F59E0B',
      heatmapIntensity: 0.4,
      pollutants: { pm25: 25, pm10: 50, co: 300, no2: 20, o3: 35 },
      cacheStatus: 'HIT' as const,
    };
    const slightlyBetter = {
      ...center,
      pointId: 'ring-inner-N',
      distanceKm: 1.5,
      bearingDegrees: 0,
      compassDirection: 'N' as const,
      usAqi: 78,
    };
    const rec = findRecommendedSafeZone(center, [center, slightlyBetter]);
    expect(rec.summary).toBe('Tidak ada perbedaan berarti di radius ini');
  });

  it('handles fractional breakpoint gaps and NaN safely without returning 0 for mid-range values', () => {
    const gapPm25 = calculateAqiAssessment({ pm25: 12.05, pm10: 54.6, co: 200, no2: 10, o3: 30 });
    expect(gapPm25.pollutants.pm25.subIndex).toBe(50);
    expect(gapPm25.pollutants.pm10.subIndex).toBe(50);
    expect(gapPm25.usAqi).toBe(50);

    const nanRes = calculateAqiAssessment({ pm25: Number.NaN, pm10: 0, co: 0, no2: 0, o3: 0 });
    expect(nanRes.usAqi).toBe(0);
  });
});
