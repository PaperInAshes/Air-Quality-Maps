import { describe, expect, it } from 'vitest';
import { buildRegionInsight } from '../../src/lib/region-insight';

const lowRatios = { pm25: 0.5, pm10: 0.4, co: 0.1, no2: 0.2, o3: 0.6 };
const highPm25 = { ...lowRatios, pm25: 2.7 };
const weather = (over = {}) => ({
  windSpeedMs: 3, windDirectionDeg: 90, windCompass: 'E', precipitationMm: 0, humidityPct: 70, ...over,
});

describe('region insight (penjelasan umum + konteks cuaca)', () => {
  it('memberi label polutan dominan, sumber umum, dan penafian', () => {
    const r = buildRegionInsight({ dominantPollutant: 'pm25', whoRatios: highPm25, weather: null });
    expect(r.dominantLabel).toBe('PM2.5');
    expect(r.exceedsWho).toBe(true);
    expect(r.typicalSources.length).toBeGreaterThan(0);
    expect(r.sourcesDisclaimer).toMatch(/umum/i);
  });

  it('exceedsWho false bila semua rasio di bawah 1', () => {
    const r = buildRegionInsight({ dominantPollutant: 'o3', whoRatios: lowRatios, weather: null });
    expect(r.exceedsWho).toBe(false);
  });

  it('angin lemah (< 2 m/s) menambah catatan penumpukan polutan', () => {
    const r = buildRegionInsight({ dominantPollutant: 'pm25', whoRatios: highPm25, weather: weather({ windSpeedMs: 1.2 }) });
    expect(r.contextNotes.join(' ')).toMatch(/angin lemah/i);
  });

  it('hujan >= 1 mm menambah catatan hujan', () => {
    const r = buildRegionInsight({ dominantPollutant: 'pm25', whoRatios: highPm25, weather: weather({ precipitationMm: 2.4 }) });
    expect(r.contextNotes.join(' ')).toMatch(/hujan/i);
  });

  it('tanpa data cuaca, catatan menyatakan data tidak tersedia', () => {
    const r = buildRegionInsight({ dominantPollutant: 'pm25', whoRatios: highPm25, weather: null });
    expect(r.contextNotes).toContain('Data cuaca tidak tersedia.');
  });

  it('tidak pernah mengklaim penyebab pasti', () => {
    const r = buildRegionInsight({ dominantPollutant: 'pm25', whoRatios: highPm25, weather: weather({ windSpeedMs: 1 }) });
    expect(JSON.stringify(r)).not.toMatch(/penyebab (utama )?(adalah|karena)/i);
  });
});
