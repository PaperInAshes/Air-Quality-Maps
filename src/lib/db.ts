import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import {
  AqiAssessment,
  HourlyTrendItem,
  NormalizedGpsDiagnostics,
  RawPollutants,
} from '../types/geospatial';

export interface CachedWeatherRecord {
  key: string;
  windSpeedMs: number;
  windDirectionDeg: number;
  precipitationMm: number;
  humidityPct: number;
  fetchedAt: number;
  expiresAt: number;
}

export interface CachedGeohashRecord {
  geohash: string;
  centerLat: number;
  centerLon: number;
  pollutants: RawPollutants;
  usAqi: number;
  euAqi: number | null;
  dominantPollutant: string;
  aqiCategory: string;
  hourlyTrend: HourlyTrendItem[];
  providerSource: string;
  fetchedAt: number;
  expiresAt: number;
}

interface RawCacheRow {
  geohash: string;
  center_lat: number;
  center_lon: number;
  pm25: number;
  pm10: number;
  co: number;
  no2: number;
  o3: number;
  us_aqi: number;
  eu_aqi: number | null;
  dominant_pollutant: string;
  aqi_category: string;
  hourly_trend_json: string | null;
  provider_source: string;
  fetched_at: number;
  expires_at: number;
}

function rowToRecord(row: RawCacheRow): CachedGeohashRecord {
  let hourlyTrend: HourlyTrendItem[] = [];
  if (row.hourly_trend_json) {
    try {
      hourlyTrend = JSON.parse(row.hourly_trend_json);
    } catch {
      hourlyTrend = [];
    }
  }

  return {
    geohash: row.geohash,
    centerLat: row.center_lat,
    centerLon: row.center_lon,
    pollutants: {
      pm25: row.pm25,
      pm10: row.pm10,
      co: row.co,
      no2: row.no2,
      o3: row.o3,
    },
    usAqi: row.us_aqi,
    euAqi: row.eu_aqi,
    dominantPollutant: row.dominant_pollutant,
    aqiCategory: row.aqi_category,
    hourlyTrend,
    providerSource: row.provider_source,
    fetchedAt: row.fetched_at,
    expiresAt: row.expires_at,
  };
}

