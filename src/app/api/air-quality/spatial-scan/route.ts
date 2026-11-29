import { NextResponse } from 'next/server';
import { calculateAqiAssessment, findRecommendedSafeZone } from '@/lib/aqi-calculator';
import { getSpatialRepository } from '@/lib/db';
import { generateRadialGrid } from '@/lib/geodesy';
import { normalizeGpsTelemetry, validateCoordinates } from '@/lib/gps-filter';
import { fetchAirQualityForPoints } from '@/lib/open-meteo-client';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || !body.telemetry) {
      return NextResponse.json(
        { status: 'error', message: 'Request body atau telemetry tidak valid' },
        { status: 400 }
      );
    }

    const { latitude, longitude, accuracy, altitude, heading, speed, isManualOverride } =
      body.telemetry;

    const coordVal = validateCoordinates(latitude, longitude);
    if (!coordVal.valid) {
      return NextResponse.json(
        { status: 'error', message: coordVal.error || 'Koordinat tidak valid' },
        { status: 400 }
      );
    }

    const rawAccuracy =
      typeof accuracy === 'number' && !Number.isNaN(accuracy) && accuracy >= 0
        ? accuracy
        : 20;

    const rawTelemetry = {
      latitude: Number(latitude),
      longitude: Number(longitude),
      accuracy: rawAccuracy,
      altitude: typeof altitude === 'number' ? altitude : null,
      heading: typeof heading === 'number' ? heading : null,
      speed: typeof speed === 'number' ? speed : null,
      isManualOverride: Boolean(isManualOverride),
      timestamp: Date.now(),
    };

    const diagnostics = normalizeGpsTelemetry(rawTelemetry);

    const allowedRadii = [1, 3, 5] as const;
    const radiusKm = (allowedRadii.includes(body.radiusKm) ? body.radiusKm : 3) as 1 | 3 | 5;

    const grid = generateRadialGrid(
      { latitude: diagnostics.latitude, longitude: diagnostics.longitude },
      radiusKm
    );

    const repo = getSpatialRepository();
    const scanResult = await fetchAirQualityForPoints(grid, repo);

    const centerPoint = scanResult.scoredPoints[0];
    const safeZone = findRecommendedSafeZone(centerPoint, scanResult.scoredPoints);

    const currentAirQuality = calculateAqiAssessment(centerPoint.pollutants);

    const sessionId = body.sessionId || 'anonymous-session';
    repo.insertTelemetryLog({
      sessionId,
      diagnostics,
      searchRadiusKm: radiusKm,
      assessment: currentAirQuality,
      safeZone: {
        latitude: safeZone.latitude,
        longitude: safeZone.longitude,
        usAqi: safeZone.usAqi,
      },
    });

    return NextResponse.json({
      status: 'success',
      timestamp: new Date().toISOString(),
      gpsDiagnostics: diagnostics,
      currentAirQuality,
      spatialAnalysis: {
        radiusKm,
        totalSamplePoints: scanResult.scoredPoints.length,
        cacheHitCount: scanResult.cacheHitCount,
        cacheMissCount: scanResult.cacheMissCount,
        fetchedGeohashCount: scanResult.fetchedGeohashCount,
        recommendedSafeZone: safeZone,
        gridPoints: scanResult.scoredPoints,
      },
      hourlyTrend: scanResult.hourlyTrend,
      isFallbackData: scanResult.isFallbackData,
    });
  } catch (error) {
    const errMessage = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ status: 'error', message: errMessage }, { status: 500 });
  }
}
