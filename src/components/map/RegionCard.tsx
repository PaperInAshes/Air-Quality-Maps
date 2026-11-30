'use client';

import React from 'react';
import { RegionResult } from '@/hooks/useRegionScan';
import { formatNumberId, readableTextColor, visibleOnDark } from '@/lib/aqi-display';
import L from 'leaflet';

interface RegionCardProps {
  region: RegionResult;
  posX: number;
  posY: number;
  isPinned: boolean;
  onClose: () => void;
  mapSize: L.Point;
}

const CARD_WIDTH = 320;
const CARD_HEIGHT_ESTIMATE = 400;
const OFFSET = 12;

export default function RegionCard({
  region,
  posX,
  posY,
  isPinned,
  onClose,
  mapSize,
}: RegionCardProps) {
  let left = posX + OFFSET;
  let top = posY + OFFSET;

  if (left + CARD_WIDTH > mapSize.x - 8) {
    left = posX - CARD_WIDTH - OFFSET;
  }
  if (top + CARD_HEIGHT_ESTIMATE > mapSize.y - 8) {
    top = posY - CARD_HEIGHT_ESTIMATE - OFFSET;
  }
  if (left < 8) left = 8;
  if (top < 8) top = 8;

  const isUnavailable = region.status === 'unavailable';
  const badgeColor = region.colorHex ?? '#10B981';

  return (
    <div
      data-overlay-control="true"
      style={{
        position: 'absolute',
        left,
        top,
        width: CARD_WIDTH,
        zIndex: 2000,
        pointerEvents: isPinned ? 'auto' : 'none',
      }}
      className="bg-[var(--panel)] border border-[var(--line)] rounded text-xs text-[var(--text)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between px-3 py-2 border-b border-[var(--line-soft)]">
        <div>
          <div className="font-semibold text-sm text-[var(--text)]">{region.name}</div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            {region.province}
          </div>
        </div>
        {isPinned && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kartu daerah"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--muted)] hover:text-[var(--text)] ml-2 text-base font-bold leading-none"
            style={{ pointerEvents: 'auto' }}
          >
            ×
          </button>
        )}
      </div>

      {isUnavailable ? (
        <div className="px-3 py-3 text-[var(--muted)]">Data tidak tersedia.</div>
      ) : (
        <div className="px-3 py-2.5 flex flex-col gap-2.5">
          {/* AQI Badge */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="font-bold text-sm px-2 py-0.5 rounded tabular-nums"
              style={{
                backgroundColor: badgeColor,
                color: readableTextColor(badgeColor),
              }}
            >
              AQI {region.usAqi ?? '—'}
            </div>
            <span
              className="text-xs font-semibold"
              style={{ color: visibleOnDark(badgeColor) }}
            >
              {region.category ?? '—'}
            </span>
            {region.status === 'stale' && (
              <span className="text-[11px] text-[#F59E0B] border border-[var(--line)] px-1.5 py-0.5 rounded">
                Data lama
              </span>
            )}
          </div>

          {/* Dominant pollutant */}
          {region.insight && (
            <div className="text-[11px]">
              <span className="uppercase tracking-[0.08em] text-[var(--muted)]">Polutan dominan: </span>
              <span className="font-semibold text-[var(--text)]">{region.insight.dominantLabel}</span>
              {region.insight.exceedsWho && (
                <span className="ml-1 text-[#EF4444]">(melebihi batas WHO)</span>
              )}
            </div>
          )}

          {/* Pollutants table */}
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="text-[var(--muted)] border-b border-[var(--line-soft)]">
                <th className="text-left pb-1 font-semibold">Polutan</th>
                <th className="text-right pb-1 font-semibold">µg/m³</th>
                <th className="text-right pb-1 font-semibold">Sub-Index</th>
                <th className="text-right pb-1 font-semibold">Rasio WHO</th>
              </tr>
            </thead>
            <tbody>
              {(['pm25', 'pm10', 'co', 'no2', 'o3'] as const).map((key) => {
                const labels: Record<string, string> = {
                  pm25: 'PM2.5',
                  pm10: 'PM10',
                  co: 'CO',
                  no2: 'NO2',
                  o3: 'O3',
                };
                const p = region.pollutants[key];
                return (
                  <tr key={key} className="border-b border-[var(--line-soft)] last:border-0">
                    <td className="py-1 font-medium">{labels[key]}</td>
                    <td className="text-right py-1 font-mono tabular-nums">
                      {p ? formatNumberId(p.value, 1) : '—'}
                    </td>
                    <td className="text-right py-1 font-mono tabular-nums text-[var(--muted)]">
                      {p ? p.subIndex : '—'}
                    </td>
                    <td className="text-right py-1 font-mono tabular-nums">
                      {p ? (
                        <span className={p.whoRatio >= 1 ? 'text-[#EF4444] font-semibold' : 'text-[var(--muted)]'}>
                          {formatNumberId(p.whoRatio, 2)}×
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Weather */}
          {region.weather ? (
            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line-soft)] pt-2">
              <div className="font-semibold uppercase tracking-[0.08em] text-[var(--text)] mb-1">
                Kondisi Cuaca
              </div>
              <div className="grid grid-cols-3 gap-x-2 tabular-nums">
                <span>Angin: {formatNumberId(region.weather.windSpeedMs, 1)} m/s {region.weather.windCompass}</span>
                <span>Hujan: {formatNumberId(region.weather.precipitationMm, 1)} mm</span>
                <span>Lembap: {Math.round(region.weather.humidityPct)}%</span>
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-[var(--muted)] border-t border-[var(--line-soft)] pt-2">
              Data cuaca tidak tersedia.
            </div>
          )}

          {/* Typical sources */}
          {region.insight && region.insight.typicalSources.length > 0 && (
            <div className="text-[11px] border-t border-[var(--line-soft)] pt-2">
              <div className="font-semibold uppercase tracking-[0.08em] text-[var(--text)] mb-1">
                Sumber umum polutan ini
              </div>
              <ul className="list-disc list-inside text-[var(--muted)] space-y-0.5">
                {region.insight.typicalSources.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
              <p className="text-[10px] text-[var(--muted)] mt-1 italic">{region.insight.sourcesDisclaimer}</p>
            </div>
          )}

          {/* Context notes */}
          {region.insight && region.insight.contextNotes.length > 0 && (
            <div className="text-[11px] border-t border-[var(--line-soft)] pt-2">
              <div className="font-semibold uppercase tracking-[0.08em] text-[var(--text)] mb-1">
                Konteks cuaca saat ini
              </div>
              <ul className="list-disc list-inside text-[var(--muted)] space-y-0.5">
                {region.insight.contextNotes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Footer */}
          <div className="text-[10px] text-[var(--muted)] border-t border-[var(--line-soft)] pt-1.5 space-y-0.5">
            {region.fetchedAt && (
              <div>
                Diambil{' '}
                {new Date(region.fetchedAt).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {region.status === 'stale' && ' — Data lama (API tidak tersedia)'}
              </div>
            )}
            <div>Titik ini mewakili sel model sekitar 45 km, bukan sensor di lokasi.</div>
          </div>
        </div>
      )}
    </div>
  );
}
