import { describe, expect, it } from 'vitest';
import {
  classifyGpsSignal,
  normalizeGpsTelemetry,
  shouldAcceptGpsUpdate,
  smoothCoordinate,
  validateCoordinates,
} from '../../src/lib/gps-filter';

describe('GPS signal classification & drift filter', () => {
  it('classifies accuracy thresholds per PRD Section 5.1', () => {
    expect(classifyGpsSignal(12)).toBe('GNSS_HIGH');
    expect(classifyGpsSignal(30)).toBe('GNSS_HIGH');
    expect(classifyGpsSignal(65)).toBe('NETWORK_MEDIUM');
    expect(classifyGpsSignal(450)).toBe('IP_COARSE');
    expect(classifyGpsSignal(10, true)).toBe('MANUAL_OVERRIDE');
  });

  it('suppresses stationary GPS multipath drift below max(15m, 0.5 * accuracy)', () => {
    const prev = { latitude: -6.200000, longitude: 106.816666, accuracy: 20, timestamp: 1000 };
    const drifted = { latitude: -6.200050, longitude: 106.816700, accuracy: 20, timestamp: 4000 };
    const decision = shouldAcceptGpsUpdate(prev, drifted);
    expect(decision.displacementMeters).toBeLessThan(15);
    expect(decision.acceptPosition).toBe(false);
    expect(decision.triggerGridRescan).toBe(false);

    // Significant movement >= 15m
    const moved = { latitude: -6.200250, longitude: 106.816666, accuracy: 20, timestamp: 7000 };
    const decisionMoved = shouldAcceptGpsUpdate(prev, moved);
    expect(decisionMoved.displacementMeters).toBeGreaterThanOrEqual(15);
    expect(decisionMoved.acceptPosition).toBe(true);
    expect(decisionMoved.triggerGridRescan).toBe(false);

    // Large movement >= 250m triggers grid rescan
    const movedFar = { latitude: -6.203000, longitude: 106.816666, accuracy: 20, timestamp: 10000 };
    const decisionFar = shouldAcceptGpsUpdate(prev, movedFar);
    expect(decisionFar.displacementMeters).toBeGreaterThanOrEqual(250);
    expect(decisionFar.acceptPosition).toBe(true);
    expect(decisionFar.triggerGridRescan).toBe(true);
  });

  it('computes fallback heading and speed when browser returns null', () => {
    const prev = { latitude: -6.200000, longitude: 106.816666, accuracy: 10, timestamp: 0 };
    const curr = {
      latitude: -6.199000,
      longitude: 106.816666,
      accuracy: 10,
      altitude: null,
      heading: null,
      speed: null,
      timestamp: 50000,
    };
    const diag = normalizeGpsTelemetry(curr, prev);
    expect(diag.headingDegrees).toBeCloseTo(0, 0);
    expect(diag.speedMps).toBeGreaterThan(2.0);
    expect(diag.altitudeMeters).toBeNull();
  });

  it('handles null telemetry properties without throwing or NaN', () => {
    const curr = {
      latitude: -6.200000,
      longitude: 106.816666,
      accuracy: 10,
      altitude: null,
      heading: null,
      speed: null,
      timestamp: 1000,
    };
    const diag = normalizeGpsTelemetry(curr, null);
    expect(diag.altitudeMeters).toBeNull();
    expect(diag.headingDegrees).toBeNull();
    expect(diag.speedMps).toBeNull();
    expect(Number.isNaN(diag.accuracyMeters)).toBe(false);
  });

  it('smooths coordinates with EMA based on accuracy (B1)', () => {
    const prev = { latitude: -6.200000, longitude: 106.816000 };
    const curr = { latitude: -6.201000, longitude: 106.817000 };

    // Small accuracy (20m): alpha = 1 / (1 + 20/20) = 0.5
    const smoothHighAccuracy = smoothCoordinate(prev, curr, 20);
    expect(smoothHighAccuracy.latitude).toBeCloseTo(-6.200500, 5);
    expect(smoothHighAccuracy.longitude).toBeCloseTo(106.816500, 5);

    // Large accuracy (100m): alpha = 1 / (1 + 100/20) = 1/6 ~= 0.1667
    const smoothLowAccuracy = smoothCoordinate(prev, curr, 100);
    const expectedLatLow = -6.200000 + (1 / 6) * (-6.201000 - -6.200000);
    expect(smoothLowAccuracy.latitude).toBeCloseTo(expectedLatLow, 5);
  });

  it('rejects out-of-range or NaN coordinates', () => {
    expect(validateCoordinates(-95, 106).valid).toBe(false);
    expect(validateCoordinates(-6.2, 185).valid).toBe(false);
    expect(validateCoordinates(Number.NaN, 106).valid).toBe(false);
    expect(validateCoordinates(-6.2, Number.NaN).valid).toBe(false);
    expect(validateCoordinates('abc', 106).valid).toBe(false);
    expect(validateCoordinates(-6.2, 106.8).valid).toBe(true);
  });
});