export function createSpatialRepository(dbPath?: string) {
  const targetPath =
    dbPath ?? path.join(process.cwd(), 'data', 'air_quality.sqlite');

  if (targetPath !== ':memory:') {
    const dir = path.dirname(targetPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new Database(targetPath);
  db.pragma('journal_mode = WAL');

  // Initialize PRD 6.1 Schema
  db.exec(`
    CREATE TABLE IF NOT EXISTS spatial_air_cache (
      geohash TEXT PRIMARY KEY,
      center_lat REAL NOT NULL,
      center_lon REAL NOT NULL,
      pm25 REAL NOT NULL,
      pm10 REAL NOT NULL,
      co REAL NOT NULL,
      no2 REAL NOT NULL,
      o3 REAL NOT NULL,
      us_aqi INTEGER NOT NULL,
      eu_aqi INTEGER,
      dominant_pollutant TEXT NOT NULL,
      aqi_category TEXT NOT NULL,
      hourly_trend_json TEXT,
      provider_source TEXT NOT NULL,
      fetched_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_spatial_cache_expires ON spatial_air_cache(expires_at);
    CREATE INDEX IF NOT EXISTS idx_spatial_cache_coords ON spatial_air_cache(center_lat, center_lon);

    CREATE TABLE IF NOT EXISTS region_weather_cache (
      key TEXT PRIMARY KEY,
      wind_speed_ms REAL NOT NULL,
      wind_direction_deg REAL NOT NULL,
      precipitation_mm REAL NOT NULL,
      humidity_pct REAL NOT NULL,
      fetched_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_region_weather_expires ON region_weather_cache(expires_at);

    CREATE TABLE IF NOT EXISTS telemetry_history_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      accuracy_m REAL NOT NULL,
      altitude_m REAL,
      heading_deg REAL,
      speed_mps REAL,
      location_source TEXT NOT NULL,
      search_radius_km REAL NOT NULL,
      geohash TEXT NOT NULL,
      us_aqi INTEGER NOT NULL,
      dominant_pollutant TEXT NOT NULL,
      pm25 REAL NOT NULL,
      pm10 REAL NOT NULL,
      co REAL NOT NULL,
      no2 REAL NOT NULL,
      o3 REAL NOT NULL,
      safe_zone_lat REAL,
      safe_zone_lon REAL,
      safe_zone_aqi INTEGER,
      recorded_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_telemetry_session_time ON telemetry_history_logs(session_id, recorded_at DESC);

    DELETE FROM spatial_air_cache WHERE provider_source = 'synthetic-fallback';
  `);

  const selectStaleStmt = db.prepare<[string], RawCacheRow>(
    `SELECT * FROM spatial_air_cache WHERE geohash = ? ORDER BY fetched_at DESC LIMIT 1`
  );

  const upsertStmt = db.prepare(`
    INSERT INTO spatial_air_cache (
      geohash, center_lat, center_lon, pm25, pm10, co, no2, o3,
      us_aqi, eu_aqi, dominant_pollutant, aqi_category,
      hourly_trend_json, provider_source, fetched_at, expires_at
    ) VALUES (
      @geohash, @center_lat, @center_lon, @pm25, @pm10, @co, @no2, @o3,
      @us_aqi, @eu_aqi, @dominant_pollutant, @aqi_category,
      @hourly_trend_json, @provider_source, @fetched_at, @expires_at
    )
    ON CONFLICT(geohash) DO UPDATE SET
      center_lat = excluded.center_lat,
      center_lon = excluded.center_lon,
      pm25 = excluded.pm25,
      pm10 = excluded.pm10,
      co = excluded.co,
      no2 = excluded.no2,
      o3 = excluded.o3,
      us_aqi = excluded.us_aqi,
      eu_aqi = excluded.eu_aqi,
      dominant_pollutant = excluded.dominant_pollutant,
      aqi_category = excluded.aqi_category,
      hourly_trend_json = excluded.hourly_trend_json,
      provider_source = excluded.provider_source,
      fetched_at = excluded.fetched_at,
      expires_at = excluded.expires_at
  `);

  const insertLogStmt = db.prepare(`
    INSERT INTO telemetry_history_logs (
      session_id, latitude, longitude, accuracy_m, altitude_m,
      heading_deg, speed_mps, location_source, search_radius_km,
      geohash, us_aqi, dominant_pollutant, pm25, pm10, co, no2, o3,
      safe_zone_lat, safe_zone_lon, safe_zone_aqi, recorded_at
    ) VALUES (
      @sessionId, @latitude, @longitude, @accuracyM, @altitudeM,
      @headingDeg, @speedMps, @locationSource, @searchRadiusKm,
      @geohash, @usAqi, @dominantPollutant, @pm25, @pm10, @co, @no2, @o3,
      @safeZoneLat, @safeZoneLon, @safeZoneAqi, @recordedAt
    )
  `);

  const selectHistoryStmt = db.prepare<[string, number], Record<string, unknown>>(
    `SELECT * FROM telemetry_history_logs WHERE session_id = ? ORDER BY recorded_at DESC LIMIT ?`
  );

  return {
    db,

    getValidCaches(
      geohashes: string[],
      nowMs: number = Date.now()
    ): Map<string, CachedGeohashRecord> {
      const result = new Map<string, CachedGeohashRecord>();
      if (geohashes.length === 0) return result;

      const placeholders = geohashes.map(() => '?').join(',');
      const stmt = db.prepare<[number, ...string[]], RawCacheRow>(
        `SELECT * FROM spatial_air_cache WHERE expires_at > ? AND geohash IN (${placeholders})`
      );

      const rows = stmt.all(nowMs, ...geohashes);
      for (const row of rows) {
        result.set(row.geohash, rowToRecord(row));
      }
      return result;
    },

    getStaleCache(geohash: string): CachedGeohashRecord | null {
      const row = selectStaleStmt.get(geohash);
      return row ? rowToRecord(row) : null;
    },

    upsertCache(record: CachedGeohashRecord): void {
      upsertStmt.run({
        geohash: record.geohash,
        center_lat: record.centerLat,
        center_lon: record.centerLon,
        pm25: record.pollutants.pm25,
        pm10: record.pollutants.pm10,
        co: record.pollutants.co,
        no2: record.pollutants.no2,
        o3: record.pollutants.o3,
        us_aqi: record.usAqi,
        eu_aqi: record.euAqi ?? null,
        dominant_pollutant: record.dominantPollutant,
        aqi_category: record.aqiCategory,
        hourly_trend_json: JSON.stringify(record.hourlyTrend),
        provider_source: record.providerSource,
        fetched_at: record.fetchedAt,
        expires_at: record.expiresAt,
      });
    },

    insertTelemetryLog(entry: {
      sessionId: string;
      diagnostics: NormalizedGpsDiagnostics;
      searchRadiusKm: number;
      assessment: AqiAssessment;
      safeZone?: { latitude: number; longitude: number; usAqi: number };
      recordedAt?: number;
    }): number {
      const info = insertLogStmt.run({
        sessionId: entry.sessionId,
        latitude: entry.diagnostics.latitude,
        longitude: entry.diagnostics.longitude,
        accuracyM: entry.diagnostics.accuracyMeters,
        altitudeM: entry.diagnostics.altitudeMeters,
        headingDeg: entry.diagnostics.headingDegrees,
        speedMps: entry.diagnostics.speedMps,
        locationSource: entry.diagnostics.signalClass,
        searchRadiusKm: entry.searchRadiusKm,
        geohash: entry.diagnostics.geohash,
        usAqi: entry.assessment.usAqi,
        dominantPollutant: entry.assessment.dominantPollutant,
        pm25: entry.assessment.pollutants.pm25.value,
        pm10: entry.assessment.pollutants.pm10.value,
        co: entry.assessment.pollutants.co.value,
        no2: entry.assessment.pollutants.no2.value,
        o3: entry.assessment.pollutants.o3.value,
        safeZoneLat: entry.safeZone?.latitude ?? null,
        safeZoneLon: entry.safeZone?.longitude ?? null,
        safeZoneAqi: entry.safeZone?.usAqi ?? null,
        recordedAt: entry.recordedAt ?? Date.now(),
      });
      return Number(info.lastInsertRowid);
    },

    getSessionHistory(
      sessionId: string,
      limit: number = 50
    ): Array<Record<string, unknown>> {
      const effectiveLimit = Math.min(Math.max(1, limit), 200);
      return selectHistoryStmt.all(sessionId, effectiveLimit);
    },

    upsertWeather(item: CachedWeatherRecord): void {
      const stmt = db.prepare(`
        INSERT INTO region_weather_cache (
          key, wind_speed_ms, wind_direction_deg, precipitation_mm, humidity_pct, fetched_at, expires_at
        ) VALUES (
          @key, @windSpeedMs, @windDirectionDeg, @precipitationMm, @humidityPct, @fetchedAt, @expiresAt
        )
        ON CONFLICT(key) DO UPDATE SET
          wind_speed_ms = excluded.wind_speed_ms,
          wind_direction_deg = excluded.wind_direction_deg,
          precipitation_mm = excluded.precipitation_mm,
          humidity_pct = excluded.humidity_pct,
          fetched_at = excluded.fetched_at,
          expires_at = excluded.expires_at
      `);
      stmt.run(item);
    },

    getValidWeather(
      keys: string[],
      nowMs: number = Date.now()
    ): Map<string, CachedWeatherRecord> {
      const result = new Map<string, CachedWeatherRecord>();
      if (keys.length === 0) return result;

      const placeholders = keys.map(() => '?').join(',');
      const stmt = db.prepare(`
        SELECT * FROM region_weather_cache
        WHERE key IN (${placeholders}) AND expires_at > ?
      `);

      const rows = stmt.all(...keys, nowMs) as Array<{
        key: string;
        wind_speed_ms: number;
        wind_direction_deg: number;
        precipitation_mm: number;
        humidity_pct: number;
        fetched_at: number;
        expires_at: number;
      }>;

      for (const row of rows) {
        result.set(row.key, {
          key: row.key,
          windSpeedMs: row.wind_speed_ms,
          windDirectionDeg: row.wind_direction_deg,
          precipitationMm: row.precipitation_mm,
          humidityPct: row.humidity_pct,
          fetchedAt: row.fetched_at,
          expiresAt: row.expires_at,
        });
      }

      return result;
    },
  };
}

let defaultRepository: ReturnType<typeof createSpatialRepository> | null = null;

export function getSpatialRepository(dbPath?: string) {
  const target = dbPath ?? process.env.AIR_DB_PATH;
  if (target === ':memory:') {
    return createSpatialRepository(':memory:');
  }
  if (!defaultRepository) {
    defaultRepository = createSpatialRepository(target);
  }
  return defaultRepository;
}
