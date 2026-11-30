import {
  AqiAssessment,
  DominantPollutant,
  HealthRecommendation,
  PollutantDetail,
  RawPollutants,
  SafeZoneRecommendation,
  ScoredGridPoint,
} from '../types/geospatial';

interface Breakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

const BREAKPOINTS_PM25: Breakpoint[] = [
  { cLow: 0.0, cHigh: 12.0, iLow: 0, iHigh: 50 },
  { cLow: 12.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 150.4, iLow: 151, iHigh: 200 },
  { cLow: 150.5, cHigh: 250.4, iLow: 201, iHigh: 300 },
  { cLow: 250.5, cHigh: 350.4, iLow: 301, iHigh: 400 },
  { cLow: 350.5, cHigh: 500.4, iLow: 401, iHigh: 500 },
];

const BREAKPOINTS_PM10: Breakpoint[] = [
  { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
  { cLow: 55, cHigh: 154, iLow: 51, iHigh: 100 },
  { cLow: 155, cHigh: 254, iLow: 101, iHigh: 150 },
  { cLow: 255, cHigh: 354, iLow: 151, iHigh: 200 },
  { cLow: 355, cHigh: 424, iLow: 201, iHigh: 300 },
  { cLow: 425, cHigh: 504, iLow: 301, iHigh: 400 },
  { cLow: 505, cHigh: 604, iLow: 401, iHigh: 500 },
];

const BREAKPOINTS_CO: Breakpoint[] = [
  { cLow: 0.0, cHigh: 4.4, iLow: 0, iHigh: 50 },
  { cLow: 4.5, cHigh: 9.4, iLow: 51, iHigh: 100 },
  { cLow: 9.5, cHigh: 12.4, iLow: 101, iHigh: 150 },
  { cLow: 12.5, cHigh: 15.4, iLow: 151, iHigh: 200 },
  { cLow: 15.5, cHigh: 30.4, iLow: 201, iHigh: 300 },
  { cLow: 30.5, cHigh: 40.4, iLow: 301, iHigh: 400 },
  { cLow: 40.5, cHigh: 50.4, iLow: 401, iHigh: 500 },
];

const BREAKPOINTS_NO2: Breakpoint[] = [
  { cLow: 0, cHigh: 53, iLow: 0, iHigh: 50 },
  { cLow: 54, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 101, cHigh: 360, iLow: 101, iHigh: 150 },
  { cLow: 361, cHigh: 649, iLow: 151, iHigh: 200 },
  { cLow: 650, cHigh: 1249, iLow: 201, iHigh: 300 },
  { cLow: 1250, cHigh: 1649, iLow: 301, iHigh: 400 },
  { cLow: 1650, cHigh: 2049, iLow: 401, iHigh: 500 },
];

const BREAKPOINTS_O3: Breakpoint[] = [
  { cLow: 0.0, cHigh: 0.054, iLow: 0, iHigh: 50 },
  { cLow: 0.055, cHigh: 0.07, iLow: 51, iHigh: 100 },
  { cLow: 0.071, cHigh: 0.085, iLow: 101, iHigh: 150 },
  { cLow: 0.086, cHigh: 0.105, iLow: 151, iHigh: 200 },
  { cLow: 0.106, cHigh: 0.2, iLow: 201, iHigh: 300 },
];

/**
 * Calculates piecewise linear EPA AQI sub-index.
 */
function interpolateSubIndex(conc: number, table: Breakpoint[], decimals: number = 0): number {
  if (!Number.isFinite(conc) || conc <= 0) return 0;

  // Truncate to EPA breakpoint precision so values in fractional gaps (e.g. 12.05) match the lower bucket
  const factor = Math.pow(10, decimals);
  const truncated = Math.floor(conc * factor) / factor;

  for (const bp of table) {
    if (truncated >= bp.cLow && truncated <= bp.cHigh) {
      const idx =
        ((bp.iHigh - bp.iLow) / (bp.cHigh - bp.cLow)) * (truncated - bp.cLow) + bp.iLow;
      return Math.round(idx);
    }
  }

  // If higher than highest breakpoint, extrapolate or clamp
  const last = table[table.length - 1];
  if (truncated > last.cHigh) {
    const idx =
      ((last.iHigh - last.iLow) / (last.cHigh - last.cLow)) * (truncated - last.cLow) +
      last.iLow;
    return Math.round(idx);
  }

  return 0;
}

export function calculateSubIndexPm25(concUgM3: number): number {
  return interpolateSubIndex(concUgM3, BREAKPOINTS_PM25, 1);
}

export function calculateSubIndexPm10(concUgM3: number): number {
  return interpolateSubIndex(concUgM3, BREAKPOINTS_PM10, 0);
}

export function calculateSubIndexCo(concUgM3: number): number {
  // Convert µg/m³ to ppm (divide by 1145)
  const ppm = concUgM3 / 1145;
  return interpolateSubIndex(ppm, BREAKPOINTS_CO, 1);
}

export function calculateSubIndexNo2(concUgM3: number): number {
  // Convert µg/m³ to ppb (divide by 1.88)
  const ppb = concUgM3 / 1.88;
  return interpolateSubIndex(ppb, BREAKPOINTS_NO2, 0);
}

export function calculateSubIndexO3(concUgM3: number): number {
  // Convert µg/m³ to ppm (divide by 1960)
  const ppm = concUgM3 / 1960;
  if (ppm > 0.2) {
    return 301;
  }
  return interpolateSubIndex(ppm, BREAKPOINTS_O3, 3);
}

export function getAqiCategory(usAqi: number): {
  category: string;
  colorHex: string;
} {
  if (usAqi <= 50) {
    return { category: 'Baik', colorHex: '#10B981' };
  }
  if (usAqi <= 100) {
    return { category: 'Sedang', colorHex: '#F59E0B' };
  }
  if (usAqi <= 150) {
    return {
      category: 'Tidak Sehat bagi Kelompok Sensitif',
      colorHex: '#F97316',
    };
  }
  if (usAqi <= 200) {
    return { category: 'Tidak Sehat', colorHex: '#EF4444' };
  }
  if (usAqi <= 300) {
    return { category: 'Sangat Tidak Sehat', colorHex: '#8B5CF6' };
  }
  return { category: 'Berbahaya', colorHex: '#7F1D1D' };
}

export function getHealthRecommendation(category: string): HealthRecommendation {
  switch (category) {
    case 'Baik':
      return {
        outdoorActivity:
          'Sangat aman untuk seluruh aktivitas olahraga dan komuter luar ruangan.',
        sensitiveGroups: 'Tidak ada batasan aktivitas untuk kelompok sensitif.',
        maskAdvice: 'Tidak diperlukan masker.',
      };
    case 'Sedang':
      return {
        outdoorActivity: 'Aman untuk aktivitas luar ruangan umum.',
        sensitiveGroups:
          'Kelompok sangat sensitif disarankan mengurangi durasi aktivitas berat.',
        maskAdvice: 'Masker opsional bagi individu yang sensitif terhadap debu.',
      };
    case 'Tidak Sehat bagi Kelompok Sensitif':
      return {
        outdoorActivity:
          'Kurangi intensitas dan durasi olahraga berat di luar ruangan.',
        sensitiveGroups:
          'Anak-anak, lansia, dan penderita asma wajib membatasi paparan luar ruangan.',
        maskAdvice:
          'Disarankan menggunakan masker medis atau KN95 saat berada di dekat jalan raya.',
      };
    case 'Tidak Sehat':
      return {
        outdoorActivity: 'Hindari olahraga berat di luar ruangan.',
        sensitiveGroups:
          'Kelompok rentan sebaiknya tetap berada di dalam ruangan.',
        maskAdvice:
          'Gunakan masker respirator (KN95/N95) saat berada di luar.',
      };
    case 'Sangat Tidak Sehat':
      return {
        outdoorActivity: 'Batalkan seluruh aktivitas luar ruangan.',
        sensitiveGroups:
          'Tetap di dalam ruangan dengan ventilasi tertutup dan air purifier.',
        maskAdvice:
          'Wajib mengenakan masker respirator KN95/N95 bila terpaksa keluar.',
      };
    case 'Berbahaya':
    default:
      return {
        outdoorActivity:
          'Kondisi darurat kesehatan; hindari paparan udara luar sama sekali.',
        sensitiveGroups:
          'Semua kelompok wajib berada di dalam ruangan aman berpenyaring udara.',
        maskAdvice:
          'Wajib masker respirator dengan segel rapat jika keluar ruangan.',
      };
  }
}

/**
 * Calculates US EPA AQI assessment across all 5 criteria pollutants.
 */
export function calculateAqiAssessment(
  pollutants: RawPollutants,
  opts?: { euAqi?: number | null }
): AqiAssessment {
  const subPm25 = calculateSubIndexPm25(pollutants.pm25);
  const subPm10 = calculateSubIndexPm10(pollutants.pm10);
  const subCo = calculateSubIndexCo(pollutants.co);
  const subNo2 = calculateSubIndexNo2(pollutants.no2);
  const subO3 = calculateSubIndexO3(pollutants.o3);

  const subIndices: Record<DominantPollutant, number> = {
    pm25: subPm25,
    pm10: subPm10,
    o3: subO3,
    no2: subNo2,
    co: subCo,
  };

  let dominantPollutant: DominantPollutant = 'pm25';
  let maxAqi = -1;

  // Order priority: pm25, pm10, o3, no2, co
  const priorityOrder: DominantPollutant[] = ['pm25', 'pm10', 'o3', 'no2', 'co'];
  for (const pol of priorityOrder) {
    if (subIndices[pol] > maxAqi) {
      maxAqi = subIndices[pol];
      dominantPollutant = pol;
    }
  }

  const usAqi = maxAqi >= 0 ? maxAqi : 0;
  const { category, colorHex } = getAqiCategory(usAqi);
  const healthRecommendation = getHealthRecommendation(category);
  const heatmapIntensity = Number(Math.min(1.0, usAqi / 200).toFixed(2));

  const pollutantDetails: Record<DominantPollutant, PollutantDetail> = {
    pm25: {
      value: pollutants.pm25,
      unit: 'µg/m³',
      subIndex: subPm25,
      whoRatio: Number((pollutants.pm25 / 15).toFixed(2)),
    },
    pm10: {
      value: pollutants.pm10,
      unit: 'µg/m³',
      subIndex: subPm10,
      whoRatio: Number((pollutants.pm10 / 45).toFixed(2)),
    },
    co: {
      value: pollutants.co,
      unit: 'µg/m³',
      subIndex: subCo,
      whoRatio: Number((pollutants.co / 4000).toFixed(2)),
    },
    no2: {
      value: pollutants.no2,
      unit: 'µg/m³',
      subIndex: subNo2,
      whoRatio: Number((pollutants.no2 / 25).toFixed(2)),
    },
    o3: {
      value: pollutants.o3,
      unit: 'µg/m³',
      subIndex: subO3,
      whoRatio: Number((pollutants.o3 / 100).toFixed(2)),
    },
  };

  return {
    usAqi,
    euAqi: opts?.euAqi ?? null,
    category,
    colorHex,
    dominantPollutant,
    heatmapIntensity,
    pollutants: pollutantDetails,
    healthRecommendation,
  };
}

/**
 * Identifies the best safe zone among radial sampling grid points compared to the center point.
 */
export function findRecommendedSafeZone(
  centerPoint: ScoredGridPoint,
  allPoints: ScoredGridPoint[]
): SafeZoneRecommendation {
  let bestPoint = centerPoint;

  for (const pt of allPoints) {
    if (pt.usAqi < bestPoint.usAqi) {
      bestPoint = pt;
    } else if (pt.usAqi === bestPoint.usAqi && pt.distanceKm < bestPoint.distanceKm) {
      bestPoint = pt;
    }
  }

  const aqiDelta = bestPoint.usAqi - centerPoint.usAqi;
  const { category, colorHex } = getAqiCategory(bestPoint.usAqi);

  let summary = 'Tidak ada perbedaan berarti di radius ini';
  if (aqiDelta <= -5 && centerPoint.usAqi > 0) {
    const cleanerPercent = Math.round((Math.abs(aqiDelta) / centerPoint.usAqi) * 100);
    summary = `Udara ${cleanerPercent}% lebih bersih pada jarak ${bestPoint.distanceKm.toFixed(
      2
    )} km ke arah ${bestPoint.compassDirection}.`;
  }

  return {
    pointId: bestPoint.pointId,
    latitude: bestPoint.latitude,
    longitude: bestPoint.longitude,
    distanceKm: Number(bestPoint.distanceKm.toFixed(2)),
    bearingDegrees: bestPoint.bearingDegrees,
    compassDirection: bestPoint.compassDirection,
    usAqi: bestPoint.usAqi,
    aqiDelta,
    category,
    colorHex,
    summary,
  };
}
