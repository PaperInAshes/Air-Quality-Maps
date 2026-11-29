import { describe, expect, it } from 'vitest';
import { toCsv, toGeoJson } from '../../src/lib/export';

describe('telemetry history export (CSV & GeoJSON)', () => {
  const dummyLogs = [
    {
      id: 1,
      session_id: 'test-sess',
      latitude: -6.200000,
      longitude: 106.816666,
      accuracy_m: 14.5,
      altitude_m: 18.2,
      heading_deg: 45.0,
      speed_mps: 1.4,
      location_source: 'GNSS_HIGH',
      search_radius_km: 3,
      geohash: 'qqguwx',
      us_aqi: 113,
      dominant_pollutant: 'pm25',
      pm25: 40.2,
      pm10: 68.5,
      co: 420.0,
      no2: 28.4,
      o3: 54.0,
      safe_zone_lat: -6.18,
      safe_zone_lon: 106.79,
      safe_zone_aqi: 72,
      recorded_at: 1700000000000,
    },
    {
      id: 2,
      session_id: 'test-sess',
      latitude: -6.201000,
      longitude: 106.817000,
      accuracy_m: 12.0,
      altitude_m: null,
      heading_deg: null,
      speed_mps: null,
      location_source: 'GNSS_HIGH',
      search_radius_km: 1,
      geohash: 'qqguwx',
      us_aqi: 95,
      dominant_pollutant: 'pm25',
      pm25: 32.5,
      pm10: 55.0,
      co: 380.0,
      no2: 22.0,
      o3: 48.0,
      safe_zone_lat: null,
      safe_zone_lon: null,
      safe_zone_aqi: null,
      recorded_at: 1700000060000,
    },
  ];

  it('exports valid CSV with proper headers and row count', () => {
    const csv = toCsv(dummyLogs);
    const lines = csv.trim().split('\n');
    expect(lines.length).toBe(3); // 1 header + 2 data rows
    expect(lines[0]).toContain('id,session_id,recorded_at,latitude,longitude,accuracy_m');
    expect(lines[1]).toContain('-6.200000,106.816666');
    expect(lines[2]).toContain('-6.201000,106.817000');
  });

  it('exports valid GeoJSON FeatureCollection with [lon, lat] coordinates', () => {
    const geoJsonStr = toGeoJson(dummyLogs);
    const parsed = JSON.parse(geoJsonStr);

    expect(parsed.type).toBe('FeatureCollection');
    expect(parsed.features).toHaveLength(2);

    const feat1 = parsed.features[0];
    expect(feat1.type).toBe('Feature');
    expect(feat1.geometry.type).toBe('Point');
    // WGS84 standard coordinates: [lon, lat]
    expect(feat1.geometry.coordinates).toEqual([106.816666, -6.200000]);
    expect(feat1.properties.us_aqi).toBe(113);
    expect(feat1.properties.location_source).toBe('GNSS_HIGH');

    const feat2 = parsed.features[1];
    expect(feat2.geometry.coordinates).toEqual([106.817000, -6.201000]);
    expect(feat2.properties.us_aqi).toBe(95);
  });
});
