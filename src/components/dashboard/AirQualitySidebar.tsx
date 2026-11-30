'use client';

import React, { useState } from 'react';
import {
  AqiAssessment,
  HourlyTrendItem,
  NormalizedGpsDiagnostics,
  RouteCheckResponse,
  SafeZoneRecommendation,
  ScoredGridPoint,
} from '@/types/geospatial';
import { toCsv, toGeoJson } from '@/lib/export';
import {
  Activity,
  AlertCircle,
  Compass,
  Download,
  FileSpreadsheet,
  Heart,
  Info,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Shield,
  Wind,
} from 'lucide-react';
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

export interface AirQualitySidebarProps {
  diagnostics: NormalizedGpsDiagnostics | null;
  currentAirQuality: AqiAssessment | null;
  safeZone: SafeZoneRecommendation | null;
  gridPoints: ScoredGridPoint[];
  radiusKm: 1 | 3 | 5;
  onRadiusChange: (r: 1 | 3 | 5) => void;
  hourlyTrend: HourlyTrendItem[];
  historyLogs: Array<Record<string, unknown>>;
  isLiveTracking: boolean;
  onToggleLiveTracking: () => void;
  onRefreshGps: () => void;
  isDestinationMode: boolean;
  onToggleDestinationMode: () => void;
  corridorData: RouteCheckResponse | null;
  onSelectHistoryCoord: (lat: number, lon: number) => void;
  isFallbackData?: boolean;
  presets: Array<{ id: string; name: string; latitude: number; longitude: number }>;
  onSelectPreset: (presetId: string) => void;
  isBusy?: boolean;
}

