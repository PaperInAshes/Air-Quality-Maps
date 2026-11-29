import { NextResponse } from 'next/server';
import { getSpatialRepository } from '@/lib/db';
import {
  bearingToCompass,
  calculateBearingDegrees,
  calculateMidpoint,
  encodeGeohash,
  haversineDistanceKm,
} from '@/lib/geodesy';
import { validateCoordinates } from '@/lib/gps-filter';
import { fetchAirQualityForPoints } from '@/lib/open-meteo-client';
import { RadialGridPoint } from '@/types/geospatial';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || !body.origin || !body.destination) {
      return NextResponse.json(
        { status: 'error', message: 'Parameter origin dan destination diperlukan' },
        { status: 400 }
      );
    }

    const { origin, destination } = body;
    const valOrigin = validateCoordinates(origin.latitude, origin.longitude);
    if (!valOrigin.valid) {
      return NextResponse.json(
        { status: 'error', message: `Origin: ${valOrigin.error}` },
        { status: 400 }
      );
    }

    const valDest = validateCoordinates(destination.latitude, destination.longitude);
    if (!valDest.valid) {
      return NextResponse.json(
        { status: 'error', message: `Destination: ${valDest.error}` },
        { status: 400 }
      );
    }

    const originCoords = {
      latitude: Number(origin.latitude),
      longitude: Number(origin.longitude),
    };
    const destCoords = {
      latitude: Number(destination.latitude),
      longitude: Number(destination.longitude),
    };

    const midCoords = calculateMidpoint(originCoords, destCoords);
    const totalDistanceKm = haversineDistanceKm(originCoords, destCoords);
    const bearingDegrees = calculateBearingDegrees(originCoords, destCoords);
    const compassDirection = bearingToCompass(bearingDegrees);

    const points: RadialGridPoint[] = [
      {
        pointId: 'origin',
        latitude: originCoords.latitude,
        longitude: originCoords.longitude,
        geohash: encodeGeohash(originCoords.latitude, originCoords.longitude, 6),
        distanceKm: 0,
        bearingDegrees: 0,
        compassDirection: 'CENTER',
      },
      {
        pointId: 'midpoint',
        latitude: midCoords.latitude,
        longitude: midCoords.longitude,
        geohash: encodeGeohash(midCoords.latitude, midCoords.longitude, 6),
        distanceKm: Number((totalDistanceKm / 2).toFixed(2)),
        bearingDegrees: Number(bearingDegrees.toFixed(1)),
        compassDirection,
      },
      {
        pointId: 'destination',
        latitude: destCoords.latitude,
        longitude: destCoords.longitude,
        geohash: encodeGeohash(destCoords.latitude, destCoords.longitude, 6),
        distanceKm: Number(totalDistanceKm.toFixed(2)),
        bearingDegrees: Number(bearingDegrees.toFixed(1)),
        compassDirection,
      },
    ];

    const repo = getSpatialRepository();
    const scanResult = await fetchAirQualityForPoints(points, repo);

    const originPoint = scanResult.scoredPoints.find((p) => p.pointId === 'origin')!;
    const midPoint = scanResult.scoredPoints.find((p) => p.pointId === 'midpoint')!;
    const destPoint = scanResult.scoredPoints.find((p) => p.pointId === 'destination')!;

    return NextResponse.json({
      status: 'success',
      totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
      bearingDegrees: Number(bearingDegrees.toFixed(1)),
      compassDirection,
      points: [
        {
          pointId: 'origin',
          latitude: originPoint.latitude,
          longitude: originPoint.longitude,
          usAqi: originPoint.usAqi,
          pm25: originPoint.pollutants.pm25,
          category: originPoint.category,
          colorHex: originPoint.colorHex,
        },
        {
          pointId: 'midpoint',
          latitude: midPoint.latitude,
          longitude: midPoint.longitude,
          usAqi: midPoint.usAqi,
          pm25: midPoint.pollutants.pm25,
          category: midPoint.category,
          colorHex: midPoint.colorHex,
        },
        {
          pointId: 'destination',
          latitude: destPoint.latitude,
          longitude: destPoint.longitude,
          usAqi: destPoint.usAqi,
          pm25: destPoint.pollutants.pm25,
          category: destPoint.category,
          colorHex: destPoint.colorHex,
        },
      ],
      aqiDeltaDestination: destPoint.usAqi - originPoint.usAqi,
    });
  } catch (error) {
    const errMessage = error instanceof Error ? error.message : 'Internal Server Error';
    return NextResponse.json({ status: 'error', message: errMessage }, { status: 500 });
  }
}
