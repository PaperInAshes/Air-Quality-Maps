'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AqiAssessment,
  HourlyTrendItem,
  NormalizedGpsDiagnostics,
  RouteCheckResponse,
  SafeZoneRecommendation,
  ScoredGridPoint,
} from '@/types/geospatial';
import { RegionResult, RegionScanData } from '@/hooks/useRegionScan';
import { toCsv, toGeoJson } from '@/lib/export';
import { formatNumberId, readableTextColor, visibleOnDark } from '@/lib/aqi-display';
import { DESIGN_TOKENS } from '@/lib/design-tokens';
import RegionTable from '@/components/dashboard/RegionTable';
import { X } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export type DrawerTab = 'overview' | 'radial' | 'corridor' | 'history' | 'region';

export interface DetailDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  returnFocusRef?: React.RefObject<HTMLButtonElement | null>;
  activeTab: DrawerTab;
  onTabChange: (tab: DrawerTab) => void;
  diagnostics: NormalizedGpsDiagnostics | null;
  currentAirQuality: AqiAssessment | null;
  safeZone: SafeZoneRecommendation | null;
  gridPoints: ScoredGridPoint[];
  radiusKm: 1 | 3 | 5;
  onRadiusChange: (r: 1 | 3 | 5) => void;
  hourlyTrend: HourlyTrendItem[];
  historyLogs: Array<Record<string, unknown>>;
  isDestinationMode: boolean;
  onToggleDestinationMode: () => void;
  corridorData: RouteCheckResponse | null;
  onSelectHistoryCoord: (lat: number, lon: number) => void;
  isFallbackData?: boolean;
  isBusy?: boolean;
  scanMode: 'local' | 'region';
  regionScanData: RegionScanData | null;
  selectedRegionId?: string | null;
  onSelectRegion?: (region: RegionResult) => void;
  lastFetchedTime: string | null;
}

function getSignalBadgeText(sigClass?: string): string {
  switch (sigClass) {
    case 'GNSS_HIGH':
      return 'Tinggi (GNSS)';
    case 'NETWORK_MEDIUM':
      return 'Sedang (Jaringan)';
    case 'IP_COARSE':
      return 'Rendah (IP)';
    case 'MANUAL_OVERRIDE':
      return 'Manual';
    default:
      return 'Tidak Diketahui';
  }
}

