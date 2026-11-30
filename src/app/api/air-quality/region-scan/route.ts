import { NextRequest, NextResponse } from 'next/server';
import { INDONESIA_REGIONS } from '@/data/indonesia-regions';
import { getSpatialRepository } from '@/lib/db';
import { fetchWeatherForRegions } from '@/lib/open-meteo-weather';
import { fetchAirQualityForRegions } from '@/lib/region-air';
import { buildRegionInsight } from '@/lib/region-insight';
import { Bounds, selectRegionsInBounds, validateBounds } from '@/lib/region-scan';

export async function POST(req: NextRequest | Request) {
  try {
    const body = await req.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { status: 'error', message: 'Payload harus berupa JSON objek' },
        { status: 400 }
      );
    }

    const { bounds, zoom } = body as { bounds: unknown; zoom?: number };
    const validation = validateBounds(bounds);

    if (!validation.valid) {
      return NextResponse.json(
        { status: 'error', message: validation.error || 'Bounds peta tidak valid' },
        { status: 400 }
      );
    }

    const validBounds = bounds as Bounds;
    const selectedRegions = selectRegionsInBounds(INDONESIA_REGIONS, validBounds, 120);

    const repo = getSpatialRepository();

    // Parallel fetch of air quality and weather
    const [airResult, weatherMap] = await Promise.all([
      fetchAirQualityForRegions(selectedRegions, repo),
      fetchWeatherForRegions(selectedRegions),
    ]);

    let unavailableCount = 0;

    const formattedRegions = airResult.results.map((item) => {
      const weather = weatherMap.get(item.region.id) ?? null;

      if (item.status === 'unavailable' || !item.assessment) {
        unavailableCount++;
        return {
          id: item.region.id,
          name: item.region.name,
          province: item.region.province,
          type: item.region.type,
          isProvinceCapital: item.region.isProvinceCapital,
          latitude: item.region.latitude,
          longitude: item.region.longitude,
          status: 'unavailable' as const,
          usAqi: null,
          category: 'Tidak Tersedia',
          colorHex: '#94A3B8',
          dominantPollutant: null,
          pollutants: null,
          weather,
          insight: null,
          fetchedAt: null,
          cacheStatus: item.cacheStatus,
        };
      }

      const assessment = item.assessment;
      const whoRatios = {
        pm25: assessment.pollutants.pm25.whoRatio,
        pm10: assessment.pollutants.pm10.whoRatio,
        co: assessment.pollutants.co.whoRatio,
        no2: assessment.pollutants.no2.whoRatio,
        o3: assessment.pollutants.o3.whoRatio,
      };

      const insight = buildRegionInsight({
        dominantPollutant: assessment.dominantPollutant,
        whoRatios,
        weather,
      });

      return {
        id: item.region.id,
        name: item.region.name,
        province: item.region.province,
        type: item.region.type,
        isProvinceCapital: item.region.isProvinceCapital,
        latitude: item.region.latitude,
        longitude: item.region.longitude,
        status: item.status,
        usAqi: assessment.usAqi,
        category: assessment.category,
        colorHex: assessment.colorHex,
        dominantPollutant: assessment.dominantPollutant,
        pollutants: assessment.pollutants,
        weather,
        insight,
        fetchedAt: item.fetchedAt,
        cacheStatus: item.cacheStatus,
      };
    });

    return NextResponse.json({
      status: 'success',
      timestamp: Date.now(),
      bounds: validBounds,
      zoom: zoom ?? null,
      regionCount: formattedRegions.length,
      cacheHitCount: airResult.cacheHitCount,
      cacheMissCount: airResult.cacheMissCount,
      unavailableCount,
      regions: formattedRegions,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Kesalahan server internal';
    return NextResponse.json(
      { status: 'error', message },
      { status: 500 }
    );
  }
}
