'use client';

import React from 'react';
import { formatNumberId } from '@/lib/aqi-display';

export interface StatPollutantItem {
  value: number;
  whoRatio?: number | null;
}

export interface StatRowsProps {
  dominantPollutant: string | null;
  pollutants: {
    pm25?: StatPollutantItem | null;
    pm10?: StatPollutantItem | null;
    co?: StatPollutantItem | null;
    no2?: StatPollutantItem | null;
    o3?: StatPollutantItem | null;
  } | null;
  isLoading?: boolean;
}

const POLLUTANT_META: Array<{ key: 'pm25' | 'pm10' | 'co' | 'no2' | 'o3'; label: string }> = [
  { key: 'pm25', label: 'PM2.5' },
  { key: 'pm10', label: 'PM10' },
  { key: 'co', label: 'CO' },
  { key: 'no2', label: 'NO2' },
  { key: 'o3', label: 'O3' },
];

const DOMINANT_LABELS: Record<string, string> = {
  pm25: 'PM2.5',
  pm10: 'PM10',
  co: 'CO',
  no2: 'NO2',
  o3: 'O3',
};

export default function StatRows({
  dominantPollutant,
  pollutants,
  isLoading = false,
}: StatRowsProps) {
  const dominantLabel = dominantPollutant
    ? DOMINANT_LABELS[dominantPollutant.toLowerCase()] ?? dominantPollutant.toUpperCase()
    : '–';

  return (
    <div className="pointer-events-none mt-4 md:mt-6 border-t border-[var(--line)] pt-3 w-[220px] md:w-[max(240px,clamp(120px,15vw,208px))] space-y-2">
      {/* Dominant pollutant row (always visible on mobile & desktop) */}
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
          Polutan dominan
        </span>
        <span className="text-[15px] font-bold text-[var(--text)]">
          {isLoading ? '–' : dominantLabel}
        </span>
      </div>

      {/* 5 pollutant rows (hidden on mobile < 768px) */}
      <div className="hidden md:flex md:flex-col gap-1.5">
        {POLLUTANT_META.map(({ key, label }) => {
          const item = pollutants?.[key];
          return (
            <div key={key} className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] w-12">
                {label}
              </span>
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-[20px] font-bold leading-none text-[var(--text)]">
                  {!isLoading && item ? formatNumberId(item.value, 1) : '–'}
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  µG/M³
                </span>
                {!isLoading && item && item.whoRatio !== null && item.whoRatio !== undefined && (
                  <span className="text-[11px] text-[var(--muted)]">
                    - {formatNumberId(item.whoRatio, 2)}× WHO
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