export default function DetailDrawer({
  isOpen,
  onClose,
  returnFocusRef,
  activeTab,
  onTabChange,
  diagnostics,
  currentAirQuality,
  safeZone,
  gridPoints,
  radiusKm,
  onRadiusChange,
  hourlyTrend,
  historyLogs,
  isDestinationMode,
  onToggleDestinationMode,
  corridorData,
  onSelectHistoryCoord,
  isFallbackData = false,
  isBusy = false,
  scanMode,
  regionScanData,
  selectedRegionId = null,
  onSelectRegion,
  lastFetchedTime,
}: DetailDrawerProps) {
  const [sheetExpanded, setSheetExpanded] = useState<boolean>(false);
  const touchStartYRef = useRef<number | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      returnFocusRef?.current?.focus();
    }
  }, [isOpen, returnFocusRef]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    if (historyLogs.length === 0) return;
    downloadFile(toCsv(historyLogs), `air_quality_telemetry_${Date.now()}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportGeoJson = () => {
    if (historyLogs.length === 0) return;
    downloadFile(
      toGeoJson(historyLogs),
      `air_quality_telemetry_${Date.now()}.geojson`,
      'application/geo+json;charset=utf-8;'
    );
  };

  const handleSheetPointerDown = (e: React.PointerEvent) => {
    touchStartYRef.current = e.clientY;
  };

  const handleSheetPointerUp = (e: React.PointerEvent) => {
    if (touchStartYRef.current === null) return;
    const dy = e.clientY - touchStartYRef.current;
    touchStartYRef.current = null;
    if (dy < -30) {
      setSheetExpanded(true);
    } else if (dy > 30) {
      if (sheetExpanded) setSheetExpanded(false);
      else onClose();
    } else {
      setSheetExpanded((prev) => !prev);
    }
  };

  const tabs: Array<{ id: DrawerTab; label: string }> = [
    { id: 'overview', label: 'Ringkasan' },
    { id: 'radial', label: `Grid Radial (${gridPoints.length})` },
    { id: 'corridor', label: 'Rute' },
    { id: 'history', label: `Log (${historyLogs.length})` },
    ...(scanMode === 'region'
      ? [{ id: 'region' as const, label: `Daerah${regionScanData ? ` (${regionScanData.regionCount})` : ''}` }]
      : []),
  ];

  return (
    <aside
      role="dialog"
      aria-label="Panel detail kualitas udara"
      className={`fixed z-30 pointer-events-auto bg-[var(--panel)] text-[var(--text)] flex flex-col
        inset-x-0 bottom-0 border-t border-[var(--line)] ${sheetExpanded ? 'h-[85vh]' : 'h-[35vh]'}
        md:inset-y-0 md:left-0 md:right-auto md:h-auto md:w-[340px] lg:w-[380px] md:border-t-0 md:border-r md:border-[var(--line)]`}
    >
      {/* Mobile Bottom-Sheet Drag/Tap Handle */}
      <button
        type="button"
        onPointerDown={handleSheetPointerDown}
        onPointerUp={handleSheetPointerUp}
        aria-label={sheetExpanded ? 'Perkecil panel detail' : 'Perbesar panel detail'}
        className="md:hidden w-full min-h-[44px] flex flex-col items-center justify-center border-b border-[var(--line-soft)] shrink-0"
      >
        <span className="w-10 h-1 bg-white/40 rounded-full" />
        <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] mt-1">
          {sheetExpanded ? 'Geser turun untuk perkecil' : 'Geser naik untuk detail'}
        </span>
      </button>

      {/* Drawer Header */}
      <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-base font-semibold text-[var(--text)]">Detail Kualitas Udara</h2>
          <p className="text-[11px] text-[var(--muted)]">
            {lastFetchedTime ? `Data diperbarui ${lastFetchedTime} (cache 15 menit)` : 'Menunggu data...'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isFallbackData && (
            <span className="px-2 py-0.5 border border-[var(--line)] rounded text-[11px] text-[#F59E0B]">
              Data Simulasi
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel detail"
            className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center border border-[var(--line)] rounded text-[var(--text)] hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <nav
        aria-label="Tab detail"
        className="flex px-4 gap-4 overflow-x-auto border-b border-[var(--line)] shrink-0"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`min-h-[44px] py-2 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap border-b-2 -mb-[1px] transition-colors ${
                isActive
                  ? 'border-[var(--text)] text-[var(--text)]'
                  : 'border-transparent text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 text-sm">
        {/* TAB 1: RINGKASAN */}
        {activeTab === 'overview' && (
          <>
            {/* AQI Summary */}
            <section className="pb-4 border-b border-[var(--line-soft)]">
              {isBusy ? (
                <div className="animate-pulse space-y-2 py-2">
                  <div className="h-3 w-32 bg-white/10 rounded" />
                  <div className="h-8 w-20 bg-white/10 rounded" />
                  <div className="h-3 w-40 bg-white/10 rounded" />
                </div>
              ) : currentAirQuality ? (
                <div
                  className="pl-3"
                  style={{ borderLeft: `4px solid ${visibleOnDark(currentAirQuality.colorHex)}` }}
                >
                  <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                    Indeks Kualitas Udara (US AQI)
                  </div>
                  <div className="text-3xl font-bold tabular-nums text-[var(--text)] mt-1">
                    {currentAirQuality.usAqi}
                  </div>
                  <div
                    className="text-sm font-semibold mt-0.5"
                    style={{ color: visibleOnDark(currentAirQuality.colorHex) }}
                  >
                    {currentAirQuality.category}
                  </div>
                  <div className="text-xs text-[var(--muted)] mt-2 flex items-center justify-between">
                    <span>
                      Polutan Dominan:{' '}
                      <strong className="font-mono uppercase text-[var(--text)]">
                        {currentAirQuality.dominantPollutant}
                      </strong>
                    </span>
                    {currentAirQuality.euAqi !== null && (
                      <span>
                        EU EAQI: <strong className="text-[var(--text)]">{currentAirQuality.euAqi}</strong>
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)]">Memuat data kualitas udara...</p>
              )}
            </section>

            {/* Safe Zone */}
            {safeZone && (
              <section className="pb-4 border-b border-[var(--line-soft)] space-y-1 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  Rekomendasi Zona Lebih Bersih
                </div>
                <p className="text-[var(--text)] leading-relaxed">{safeZone.summary}</p>
                {safeZone.pointId !== 'center' && (
                  <p className="text-[var(--muted)] font-mono">
                    {safeZone.compassDirection} ({safeZone.bearingDegrees}°) · {formatNumberId(safeZone.distanceKm, 2)} km · AQI {safeZone.usAqi}
                  </p>
                )}
              </section>
            )}

            {/* 5 Pollutants Table */}
            {currentAirQuality && (
              <section className="pb-4 border-b border-[var(--line-soft)] space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  Rincian 5 Parameter Polutan
                </div>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-[var(--muted)] text-left">
                      <th className="py-1.5 font-semibold">Polutan</th>
                      <th className="py-1.5 font-semibold text-right">Konsentrasi</th>
                      <th className="py-1.5 font-semibold text-right">Sub-index</th>
                      <th className="py-1.5 font-semibold text-right">Rasio WHO</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(currentAirQuality.pollutants).map(([key, item]) => (
                      <tr key={key} className="border-b border-[var(--line-soft)] last:border-b-0">
                        <td className="py-2 font-mono font-semibold uppercase text-[var(--text)]">{key}</td>
                        <td className="py-2 text-right font-mono tabular-nums text-[var(--text)]">
                          {formatNumberId(item.value, 1)}{' '}
                          <span className="text-[10px] text-[var(--muted)]">µg/m³</span>
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-[var(--muted)]">
                          {item.subIndex}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          <span className={item.whoRatio >= 1 ? 'text-[#EF4444] font-semibold' : 'text-[var(--muted)]'}>
                            {formatNumberId(item.whoRatio, 2)}×
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* Health Recommendations */}
            {currentAirQuality && (
              <section className="pb-4 border-b border-[var(--line-soft)] space-y-2 text-xs">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  Rekomendasi Kesehatan
                </div>
                <ul className="space-y-1.5">
                  <li>
                    <strong className="text-[var(--text)]">Olahraga Luar Ruangan:</strong>{' '}
                    <span className="text-[var(--muted)]">{currentAirQuality.healthRecommendation.outdoorActivity}</span>
                  </li>
                  <li>
                    <strong className="text-[var(--text)]">Kelompok Sensitif:</strong>{' '}
                    <span className="text-[var(--muted)]">{currentAirQuality.healthRecommendation.sensitiveGroups}</span>
                  </li>
                  <li>
                    <strong className="text-[var(--text)]">Masker:</strong>{' '}
                    <span className="text-[var(--muted)]">{currentAirQuality.healthRecommendation.maskAdvice}</span>
                  </li>
                </ul>
              </section>
            )}

            {/* GPS Telemetry Table */}
            <section className="pb-4 border-b border-[var(--line-soft)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  Telemetri GPS
                </span>
                <span className="text-[11px] px-2 py-0.5 border border-[var(--line)] rounded text-[var(--text)]">
                  {getSignalBadgeText(diagnostics?.signalClass)}
                </span>
              </div>
              <table className="w-full text-xs border-collapse">
                <tbody>
                  <tr className="border-b border-[var(--line-soft)]">
                    <td className="py-1.5 text-[var(--muted)]">Lintang</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      {diagnostics ? diagnostics.latitude.toFixed(6) : '-'}
                    </td>
                  </tr>
                  <tr className="border-b border-[var(--line-soft)]">
                    <td className="py-1.5 text-[var(--muted)]">Bujur</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      {diagnostics ? diagnostics.longitude.toFixed(6) : '-'}
                    </td>
                  </tr>
                  <tr className="border-b border-[var(--line-soft)]">
                    <td className="py-1.5 text-[var(--muted)]">Radius Akurasi</td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      ±{diagnostics ? Math.round(diagnostics.accuracyMeters) : 0} m
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1.5 text-[var(--muted)]">Geohash (Level 6)</td>
                    <td className="py-1.5 text-right font-mono">{diagnostics ? diagnostics.geohash : '-'}</td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* Recharts Trend Chart */}
            {hourlyTrend.length > 0 && (
              <section className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  Tren AQI & PM (24 Jam + Prakiraan)
                </div>
                <div className="w-full h-44 text-[10px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={hourlyTrend} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={DESIGN_TOKENS.lineSoft} />
                      <XAxis
                        dataKey="time"
                        tickFormatter={(t) => (t ? t.slice(11, 16) : '')}
                        stroke={DESIGN_TOKENS.muted}
                        tick={{ fontSize: 9, fill: DESIGN_TOKENS.muted }}
                      />
                      <YAxis stroke={DESIGN_TOKENS.muted} tick={{ fontSize: 9, fill: DESIGN_TOKENS.muted }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: DESIGN_TOKENS.panel,
                          border: `1px solid ${DESIGN_TOKENS.line}`,
                          borderRadius: '4px',
                          fontSize: '11px',
                          color: DESIGN_TOKENS.text,
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '10px', color: DESIGN_TOKENS.text }} />
                      <Line
                        type="monotone"
                        dataKey="usAqi"
                        name="US AQI"
                        stroke={DESIGN_TOKENS.white}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="pm25"
                        name="PM2.5"
                        stroke={DESIGN_TOKENS.chartPm25}
                        strokeWidth={1.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="pm10"
                        name="PM10"
                        stroke={DESIGN_TOKENS.chartPm10}
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}
          </>
        )}

        {/* TAB 2: GRID RADIAL */}
        {activeTab === 'radial' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--line-soft)] pb-2">
              <span className="text-xs font-semibold">17 Titik Pantau (Radius {radiusKm} km)</span>
              <div className="flex gap-1">
                {([1, 3, 5] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onRadiusChange(r)}
                    className={`min-w-[44px] min-h-[36px] px-2 rounded text-xs font-semibold border ${
                      radiusKm === r
                        ? 'bg-white/15 border-white text-[var(--text)]'
                        : 'bg-[var(--bg)] border-[var(--line)] text-[var(--muted)]'
                    }`}
                  >
                    {r} km
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[var(--line-soft)]">
              {gridPoints.map((pt) => {
                const isSafe = safeZone?.pointId === pt.pointId;
                return (
                  <div key={pt.pointId} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-[var(--text)] flex items-center gap-2">
                        <span>{pt.pointId}</span>
                        {isSafe && (
                          <span className="px-1.5 py-0.5 rounded border border-[var(--line)] text-[10px] text-[var(--text)]">
                            Zona Aman
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[var(--muted)] font-mono">
                        {formatNumberId(pt.distanceKm, 2)} km · {pt.compassDirection} ({pt.bearingDegrees}°)
                      </span>
                    </div>
                    <div className="text-right">
                      <span
                        className="px-2 py-0.5 rounded font-bold text-xs inline-block tabular-nums"
                        style={{
                          backgroundColor: pt.colorHex,
                          color: readableTextColor(pt.colorHex),
                        }}
                      >
                        AQI {pt.usAqi}
                      </span>
                      <span className="text-[11px] text-[var(--muted)] block mt-0.5 font-mono">
                        PM2.5: {formatNumberId(pt.pollutants.pm25, 1)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: RUTE */}
        {activeTab === 'corridor' && (
          <div className="space-y-4 text-xs">
            <div className="pb-3 border-b border-[var(--line-soft)] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">Mode Cek Tujuan</span>
                <button
                  type="button"
                  onClick={onToggleDestinationMode}
                  className={`min-h-[44px] px-3 py-1.5 rounded text-xs font-semibold border transition-colors ${
                    isDestinationMode
                      ? 'bg-white/15 border-white text-[var(--text)]'
                      : 'bg-[var(--bg)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {isDestinationMode ? 'Mode Klik Aktif' : 'Aktifkan Mode Klik'}
                </button>
              </div>
              <p className="text-[var(--muted)] leading-relaxed">
                Saat mode ini aktif, klik kiri di peta untuk memeriksa kualitas udara titik tujuan dan titik tengah rute.
              </p>
            </div>

            {corridorData && corridorData.points && corridorData.points.length === 3 ? (
              <div className="space-y-3">
                <div className="flex justify-between text-[var(--muted)] pb-2 border-b border-[var(--line-soft)]">
                  <span>
                    Jarak Total: <strong className="text-[var(--text)]">{formatNumberId(corridorData.totalDistanceKm, 2)} km</strong>
                  </span>
                  <span>
                    Arah: <strong className="text-[var(--text)]">{corridorData.compassDirection} ({corridorData.bearingDegrees}°)</strong>
                  </span>
                </div>

                <div className="divide-y divide-[var(--line-soft)]">
                  {corridorData.points.map((pt) => {
                    const label =
                      pt.pointId === 'origin'
                        ? 'Titik A (Asal)'
                        : pt.pointId === 'midpoint'
                        ? 'Titik M (Tengah)'
                        : 'Titik B (Tujuan)';
                    return (
                      <div key={pt.pointId} className="py-2 flex justify-between items-center">
                        <div>
                          <div className="font-semibold text-[var(--text)]">{label}</div>
                          <div className="text-[11px] font-mono text-[var(--muted)]">
                            {pt.latitude.toFixed(4)}, {pt.longitude.toFixed(4)}
                          </div>
                        </div>
                        <div className="text-right">
                          <span
                            className="px-2 py-0.5 rounded font-bold text-xs inline-block tabular-nums"
                            style={{
                              backgroundColor: pt.colorHex,
                              color: readableTextColor(pt.colorHex),
                            }}
                          >
                            AQI {pt.usAqi}
                          </span>
                          <div className="text-[11px] text-[var(--muted)] mt-0.5 font-mono">
                            PM2.5: {formatNumberId(pt.pm25, 1)} µg/m³
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-[var(--line-soft)]">
                  Selisih AQI Tujuan vs Asal:{' '}
                  <strong>
                    {corridorData.aqiDeltaDestination > 0
                      ? `+${corridorData.aqiDeltaDestination} (Lebih Buruk)`
                      : `${corridorData.aqiDeltaDestination} (Lebih Bersih)`}
                  </strong>
                </div>
              </div>
            ) : (
              <p className="text-[var(--muted)] py-4">
                Belum ada titik tujuan yang dipilih. Aktifkan mode klik lalu klik peta.
              </p>
            )}
          </div>
        )}

        {/* TAB 4: LOG */}
        {activeTab === 'history' && (
          <div className="space-y-3 text-xs">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={historyLogs.length === 0}
                className="flex-1 min-h-[44px] py-2 px-3 bg-[var(--bg)] border border-[var(--line)] rounded font-semibold hover:bg-white/10 disabled:opacity-40 transition-colors"
              >
                Unduh CSV
              </button>
              <button
                type="button"
                onClick={handleExportGeoJson}
                disabled={historyLogs.length === 0}
                className="flex-1 min-h-[44px] py-2 px-3 bg-[var(--bg)] border border-[var(--line)] rounded font-semibold hover:bg-white/10 disabled:opacity-40 transition-colors"
              >
                Unduh GeoJSON
              </button>
            </div>

            {historyLogs.length === 0 ? (
              <p className="text-[var(--muted)] py-4">Belum ada log pemindaian untuk sesi ini.</p>
            ) : (
              <div className="divide-y divide-[var(--line-soft)]">
                {historyLogs.map((log, idx) => {
                  const lat = Number(log.latitude);
                  const lon = Number(log.longitude);
                  const aqi = Number(log.us_aqi);
                  const time = log.recorded_at ? new Date(Number(log.recorded_at)).toLocaleTimeString('id-ID') : '-';
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onSelectHistoryCoord(lat, lon)}
                      className="w-full py-2.5 text-left flex justify-between items-center hover:bg-white/5 transition-colors"
                    >
                      <div>
                        <div className="font-mono font-semibold text-[var(--text)]">
                          {lat.toFixed(4)}, {lon.toFixed(4)}
                        </div>
                        <span className="text-[11px] text-[var(--muted)]">
                          {time} · Akurasi ±{Math.round(Number(log.accuracy_m))}m
                        </span>
                      </div>
                      <span className="px-2 py-0.5 rounded border border-[var(--line)] font-mono font-bold tabular-nums">
                        AQI {aqi}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 5: DAERAH (Region mode only) */}
        {activeTab === 'region' && scanMode === 'region' && (
          <RegionTable
            regions={regionScanData?.regions ?? []}
            selectedRegionId={selectedRegionId}
            onSelectRegion={(region) => onSelectRegion?.(region)}
          />
        )}
      </div>

      {/* Footer Attribution & Model Resolution Notice */}
      <footer className="px-4 py-3 border-t border-[var(--line)] text-[11px] text-[var(--muted)] space-y-1 shrink-0 bg-[var(--bg)]">
        <p className="font-medium text-[var(--text)]">Data: CAMS ENSEMBLE via Open-Meteo</p>
        <p className="leading-snug">
          Resolusi model sekitar 11–45 km di luar Eropa. Nilai di radius mikro dapat bersifat homogen.
        </p>
        {scanMode === 'region' && (
          <p className="leading-snug">Penjelasan sumber polutan bersifat umum, bukan hasil deteksi di lokasi.</p>
        )}
      </footer>
    </aside>
  );
}
