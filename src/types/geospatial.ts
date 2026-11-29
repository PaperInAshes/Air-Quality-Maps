export interface Coordinates {
  latitude: number;
  longitude: number;
}

export type CompassDirection =
  | 'CENTER'
  | 'N'
  | 'NE'
  | 'E'
  | 'SE'
  | 'S'
  | 'SW'
  | 'W'
  | 'NW';

export interface RadialGridPoint {
  pointId: string;
  latitude: number;
  longitude: number;
  geohash: string;
  distanceKm: number;
  bearingDegrees: number;
  compassDirection: CompassDirection;
}

export type SignalClass =
  | 'GNSS_HIGH'
  | 'NETWORK_MEDIUM'
  | 'IP_COARSE'
  | 'MANUAL_OVERRIDE';

export interface RawGpsTelemetry {
  latitude: number;
  longitude: number;
  accuracy: number;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  timestamp?: number;
  isManualOverride?: boolean;
}

export interface NormalizedGpsDiagnostics {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  altitudeMeters: number | null;
  headingDegrees: number | null;
  speedMps: number | null;
  signalClass: SignalClass;
  geohash: string;
  isFallback: boolean;
}

export interface RawPollutants {
  pm25: number;
  pm10: number;
  co: number;
  no2: number;
  o3: number;
}

export type DominantPollutant = keyof RawPollutants;

export interface PollutantDetail {
  value: number;
  unit: 'µg/m³';
  subIndex: number;
  whoRatio: number;
}

export interface HealthRecommendation {
  outdoorActivity: string;
  sensitiveGroups: string;
  maskAdvice: string;
}

export interface AqiAssessment {
  usAqi: number;
  euAqi: number | null;
  category: string;
  colorHex: string;
  dominantPollutant: DominantPollutant;
  heatmapIntensity: number;
  pollutants: Record<DominantPollutant, PollutantDetail>;
  healthRecommendation: HealthRecommendation;
}

export interface ScoredGridPoint extends RadialGridPoint {
  usAqi: number;
  category: string;
  colorHex: string;
  heatmapIntensity: number;
  pollutants: RawPollutants;
  cacheStatus: 'HIT' | 'MISS';
}

export interface SafeZoneRecommendation {
  pointId: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  bearingDegrees: number;
  compassDirection: CompassDirection | string;
  usAqi: number;
  aqiDelta: number;
  category: string;
  colorHex: string;
  summary: string;
}

export interface HourlyTrendItem {
  time: string;
  usAqi: number;
  pm25: number;
  pm10: number;
  o3: number;
}

export interface SpatialScanResponse {
  status: 'success' | 'error';
  timestamp: string;
  gpsDiagnostics: NormalizedGpsDiagnostics;
  currentAirQuality: AqiAssessment;
  spatialAnalysis: {
    radiusKm: number;
    totalSamplePoints: number;
    cacheHitCount: number;
    cacheMissCount: number;
    fetchedGeohashCount?: number;
    recommendedSafeZone: SafeZoneRecommendation;
    gridPoints: ScoredGridPoint[];
  };
  hourlyTrend: HourlyTrendItem[];
  isFallbackData?: boolean;
}

export interface RouteCheckPoint {
  pointId: 'origin' | 'midpoint' | 'destination';
  latitude: number;
  longitude: number;
  usAqi: number;
  pm25: number;
  category: string;
  colorHex: string;
}

export interface RouteCheckResponse {
  status: 'success' | 'error';
  totalDistanceKm: number;
  bearingDegrees: number;
  compassDirection: CompassDirection;
  points: RouteCheckPoint[];
  aqiDeltaDestination: number;
}