export default function AirQualitySidebar({
  diagnostics,
  currentAirQuality,
  safeZone,
  gridPoints,
  radiusKm,
  onRadiusChange,
  hourlyTrend,
  historyLogs,
  isLiveTracking,
  onToggleLiveTracking,
  onRefreshGps,
  isDestinationMode,
  onToggleDestinationMode,
  corridorData,
  onSelectHistoryCoord,
  isFallbackData = false,
  presets,
  onSelectPreset,
  isBusy = false,
}: AirQualitySidebarProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'radial' | 'corridor' | 'history'>('overview');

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
    const csv = toCsv(historyLogs);
    downloadFile(csv, `air_quality_telemetry_${Date.now()}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleExportGeoJson = () => {
    if (historyLogs.length === 0) return;
    const geoJson = toGeoJson(historyLogs);
    downloadFile(
      geoJson,
      `air_quality_telemetry_${Date.now()}.geojson`,
      'application/geo+json;charset=utf-8;'
    );
  };

  const getSignalBadge = (sigClass?: string) => {
    switch (sigClass) {
      case 'GNSS_HIGH':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#EBF3FB] text-[#1F4E79] border border-[#B8D5F2]">
            Tinggi (GNSS Satelit)
          </span>
        );
      case 'NETWORK_MEDIUM':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#E8F4F8] text-[#136177] border border-[#BCE1EC]">
            Sedang (Jaringan Seluler/Wi-Fi)
          </span>
        );
      case 'IP_COARSE':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
            Rendah (Estimasi IP)
          </span>
        );
      case 'MANUAL_OVERRIDE':
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]">
            Koreksi Manual
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[#F4F4F2] text-[#5C5C58] border border-[#D4D4D0]">
            Tidak Diketahui
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col h-full bg-white text-[#1C1C1A] border-l border-[#D4D4D0] overflow-y-auto">
      {/* Header & Tabs */}
      <div className="border-b border-[#D4D4D0] sticky top-0 bg-white z-20">
        <div className="p-4 pb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wind className="w-5 h-5 text-[#1F4E79]" />
            <h1 className="font-semibold text-base text-[#1C1C1A]">Pemantauan Kualitas Udara</h1>
          </div>
          {isFallbackData && (
            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
              Data Simulasi
            </span>
          )}
        </div>

        {/* Tab Navigation (Text with underline) */}
        <div className="flex px-4 gap-4 text-xs font-medium border-t border-[#F4F4F2]">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-2.5 border-b-2 -mb-[1px] transition ${
              activeTab === 'overview'
                ? 'border-[#1F4E79] text-[#1F4E79] font-semibold'
                : 'border-transparent text-[#5C5C58] hover:text-[#1C1C1A]'
            }`}
          >
            Ringkasan
          </button>
          <button
            onClick={() => setActiveTab('radial')}
            className={`py-2.5 border-b-2 -mb-[1px] transition ${
              activeTab === 'radial'
                ? 'border-[#1F4E79] text-[#1F4E79] font-semibold'
                : 'border-transparent text-[#5C5C58] hover:text-[#1C1C1A]'
            }`}
          >
            Grid Radial ({gridPoints.length})
          </button>
          <button
            onClick={() => setActiveTab('corridor')}
            className={`py-2.5 border-b-2 -mb-[1px] transition ${
              activeTab === 'corridor'
                ? 'border-[#1F4E79] text-[#1F4E79] font-semibold'
                : 'border-transparent text-[#5C5C58] hover:text-[#1C1C1A]'
            }`}
          >
            Rute
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`py-2.5 border-b-2 -mb-[1px] transition ${
              activeTab === 'history'
                ? 'border-[#1F4E79] text-[#1F4E79] font-semibold'
                : 'border-transparent text-[#5C5C58] hover:text-[#1C1C1A]'
            }`}
          >
            Log ({historyLogs.length})
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4 flex-1">
        {/* GPS Diagnostics (Table 2 Columns) */}
        <div className="bg-[#FFFFFF] rounded border border-[#D4D4D0] p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sm text-[#1C1C1A] flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#1F4E79]" />
              Telemetri GPS
            </span>
            {getSignalBadge(diagnostics?.signalClass)}
          </div>

          <table className="w-full text-xs border-collapse">
            <tbody>
              <tr className="border-b border-[#E5E7EB]">
                <td className="py-1.5 text-[#5C5C58]">Lintang</td>
                <td className="py-1.5 text-right font-mono font-medium text-[#1C1C1A]">
                  {diagnostics ? diagnostics.latitude.toFixed(6) : '-'}
                </td>
              </tr>
              <tr className="border-b border-[#E5E7EB]">
                <td className="py-1.5 text-[#5C5C58]">Bujur</td>
                <td className="py-1.5 text-right font-mono font-medium text-[#1C1C1A]">
                  {diagnostics ? diagnostics.longitude.toFixed(6) : '-'}
                </td>
              </tr>
              <tr className="border-b border-[#E5E7EB]">
                <td className="py-1.5 text-[#5C5C58]">Radius Akurasi</td>
                <td className="py-1.5 text-right font-medium text-[#1C1C1A]">
                  ±{diagnostics ? Math.round(diagnostics.accuracyMeters) : 0} meter
                </td>
              </tr>
              <tr>
                <td className="py-1.5 text-[#5C5C58]">Geohash (Level 6)</td>
                <td className="py-1.5 text-right font-mono font-semibold text-[#1F4E79]">
                  {diagnostics ? diagnostics.geohash : '-'}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Action Buttons: Live Tracking & Presets */}
          <div className="flex flex-col gap-2 pt-1">
            <div className="flex gap-2">
              <button
                onClick={onToggleLiveTracking}
                className={`flex-1 py-2 px-3 rounded text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                  isLiveTracking
                    ? 'bg-[#EF4444] text-white border-[#DC2626]'
                    : 'bg-[#F4F4F2] text-[#1C1C1A] border-[#D4D4D0] hover:bg-[#EAEAE6]'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                {isLiveTracking ? 'Live Tracking Aktif' : 'Mulai Live Tracking'}
              </button>
              <button
                onClick={onRefreshGps}
                title="Pindai ulang koordinat"
                className="p-2 rounded bg-[#F4F4F2] hover:bg-[#EAEAE6] text-[#1C1C1A] border border-[#D4D4D0] transition"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {/* Fallback Location Presets */}
            <div className="flex items-center gap-2 text-xs text-[#5C5C58]">
              <span className="whitespace-nowrap">Preset:</span>
              <select
                onChange={(e) => onSelectPreset(e.target.value)}
                className="flex-1 bg-white border border-[#D4D4D0] rounded px-2 py-1.5 text-[#1C1C1A] text-xs focus:outline-none focus:border-[#1F4E79]"
                defaultValue=""
              >
                <option value="" disabled>Pilih Lokasi Acuan...</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <>
            {/* AQI Score Plain Block (Left 6px border) */}
            {isBusy ? (
              <div className="bg-white border border-[#D4D4D0] p-4 rounded animate-pulse">
                <div className="h-4 w-32 bg-[#E5E7EB] rounded mb-2"></div>
                <div className="h-8 w-16 bg-[#E5E7EB] rounded mb-2"></div>
                <div className="h-4 w-24 bg-[#E5E7EB] rounded"></div>
              </div>
            ) : currentAirQuality ? (
              <div
                className="bg-white border border-[#D4D4D0] p-4 rounded"
                style={{ borderLeftWidth: '6px', borderLeftColor: currentAirQuality.colorHex }}
              >
                <div className="text-xs text-[#5C5C58]">Indeks Kualitas Udara (US EPA)</div>
                <div className="text-3xl font-bold text-[#1C1C1A] mt-1">
                  {currentAirQuality.usAqi}
                </div>
                <div className="text-sm font-semibold mt-0.5" style={{ color: currentAirQuality.colorHex }}>
                  {currentAirQuality.category}
                </div>
                <div className="text-xs text-[#5C5C58] mt-2 pt-2 border-t border-[#F4F4F2] flex items-center justify-between">
                  <span>
                    Polutan Dominan: <strong className="font-mono text-[#1C1C1A] uppercase">{currentAirQuality.dominantPollutant}</strong>
                  </span>
                  {currentAirQuality.euAqi !== null && (
                    <span>EU EAQI: <strong>{currentAirQuality.euAqi}</strong></span>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-6 bg-[#F4F4F2] border border-[#D4D4D0] rounded text-center text-[#5C5C58] text-xs">
                Memuat data kualitas udara...
              </div>
            )}

            {/* Safe Zone Alert */}
            {safeZone && (
              <div className="bg-white border border-[#10B981] rounded p-3 text-xs" style={{ borderLeftWidth: '4px' }}>
                <div className="flex items-center gap-1.5 font-semibold text-[#065F46] mb-1">
                  <Shield className="w-4 h-4 text-[#10B981]" />
                  Rekomendasi Zona Lebih Bersih
                </div>
                <p className="text-[#1C1C1A] text-xs leading-relaxed">
                  {safeZone.summary}
                </p>
                {safeZone.pointId !== 'center' && (
                  <div className="mt-2 flex items-center gap-2 text-[11px] font-medium text-[#065F46]">
                    <span>Arah: {safeZone.compassDirection} ({safeZone.bearingDegrees}°)</span>
                    <span>•</span>
                    <span>Jarak: {safeZone.distanceKm} km</span>
                    <span>•</span>
                    <span>AQI: {safeZone.usAqi}</span>
                  </div>
                )}
              </div>
            )}

            {/* 5 Pollutants Table */}
            {currentAirQuality && (
              <div className="space-y-2">
                <div className="font-semibold text-sm text-[#1C1C1A] flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-[#1F4E79]" />
                  Rincian 5 Parameter Polutan
                </div>

                <div className="border border-[#D4D4D0] rounded overflow-hidden">
                  <table className="w-full text-left text-xs border-collapse bg-white">
                    <thead>
                      <tr className="bg-[#F4F4F2] border-b border-[#D4D4D0] text-[#5C5C58]">
                        <th className="p-2 font-semibold">Polutan</th>
                        <th className="p-2 font-semibold">Konsentrasi</th>
                        <th className="p-2 font-semibold">Sub-index</th>
                        <th className="p-2 font-semibold">Rasio WHO</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(currentAirQuality.pollutants).map(([key, item]) => {
                        const ratioPercent = Math.min(100, (item.whoRatio / 3) * 100);
                        return (
                          <tr key={key} className="border-b border-[#E5E7EB] last:border-b-0">
                            <td className="p-2 font-mono font-bold uppercase text-[#1C1C1A]">{key}</td>
                            <td className="p-2 text-[#1C1C1A]">
                              <span className="font-mono font-medium">{item.value}</span>{' '}
                              <span className="text-[10px] text-[#5C5C58]">µg/m³</span>
                            </td>
                            <td className="p-2 font-mono text-[#5C5C58]">{item.subIndex}</td>
                            <td className="p-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`w-7 text-[11px] font-mono ${
                                    item.whoRatio > 1.0 ? 'text-[#EF4444] font-bold' : 'text-[#10B981]'
                                  }`}
                                >
                                  {item.whoRatio}x
                                </span>
                                <div className="flex-1 bg-[#E5E7EB] h-1 rounded overflow-hidden">
                                  <div
                                    className="h-full rounded"
                                    style={{
                                      width: `${ratioPercent}%`,
                                      backgroundColor:
                                        item.whoRatio > 2.0
                                          ? '#EF4444'
                                          : item.whoRatio > 1.0
                                          ? '#F59E0B'
                                          : '#10B981',
                                    }}
                                  />
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Health Recommendations (Plain List with Bold Labels) */}
            {currentAirQuality && (
              <div className="bg-white rounded border border-[#D4D4D0] p-3 space-y-2 text-xs">
                <div className="font-semibold text-sm text-[#1C1C1A] flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-[#EF4444]" />
                  Rekomendasi Aktivitas Kesehatan
                </div>

                <ul className="space-y-1.5 text-xs text-[#1C1C1A]">
                  <li>
                    <strong>Olahraga Luar Ruangan:</strong>{' '}
                    <span className="text-[#5C5C58]">{currentAirQuality.healthRecommendation.outdoorActivity}</span>
                  </li>
                  <li>
                    <strong>Kelompok Sensitif & Anak:</strong>{' '}
                    <span className="text-[#5C5C58]">{currentAirQuality.healthRecommendation.sensitiveGroups}</span>
                  </li>
                  <li>
                    <strong>Perlindungan / Masker:</strong>{' '}
                    <span className="text-[#5C5C58]">{currentAirQuality.healthRecommendation.maskAdvice}</span>
                  </li>
                </ul>
              </div>
            )}

            {/* 24-Hour Recharts Trend Chart (Plain) */}
            {hourlyTrend.length > 0 && (
              <div className="bg-white rounded border border-[#D4D4D0] p-3 space-y-2">
                <div className="font-semibold text-sm text-[#1C1C1A] flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-[#1F4E79]" />
                  Tren AQI & PM (24 Jam + Prakiraan)
                </div>
                <div className="w-full h-44 text-[10px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={hourlyTrend} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#D4D4D0" />
                      <XAxis
                        dataKey="time"
                        tickFormatter={(t) => (t ? t.slice(11, 16) : '')}
                        stroke="#5C5C58"
                        tick={{ fontSize: 9 }}
                      />
                      <YAxis stroke="#5C5C58" tick={{ fontSize: 9 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          border: '1px solid #D4D4D0',
                          borderRadius: '4px',
                          fontSize: '11px',
                          color: '#1C1C1A',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '10px' }} />
                      <Line
                        type="monotone"
                        dataKey="usAqi"
                        name="US AQI"
                        stroke="#F97316"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="pm25"
                        name="PM2.5"
                        stroke="#1F4E79"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="pm10"
                        name="PM10"
                        stroke="#10B981"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-[11px] text-[#5C5C58] text-center">
                  Model CAMS via Open-Meteo • 24 jam historis & 12 jam prakiraan
                </p>
              </div>
            )}
          </>
        )}

        {/* TAB 2: RADIAL GRID POINTS */}
        {activeTab === 'radial' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-sm text-[#1C1C1A]">
                17 Titik Pantau (Radius {radiusKm} km)
              </span>
              <div className="flex gap-1 text-xs">
                {([1, 3, 5] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => onRadiusChange(r)}
                    className={`px-2 py-0.5 rounded font-semibold border ${
                      radiusKm === r
                        ? 'bg-[#1F4E79] text-white border-[#1F4E79]'
                        : 'bg-[#F4F4F2] text-[#5C5C58] border-[#D4D4D0]'
                    }`}
                  >
                    {r}k
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
              {gridPoints.map((pt) => {
                const isSafe = safeZone?.pointId === pt.pointId;
                return (
                  <div
                    key={pt.pointId}
                    className={`p-2 rounded border text-xs flex items-center justify-between transition ${
                      isSafe
                        ? 'bg-[#ECFDF5] border-[#10B981]'
                        : 'bg-white border-[#D4D4D0] hover:bg-[#F4F4F2]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-[#1C1C1A]">
                        <span>{pt.pointId}</span>
                        {isSafe && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-[#10B981] text-white">
                            Zona Aman
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#5C5C58]">
                        {pt.distanceKm.toFixed(2)} km • {pt.compassDirection} ({pt.bearingDegrees}°)
                      </span>
                    </div>

                    <div className="text-right">
                      <span
                        className="px-2 py-0.5 rounded font-bold text-white text-xs inline-block"
                        style={{ backgroundColor: pt.colorHex }}
                      >
                        AQI {pt.usAqi}
                      </span>
                      <span className="text-[11px] text-[#5C5C58] block mt-0.5">
                        PM2.5: {pt.pollutants.pm25}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: CORRIDOR / DESTINATION CHECK */}
        {activeTab === 'corridor' && (
          <div className="space-y-3">
            <div className="bg-white p-3 rounded border border-[#D4D4D0] space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-[#1C1C1A] flex items-center gap-1.5">
                  <Navigation className="w-4 h-4 text-[#1F4E79]" />
                  Mode Cek Tujuan
                </span>
                <button
                  onClick={onToggleDestinationMode}
                  className={`px-2.5 py-1 rounded text-xs font-semibold border transition ${
                    isDestinationMode
                      ? 'bg-[#1F4E79] text-white border-[#1F4E79]'
                      : 'bg-[#F4F4F2] text-[#1C1C1A] border-[#D4D4D0] hover:bg-[#EAEAE6]'
                  }`}
                >
                  {isDestinationMode ? 'Mode Klik Aktif' : 'Aktifkan Mode Klik'}
                </button>
              </div>
              <p className="text-xs text-[#5C5C58] leading-relaxed">
                Saat mode ini aktif, klik titik di peta untuk memeriksa kondisi kualitas udara di titik tujuan dan titik tengah rute perjalanan.
              </p>
            </div>

            {corridorData && corridorData.points && corridorData.points.length === 3 ? (
              <div className="space-y-2 bg-white p-3 rounded border border-[#D4D4D0]">
                <div className="flex justify-between items-center text-xs text-[#5C5C58] pb-2 border-b border-[#D4D4D0]">
                  <span>Jarak Total: <strong className="text-[#1C1C1A]">{corridorData.totalDistanceKm} km</strong></span>
                  <span>Arah: <strong className="text-[#1C1C1A]">{corridorData.compassDirection} ({corridorData.bearingDegrees}°)</strong></span>
                </div>

                <div className="space-y-2 pt-1">
                  {corridorData.points.map((pt) => {
                    const label =
                      pt.pointId === 'origin'
                        ? 'Titik A (Asal)'
                        : pt.pointId === 'midpoint'
                        ? 'Titik M (Koridor Tengah)'
                        : 'Titik B (Tujuan)';
                    return (
                      <div
                        key={pt.pointId}
                        className="bg-[#F4F4F2] p-2.5 rounded border border-[#D4D4D0] flex justify-between items-center text-xs"
                      >
                        <div>
                          <span className="font-semibold text-[#1C1C1A] block">{label}</span>
                          <span className="text-[11px] text-[#5C5C58]">
                            Lat: {pt.latitude.toFixed(4)}, Lon: {pt.longitude.toFixed(4)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span
                            className="px-2 py-0.5 rounded font-bold text-white text-xs inline-block"
                            style={{ backgroundColor: pt.colorHex }}
                          >
                            AQI {pt.usAqi}
                          </span>
                          <span className="text-[11px] text-[#5C5C58] block mt-0.5">
                            PM2.5: {pt.pm25} µg/m³
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-2 rounded bg-[#F4F4F2] border border-[#D4D4D0] text-xs text-[#1C1C1A] mt-2">
                  Selisih AQI Titik Tujuan vs Asal:{' '}
                  <strong>
                    {corridorData.aqiDeltaDestination > 0
                      ? `+${corridorData.aqiDeltaDestination} (Lebih Buruk)`
                      : `${corridorData.aqiDeltaDestination} (Lebih Bersih)`}
                  </strong>
                </div>
              </div>
            ) : (
              <div className="p-6 bg-[#F4F4F2] border border-[#D4D4D0] rounded text-center text-[#5C5C58] text-xs">
                Belum ada titik tujuan yang dipilih. Aktifkan mode klik lalu pilih titik di peta.
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SCAN LOGS & EXPORT */}
        {activeTab === 'history' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                onClick={handleExportCsv}
                disabled={historyLogs.length === 0}
                className="flex-1 py-2 px-2 bg-[#F4F4F2] hover:bg-[#EAEAE6] text-[#1C1C1A] border border-[#D4D4D0] disabled:opacity-40 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Unduh CSV
              </button>
              <button
                onClick={handleExportGeoJson}
                disabled={historyLogs.length === 0}
                className="flex-1 py-2 px-2 bg-[#1F4E79] hover:bg-[#183D5E] text-white disabled:opacity-40 rounded text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh GeoJSON
              </button>
            </div>

            <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
              {historyLogs.length === 0 ? (
                <div className="p-6 text-center text-[#5C5C58] text-xs bg-[#F4F4F2] border border-[#D4D4D0] rounded">
                  Belum ada log pemindaian untuk sesi ini.
                </div>
              ) : (
                historyLogs.map((log, idx) => {
                  const lat = Number(log.latitude);
                  const lon = Number(log.longitude);
                  const aqi = Number(log.us_aqi);
                  const time = log.recorded_at ? new Date(Number(log.recorded_at)).toLocaleTimeString('id-ID') : '-';

                  return (
                    <div
                      key={idx}
                      onClick={() => onSelectHistoryCoord(lat, lon)}
                      className="p-2.5 bg-white hover:bg-[#F4F4F2] rounded border border-[#D4D4D0] cursor-pointer transition text-xs flex justify-between items-center"
                    >
                      <div>
                        <div className="font-semibold text-[#1C1C1A]">
                          {lat.toFixed(4)}, {lon.toFixed(4)}
                        </div>
                        <span className="text-[11px] text-[#5C5C58]">
                          {time} • Akurasi ±{Math.round(Number(log.accuracy_m))}m
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="px-2 py-0.5 rounded font-bold bg-[#F4F4F2] text-[#1C1C1A] border border-[#D4D4D0] text-xs">
                          AQI {aqi}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Footer Attribution & Notice */}
      <div className="p-3 border-t border-[#D4D4D0] text-[11px] text-[#5C5C58] space-y-1 bg-[#F4F4F2]">
        <p className="flex items-center gap-1 text-[#1C1C1A] font-medium">
          <Info className="w-3.5 h-3.5 text-[#1F4E79]" />
          <span>Data: CAMS ENSEMBLE via Open-Meteo</span>
        </p>
        <p className="leading-tight text-[#5C5C58]">
          Resolusi model global ±11–45 km. Estimasi kualitas udara di radius 1–5 km dapat bersifat homogen karena resolusi grid model atmosfer.
        </p>
      </div>
    </div>
  );
}
