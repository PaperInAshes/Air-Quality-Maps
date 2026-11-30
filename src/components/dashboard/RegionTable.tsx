'use client';

import React from 'react';
import { RegionResult } from '@/hooks/useRegionScan';
import { readableTextColor } from '@/lib/aqi-display';

interface RegionTableProps {
  regions: RegionResult[];
  selectedRegionId?: string | null;
  onSelectRegion: (region: RegionResult) => void;
}

export default function RegionTable({
  regions,
  selectedRegionId = null,
  onSelectRegion,
}: RegionTableProps) {
  const available = regions.filter((r) => r.status !== 'unavailable' && r.usAqi !== null);
  const unavailableCount = regions.length - available.length;

  const sorted = [...available].sort((a, b) => (b.usAqi ?? 0) - (a.usAqi ?? 0));
  const highest = sorted[0];
  const lowest = sorted[sorted.length - 1];

  return (
    <div className="flex flex-col gap-3 text-xs">
      {/* Summary */}
      {highest && lowest && (
        <div className="text-[11px] text-[var(--muted)] border-b border-[var(--line-soft)] pb-2">
          Tertinggi:{' '}
          <span className="font-semibold text-[var(--text)]">
            {highest.name} (AQI {highest.usAqi})
          </span>{' '}
          | Terendah:{' '}
          <span className="font-semibold text-[var(--text)]">
            {lowest.name} (AQI {lowest.usAqi})
          </span>
        </div>
      )}

      {unavailableCount > 0 && (
        <div className="text-[11px] text-[#F59E0B] border border-[var(--line)] rounded px-2.5 py-1.5">
          {unavailableCount} dari {regions.length} daerah tidak tersedia
        </div>
      )}

      {/* Table */}
      <div className="overflow-auto max-h-[55vh] border border-[var(--line)] rounded">
        <table className="w-full text-[11px] border-collapse">
          <thead className="bg-[var(--bg)] sticky top-0">
            <tr className="text-[var(--muted)] text-left border-b border-[var(--line)]">
              <th className="px-2 py-2 font-semibold">Daerah</th>
              <th className="px-2 py-2 font-semibold">Provinsi</th>
              <th className="px-2 py-2 font-semibold text-right">AQI</th>
              <th className="px-2 py-2 font-semibold">Polutan</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((region) => {
              const isSelected = region.id === selectedRegionId;
              const badgeBg = region.colorHex ?? '#10B981';
              return (
                <tr
                  key={region.id}
                  className={`border-b border-[var(--line-soft)] last:border-0 cursor-pointer transition-colors ${
                    isSelected ? 'bg-white/15' : 'hover:bg-white/5'
                  }`}
                  onClick={() => onSelectRegion(region)}
                >
                  <td className="px-2 py-2 font-medium text-[var(--text)]">{region.name}</td>
                  <td className="px-2 py-2 text-[var(--muted)]">{region.province}</td>
                  <td className="px-2 py-2 text-right">
                    <span
                      className="inline-block font-bold px-1.5 py-0.5 rounded text-[10px] tabular-nums"
                      style={{
                        backgroundColor: badgeBg,
                        color: readableTextColor(badgeBg),
                      }}
                    >
                      {region.usAqi}
                    </span>
                  </td>
                  <td className="px-2 py-2 text-[var(--muted)]">
                    {region.insight?.dominantLabel ?? region.dominantPollutant ?? '—'}
                  </td>
                </tr>
              );
            })}
            {regions
              .filter((r) => r.status === 'unavailable')
              .map((region) => (
                <tr
                  key={region.id}
                  className="border-b border-[var(--line-soft)] last:border-0 opacity-50"
                >
                  <td className="px-2 py-2 text-[var(--muted)]">{region.name}</td>
                  <td className="px-2 py-2 text-[var(--muted)]">{region.province}</td>
                  <td className="px-2 py-2 text-right text-[var(--muted)]">—</td>
                  <td className="px-2 py-2 text-[var(--muted)]">Tidak tersedia</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
