'use client';

import React from 'react';
import { PollutantParameter } from '@/components/map/AirQualityMap';

export interface BottomBarProps {
  selectedParameter: PollutantParameter;
  onParameterChange: (param: PollutantParameter) => void;
  opacity: number;
  onOpacityChange: (opacity: number) => void;
  radiusKm: 1 | 3 | 5;
  onRadiusChange: (radius: 1 | 3 | 5) => void;
  scanMode: 'local' | 'region';
  currentZoom: number;
  isBusy: boolean;
  showRescanRegion?: boolean;
  onScanRegion?: () => void;
  onExitRegionMode?: () => void;
}

const LEGEND_ITEMS = [
  { color: '#10B981', range: '0-50', label: 'Baik' },
  { color: '#F59E0B', range: '51-100', label: 'Sedang' },
  { color: '#F97316', range: '101-150', label: 'Sensitif' },
  { color: '#EF4444', range: '151-200', label: 'Tidak Sehat' },
  { color: '#8B5CF6', range: '201-300', label: 'Sangat Tidak Sehat' },
  { color: '#7F1D1D', range: '>300', label: 'Berbahaya' },
] as const;

export default function BottomBar({
  selectedParameter,
  onParameterChange,
  opacity,
  onOpacityChange,
  radiusKm,
  onRadiusChange,
  scanMode,
  currentZoom,
  isBusy,
  showRescanRegion = false,
  onScanRegion,
  onExitRegionMode,
}: BottomBarProps) {
  const showRegionButton = currentZoom <= 9 && scanMode === 'local';

  return (
    <div className="fixed bottom-[28px] left-4 right-4 z-10 pointer-events-none flex flex-col md:flex-row md:items-end justify-between gap-2">
      {/* Left: Region Scan action + 6-segment AQI Legend */}
      <div className="pointer-events-auto flex flex-col items-start gap-2">
        {(showRegionButton || scanMode === 'region') && (
          <div className="flex flex-wrap items-center gap-2">
            {scanMode === 'region' ? (
              <>
                <button
                  type="button"
                  onClick={onExitRegionMode}
                  className="min-h-[44px] px-3 py-2 bg-[var(--panel)] border border-[var(--line)] rounded text-xs font-semibold text-[var(--text)] hover:bg-white/10 transition-colors"
                >
                  Kembali ke titik lokal
                </button>
                {showRescanRegion && onScanRegion && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onScanRegion}
                    className="min-h-[44px] px-3 py-2 bg-[var(--panel)] border border-[var(--line)] rounded text-xs font-semibold text-[var(--text)] hover:bg-white/10 disabled:opacity-40 transition-colors"
                  >
                    Pindai ulang area ini
                  </button>
                )}
              </>
            ) : (
              onScanRegion && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={onScanRegion}
                  className="min-h-[44px] px-3 py-2 bg-[var(--panel)] border border-[var(--line)] rounded text-xs font-semibold text-[var(--text)] hover:bg-white/10 disabled:opacity-40 transition-colors"
                >
                  Pindai seluruh area
                </button>
              )
            )}
          </div>
        )}

        <div className="bg-[var(--panel)] border border-[var(--line)] rounded px-2.5 py-2">
          <div className="grid grid-cols-6 h-2.5 w-60 sm:w-64 rounded-sm overflow-hidden border border-[var(--line-soft)]">
            {LEGEND_ITEMS.map((item) => (
              <div
                key={item.range}
                style={{ backgroundColor: item.color }}
                title={`${item.range} ${item.label}`}
              />
            ))}
          </div>
          <div className="grid grid-cols-6 w-60 sm:w-64 text-[10px] text-[var(--muted)] text-center font-mono mt-1 tabular-nums">
            {LEGEND_ITEMS.map((item) => (
              <span key={item.range}>{item.range}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Center: Map Control Guide (only >= 1280px) */}
      <div className="hidden xl:block pointer-events-none text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] pb-1 text-center">
        Klik kiri: pindah titik · Klik kanan + seret: geser peta · Scroll: zoom
      </div>

      {/* Right: Heatmap Parameter, Opacity, Radius */}
      <div className="pointer-events-auto bg-[var(--panel)] border border-[var(--line)] rounded px-2.5 py-2 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <label
            htmlFor="heatmap-param-select"
            className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]"
          >
            Lapisan
          </label>
          <select
            id="heatmap-param-select"
            value={selectedParameter}
            onChange={(e) => onParameterChange(e.target.value as PollutantParameter)}
            className="min-h-[44px] md:min-h-[36px] bg-[var(--bg)] border border-[var(--line)] rounded px-2 py-1 text-xs text-[var(--text)] focus:outline-none focus:border-white"
          >
            <option value="usAqi">US AQI</option>
            <option value="pm25">PM2.5</option>
            <option value="pm10">PM10</option>
            <option value="co">CO</option>
            <option value="no2">NO2</option>
            <option value="o3">O3</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="heatmap-opacity-range"
            className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]"
          >
            Opasitas
          </label>
          <input
            id="heatmap-opacity-range"
            type="range"
            min="0.1"
            max="0.9"
            step="0.05"
            value={opacity}
            onChange={(e) => onOpacityChange(parseFloat(e.target.value))}
            className="w-20 accent-white cursor-pointer"
          />
          <span className="text-xs font-mono tabular-nums text-[var(--text)] w-8 text-right">
            {Math.round(opacity * 100)}%
          </span>
        </div>

        {scanMode === 'local' && (
          <div className="flex items-center gap-1" role="group" aria-label="Radius pemantauan">
            {([1, 3, 5] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onRadiusChange(r)}
                className={`min-w-[44px] min-h-[44px] md:min-h-[36px] px-2 rounded text-xs font-semibold border transition-colors ${
                  radiusKm === r
                    ? 'bg-white/15 text-[var(--text)] border-white'
                    : 'bg-[var(--bg)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--text)]'
                }`}
              >
                {r} km
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
