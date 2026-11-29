import { describe, expect, it, vi } from 'vitest';
import { POST as handleSpatialScan } from '../../src/app/api/air-quality/spatial-scan/route';
import { POST as handleRouteCheck } from '../../src/app/api/air-quality/route-check/route';
import { GET as handleTelemetryHistory } from '../../src/app/api/telemetry/history/route';
import { getSpatialRepository } from '../../src/lib/db';

describe('API routes input validation & contracts (B4, B5)', () => {
  it('returns HTTP 400 for out-of-range or NaN coordinates on spatial-scan (B4)', async () => {
    // Latitude > 90
    const req1 = new Request('http://localhost:3000/api/air-quality/spatial-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'test-session',
        telemetry: { latitude: 95, longitude: 106.8, accuracy: 10 },
        radiusKm: 3,
      }),
    });
    const res1 = await handleSpatialScan(req1);
    expect(res1.status).toBe(400);
    const data1 = await res1.json();
    expect(data1.status).toBe('error');

    // Longitude < -180
    const req2 = new Request('http://localhost:3000/api/air-quality/spatial-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'test-session',
        telemetry: { latitude: -6.2, longitude: -185, accuracy: 10 },
        radiusKm: 3,
      }),
    });
    const res2 = await handleSpatialScan(req2);
    expect(res2.status).toBe(400);

    // NaN coordinates
    const req3 = new Request('http://localhost:3000/api/air-quality/spatial-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'test-session',
        telemetry: { latitude: 'invalid', longitude: 106.8, accuracy: 10 },
        radiusKm: 3,
      }),
    });
    const res3 = await handleSpatialScan(req3);
    expect(res3.status).toBe(400);
  });

  it('validates coordinates on route-check (B4, B5)', async () => {
    // Invalid coordinate
    const reqBad = new Request('http://localhost:3000/api/air-quality/route-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: { latitude: 95, longitude: 106.8 },
        destination: { latitude: -6.2, longitude: 106.8 },
      }),
    });
    const resBad = await handleRouteCheck(reqBad);
    expect(resBad.status).toBe(400);

    // Valid route check
    const reqGood = new Request('http://localhost:3000/api/air-quality/route-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: { latitude: -6.175392, longitude: 106.827153 },
        destination: { latitude: -6.194957, longitude: 106.823063 },
      }),
    });
    const resGood = await handleRouteCheck(reqGood);
    expect(resGood.status).toBe(200);
    const dataGood = await resGood.json();
    expect(dataGood.status).toBe('success');
    expect(dataGood.points).toHaveLength(3);
    expect(dataGood.points[0].pointId).toBe('origin');
    expect(dataGood.points[1].pointId).toBe('midpoint');
    expect(dataGood.points[2].pointId).toBe('destination');
    expect(dataGood.totalDistanceKm).toBeGreaterThan(2.0);
    expect(dataGood.bearingDegrees).toBeGreaterThanOrEqual(0);
  });

  it('requires sessionId for telemetry history and rejects missing (C3)', async () => {
    const reqMissing = new Request('http://localhost:3000/api/telemetry/history');
    const resMissing = await handleTelemetryHistory(reqMissing);
    expect(resMissing.status).toBe(400);

    const reqValid = new Request(
      'http://localhost:3000/api/telemetry/history?sessionId=non-existent-sess'
    );
    const resValid = await handleTelemetryHistory(reqValid);
    expect(resValid.status).toBe(200);
    const dataValid = await resValid.json();
    expect(dataValid.status).toBe('success');
    expect(dataValid.logs).toEqual([]);
  });

  it('runs spatial-scan integration with mock fetch, returns schema, and logs telemetry (B4)', async () => {
    const sessionId = 'test-integration-session';
    const req = new Request('http://localhost:3000/api/air-quality/spatial-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        telemetry: {
          latitude: -6.200000,
          longitude: 106.816666,
          accuracy: 14.5,
          altitude: 18.2,
          heading: 45.0,
          speed: 1.4,
          source: 'WEB_GEOLOCATION',
        },
        radiusKm: 3,
      }),
    });

    const res = await handleSpatialScan(req);
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.status).toBe('success');
    expect(body.gpsDiagnostics.latitude).toBeCloseTo(-6.2, 5);
    expect(body.gpsDiagnostics.signalClass).toBe('GNSS_HIGH');
    expect(body.spatialAnalysis.totalSamplePoints).toBe(17);
    expect(body.spatialAnalysis.recommendedSafeZone).toBeDefined();

    // Verify log is written to SQLite
    const repo = getSpatialRepository();
    const history = repo.getSessionHistory(sessionId);
    expect(history.length).toBeGreaterThanOrEqual(1);
  });
});
