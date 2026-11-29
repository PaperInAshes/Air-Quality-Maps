import {
  Coordinates,
  NormalizedGpsDiagnostics,
  RawGpsTelemetry,
  SignalClass,
} from '../types/geospatial';
import {
  calculateBearingDegrees,
  encodeGeohash,
  haversineDistanceKm,
} from './geodesy';

/**
 * Classifies GPS signal accuracy based on PRD Section 5.1 thresholds.
 */
export function classifyGpsSignal(
  accuracyMeters: number,
  isManualOverride: boolean = false
): SignalClass {
  if (isManualOverride) {
    return 'MANUAL_OVERRIDE';
  }
  if (accuracyMeters <= 30) {
    return 'GNSS_HIGH';
  }
  if (accuracyMeters <= 100) {
    return 'NETWORK_MEDIUM';
  }
  return 'IP_COARSE';
}

/**
 * Evaluates whether incoming GPS update should be accepted or suppressed as multipath drift.
 * Deadband threshold: max(15 meters, 0.5 * accuracy).
 * Grid rescan triggered when displacement >= 250 meters.
 */
export function shouldAcceptGpsUpdate(
  previous: RawGpsTelemetry | null,
  current: RawGpsTelemetry
): {
  acceptPosition: boolean;
  triggerGridRescan: boolean;
  displacementMeters: number;
} {
  if (!previous) {
    return {
      acceptPosition: true,
      triggerGridRescan: true,
      displacementMeters: 0,
    };
  }

  const distKm = haversineDistanceKm(
    { latitude: previous.latitude, longitude: previous.longitude },
    { latitude: current.latitude, longitude: current.longitude }
  );
  const displacementMeters = distKm * 1000;
  const deadbandMeters = Math.max(15, 0.5 * (current.accuracy || 20));

  if (displacementMeters < deadbandMeters) {
    return {
      acceptPosition: false,
      triggerGridRescan: false,
      displacementMeters: Number(displacementMeters.toFixed(2)),
    };
  }

  const triggerGridRescan = displacementMeters >= 250;

  return {
    acceptPosition: true,
    triggerGridRescan,
    displacementMeters: Number(displacementMeters.toFixed(2)),
  };
}

/**
 * Exponential Moving Average (EMA) coordinate smoothing.
 * Weight alpha = 1 / (1 + (accuracy / 20)).
 */
export function smoothCoordinate(
  previous: Coordinates,
  current: Coordinates,
  accuracyMeters: number
): Coordinates {
  const alpha = 1 / (1 + accuracyMeters / 20);
  const smoothedLat = previous.latitude + alpha * (current.latitude - previous.latitude);
  const smoothedLon = previous.longitude + alpha * (current.longitude - previous.longitude);

  return {
    latitude: Number(smoothedLat.toFixed(6)),
    longitude: Number(smoothedLon.toFixed(6)),
  };
}

/**
 * Normalizes raw GPS telemetry, computing fallback heading/speed if null and displacement >= 15m.
 */
export function normalizeGpsTelemetry(
  current: RawGpsTelemetry,
  previous?: RawGpsTelemetry | null
): NormalizedGpsDiagnostics {
  const signalClass = classifyGpsSignal(current.accuracy, current.isManualOverride);
  const isFallback = Boolean(current.isManualOverride || signalClass === 'MANUAL_OVERRIDE');
  const geohash = encodeGeohash(current.latitude, current.longitude, 6);

  let headingDegrees: number | null =
    current.heading !== null && current.heading !== undefined ? current.heading : null;
  let speedMps: number | null =
    current.speed !== null && current.speed !== undefined ? current.speed : null;

  if (previous) {
    const distKm = haversineDistanceKm(
      { latitude: previous.latitude, longitude: previous.longitude },
      { latitude: current.latitude, longitude: current.longitude }
    );
    const displacementMeters = distKm * 1000;

    if (displacementMeters >= 15) {
      if (headingDegrees === null) {
        headingDegrees = Number(
          calculateBearingDegrees(
            { latitude: previous.latitude, longitude: previous.longitude },
            { latitude: current.latitude, longitude: current.longitude }
          ).toFixed(1)
        );
      }

      if (
        speedMps === null &&
        previous.timestamp !== null &&
        previous.timestamp !== undefined &&
        current.timestamp !== null &&
        current.timestamp !== undefined &&
        current.timestamp > previous.timestamp
      ) {
        const dtSeconds = (current.timestamp - previous.timestamp) / 1000;
        if (dtSeconds > 0) {
          speedMps = Number((displacementMeters / dtSeconds).toFixed(2));
        }
      }
    }
  }

  return {
    latitude: Number(current.latitude.toFixed(6)),
    longitude: Number(current.longitude.toFixed(6)),
    accuracyMeters: Number(current.accuracy.toFixed(1)),
    altitudeMeters:
      current.altitude !== null && current.altitude !== undefined
        ? Number(current.altitude.toFixed(1))
        : null,
    headingDegrees,
    speedMps,
    signalClass,
    geohash,
    isFallback,
  };
}

/**
 * Validates coordinate bounds: latitude in [-90, 90], longitude in [-180, 180].
 */
export function validateCoordinates(
  lat: unknown,
  lon: unknown
): { valid: boolean; error?: string } {
  const numLat = typeof lat === 'number' ? lat : typeof lat === 'string' ? parseFloat(lat) : NaN;
  const numLon = typeof lon === 'number' ? lon : typeof lon === 'string' ? parseFloat(lon) : NaN;

  if (typeof lat !== 'number' && typeof lat !== 'string') {
    return { valid: false, error: 'Latitude harus berupa angka valid' };
  }
  if (typeof lon !== 'number' && typeof lon !== 'string') {
    return { valid: false, error: 'Longitude harus berupa angka valid' };
  }

  if (Number.isNaN(numLat) || !Number.isFinite(numLat)) {
    return { valid: false, error: 'Latitude tidak valid atau NaN' };
  }
  if (Number.isNaN(numLon) || !Number.isFinite(numLon)) {
    return { valid: false, error: 'Longitude tidak valid atau NaN' };
  }

  if (numLat < -90 || numLat > 90) {
    return { valid: false, error: 'Latitude di luar rentang valid [-90, 90]' };
  }
  if (numLon < -180 || numLon > 180) {
    return { valid: false, error: 'Longitude di luar rentang valid [-180, 180]' };
  }

  return { valid: true };
}
