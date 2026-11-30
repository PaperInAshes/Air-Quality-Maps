export type PollutantKey = 'pm25' | 'pm10' | 'co' | 'no2' | 'o3';

export interface RegionWeather {
  windSpeedMs: number;
  windDirectionDeg: number;
  windCompass: string;
  precipitationMm: number;
  humidityPct: number;
}

export interface BuildRegionInsightInput {
  dominantPollutant: PollutantKey;
  whoRatios: Record<PollutantKey, number>;
  weather: RegionWeather | null;
}

export interface RegionInsight {
  dominantLabel: string;
  exceedsWho: boolean;
  typicalSources: string[];
  sourcesDisclaimer: string;
  contextNotes: string[];
}

const POLLUTANT_LABELS: Record<PollutantKey, string> = {
  pm25: 'PM2.5',
  pm10: 'PM10',
  co: 'CO',
  no2: 'NO2',
  o3: 'O3',
};

const TYPICAL_SOURCES: Record<PollutantKey, string[]> = {
  pm25: [
    'Pembakaran bahan bakar kendaraan bermotor dan transportasi',
    'Aktivitas industri dan pembangkit listrik',
    'Pembakaran biomassa, sampah, atau vegetasi terbuka',
    'Debu halus dan partikel sekunder dari reaksi atmosferik',
  ],
  pm10: [
    'Debu jalan raya dan partikel gesekan ban/rem kendaraan',
    'Aktivitas konstruksi, penggalian, dan industri material',
    'Debu tanah kering yang terbawa embusan angin',
    'Abu dari pembakaran material terbuka',
  ],
  co: [
    'Pembakaran bahan bakar fosil yang tidak sempurna pada mesin kendaraan bermotor',
    'Proses industri pengolahan logam dan manufaktur',
    'Pembakaran limbah atau biomassa dalam kondisi oksigen terbatas',
  ],
  no2: [
    'Gas buang knalpot kendaraan bermotor bertemperatur tinggi',
    'Pembangkit listrik termal dan boiler industri',
    'Peralatan pemanas berbahan bakar gas atau minyak',
  ],
  o3: [
    'Polutan sekunder yang terbentuk dari reaksi fotokimia antara NOx dan senyawa organik volatil (VOC)',
    'Terbentuk secara alami di bawah paparan radiasi sinar ultraviolet matahari yang terik',
  ],
};

const SOURCES_DISCLAIMER =
  'Daftar di atas adalah sumber umum polutan dan bukan hasil deteksi atau verifikasi spesifik di lokasi ini.';

export const WIND_WEAK_THRESHOLD_MS = 2.0;
export const WIND_STRONG_THRESHOLD_MS = 5.0;
export const RAIN_THRESHOLD_MM = 1.0;

export function buildRegionInsight(input: BuildRegionInsightInput): RegionInsight {
  const { dominantPollutant, whoRatios, weather } = input;
  const dominantLabel = POLLUTANT_LABELS[dominantPollutant] || dominantPollutant.toUpperCase();
  const typicalSources = TYPICAL_SOURCES[dominantPollutant] || [];

  // Exceeds WHO if any pollutant ratio > 1.0
  const exceedsWho = Object.values(whoRatios).some((ratio) => ratio > 1.0);

  const contextNotes: string[] = [];

  if (!weather) {
    contextNotes.push('Data cuaca tidak tersedia.');
  } else {
    // Wind conditions
    if (weather.windSpeedMs < WIND_WEAK_THRESHOLD_MS) {
      contextNotes.push(
        `Kondisi angin lemah (${weather.windSpeedMs.toFixed(1)} m/s dari arah ${weather.windCompass}) berpotensi mengurangi sirkulasi dan memperlambat pembauran polutan di permukaan tanah.`
      );
    } else if (weather.windSpeedMs >= WIND_STRONG_THRESHOLD_MS) {
      contextNotes.push(
        `Kecepatan angin cukup tinggi (${weather.windSpeedMs.toFixed(1)} m/s dari arah ${weather.windCompass}) mendukung dispersi dan pengenceran polutan ke wilayah sekitar.`
      );
    } else {
      contextNotes.push(
        `Kecepatan angin berada di kisaran sedang (${weather.windSpeedMs.toFixed(1)} m/s dari arah ${weather.windCompass}).`
      );
    }

    // Precipitation conditions
    if (weather.precipitationMm >= RAIN_THRESHOLD_MM) {
      contextNotes.push(
        `Kondisi hujan (${weather.precipitationMm.toFixed(1)} mm) membantu pengendapan dan pembersihan partikel polutan dari udara (wet scavenging).`
      );
    }

    // Humidity conditions
    if (weather.humidityPct >= 85) {
      contextNotes.push(
        `Kelembapan udara tinggi (${Math.round(weather.humidityPct)}%) dapat meningkatkan pembentukan aerosol sekunder.`
      );
    }
  }

  if (!exceedsWho) {
    contextNotes.push('Konsentrasi seluruh parameter polutan saat ini berada di bawah ambang batas pedoman WHO.');
  }

  return {
    dominantLabel,
    exceedsWho,
    typicalSources,
    sourcesDisclaimer: SOURCES_DISCLAIMER,
    contextNotes,
  };
}
