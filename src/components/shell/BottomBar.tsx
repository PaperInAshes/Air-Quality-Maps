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
                  className="liquid-glass-btn min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition-colors"
                >
                  Kembali ke titik lokal
                </button>
                {showRescanRegion && onScanRegion && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={onScanRegion}
                    className="liquid-glass-btn min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[var(--text)] disabled:opacity-40 transition-colors"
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
                  className="liquid-glass-btn min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[var(--text)] disabled:opacity-40 transition-colors"
                >
                  Pindai seluruh area
                </button>
              )
            )}
          </div>
        )}

        <div className="liquid-glass px-3 py-2.5">
          <div className="grid grid-cols-6 h-2.5 w-[264px] sm:w-[288px] rounded-full overflow-hidden border border-white/20">
            {LEGEND_ITEMS.map((item) => (
              <div
                key={item.range}
                style={{ backgroundColor: item.color }}
                title={`${item.range} ${item.label}`}
              />
            ))}
          </div>
          <div className="grid grid-cols-6 w-[264px] sm:w-[288px] text-[9.5px] text-[var(--text)] opacity-85 text-center font-mono mt-1.5 tabular-nums whitespace-nowrap">
            {LEGEND_ITEMS.map((item) => (
              <span key={item.range}>{item.range}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Center: Map Control Guide (only >= 1280px) */}
      <div className="hidden xl:block pointer-events-none liquid-glass px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] text-center">
        Klik kiri: pindah titik · Klik kanan + seret: geser peta · Scroll: zoom
      </div>

      {/* Right: Heatmap Parameter, Opacity, Radius */}
      <div className="pointer-events-auto liquid-glass px-3 py-2.5 flex flex-wrap items-center gap-3">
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
            className="min-h-[44px] md:min-h-[36px] bg-black/30 border border-white/20 rounded-xl px-2.5 py-1 text-xs text-[var(--text)] focus:outline-none focus:border-white"
          >
            <option value="usAqi" className="bg-[var(--panel)]">US AQI</option>
            <option value="pm25" className="bg-[var(--panel)]">PM2.5</option>
            <option value="pm10" className="bg-[var(--panel)]">PM10</option>
            <option value="co" className="bg-[var(--panel)]">CO</option>
            <option value="no2" className="bg-[var(--panel)]">NO2</option>
            <option value="o3" className="bg-[var(--panel)]">O3</option>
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
                className={`min-w-[44px] min-h-[44px] md:min-h-[36px] px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                  radiusKm === r
                    ? 'bg-white/20 text-[var(--text)] border-white/60'
                    : 'bg-black/25 text-[var(--muted)] border-white/15 hover:text-[var(--text)] hover:bg-white/10'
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
