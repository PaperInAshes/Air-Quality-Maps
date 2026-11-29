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
  AlertTriangle,
  ArrowRight,
  Compass,
  Download,
  FileSpreadsheet,
  Heart,
  History,
  Info,
  Layers,
  MapPin,
  Navigation,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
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
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/40">
            Tinggi (GNSS Satelit)
          </span>
        );
      case 'NETWORK_MEDIUM':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-400 border border-sky-500/40">
            Sedang (Jaringan Seluler/Wi-Fi)
          </span>
        );
      case 'IP_COARSE':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/40">
            Rendah (Estimasi IP)
          </span>
        );
      case 'MANUAL_OVERRIDE':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
            Koreksi Manual
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-700 text-slate-300">
            Tidak Diketahui
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 border-l border-slate-800 shadow-2xl overflow-y-auto">
      {/* Header & Tabs */}
      <div className="p-4 border-b border-slate-800 sticky top-0 bg-slate-900/95 backdrop-blur z-20">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Wind className="w-5 h-5 text-blue-400" />
            <h1 className="font-bold text-sm tracking-wide text-white">LBS Air Analytics</h1>
          </div>
          {isFallbackData && (
            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
              Data Simulasi
            </span>
          )}
        </div>

        {/* Tab Navigation */}
        <div className="flex bg-slate-800/80 p-1 rounded-lg gap-1 text-xs">
          <button
            onClick={() => setActiveTab('overview')}
            className={`flex-1 py-1.5 rounded-md font-medium transition ${
              activeTab === 'overview'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Ringkasan
          </button>
          <button
            onClick={() => setActiveTab('radial')}
            className={`flex-1 py-1.5 rounded-md font-medium transition ${
              activeTab === 'radial'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Grid Radial ({gridPoints.length})
          </button>
          <button
            onClick={() => setActiveTab('corridor')}
            className={`flex-1 py-1.5 rounded-md font-medium transition ${
              activeTab === 'corridor'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Rute
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-1.5 rounded-md font-medium transition ${
              activeTab === 'history'
                ? 'bg-blue-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Log ({historyLogs.length})
          </button>
        </div>
      </div>

      <div className="p-4 space-y-4 flex-1">
        {/* GPS Diagnostics Card (FR-A01) */}
        <div className="bg-slate-800/60 rounded-xl p-3 border border-slate-700/60 shadow">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-rose-400" />
              Telemetri GPS
            </span>
            {getSignalBadge(diagnostics?.signalClass)}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs mb-3">
            <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Lintang (Latitude)</span>
              <span className="font-mono font-medium text-slate-200">
                {diagnostics ? diagnostics.latitude.toFixed(6) : '-'}
              </span>
            </div>
            <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Bujur (Longitude)</span>
              <span className="font-mono font-medium text-slate-200">
                {diagnostics ? diagnostics.longitude.toFixed(6) : '-'}
              </span>
            </div>
            <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Radius Akurasi</span>
              <span className="font-semibold text-slate-200">
                ±{diagnostics ? Math.round(diagnostics.accuracyMeters) : 0} meter
              </span>
            </div>
            <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
              <span className="text-[10px] text-slate-400 block">Geohash (Level 6)</span>
              <span className="font-mono font-semibold text-blue-400">
                {diagnostics ? diagnostics.geohash : '-'}
              </span>
            </div>
          </div>

          {/* Action Buttons: Live Tracking & Presets */}
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <button
                onClick={onToggleLiveTracking}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                  isLiveTracking
                    ? 'bg-rose-600 text-white shadow-lg animate-pulse'
                    : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                {isLiveTracking ? 'Live Tracking Aktif' : 'Mulai Live Tracking'}
              </button>
              <button
                onClick={onRefreshGps}
                title="Pindai ulang koordinat"
                className="p-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 transition"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            {/* Fallback Location Presets (FR-A02) */}
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span className="text-[11px] whitespace-nowrap">Preset:</span>
              <select
                onChange={(e) => onSelectPreset(e.target.value)}
                className="flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-slate-200 text-xs focus:outline-none focus:border-blue-500"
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
            {/* AQI Score Banner (FR-B02) */}
            {currentAirQuality ? (
              <div
                className="rounded-xl p-4 text-white shadow-lg relative overflow-hidden transition"
                style={{ backgroundColor: currentAirQuality.colorHex }}
              >
                <div className="relative z-10 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider font-semibold opacity-90 block">
                      Indeks Kualitas Udara (US EPA)
                    </span>
                    <div className="text-4xl font-extrabold tracking-tight mt-0.5">
                      {currentAirQuality.usAqi}
                    </div>
                    <div className="text-xs font-bold mt-1 opacity-95">
                      {currentAirQuality.category}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] opacity-80 block">Polutan Dominan</span>
                    <span className="text-lg font-mono font-bold uppercase">
                      {currentAirQuality.dominantPollutant}
                    </span>
                    {currentAirQuality.euAqi !== null && (
                      <span className="text-[10px] block opacity-85 mt-1">
                        EU EAQI: {currentAirQuality.euAqi}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-6 bg-slate-800/40 rounded-xl text-center text-slate-400 text-xs">
                Memuat data kualitas udara...
              </div>
            )}

            {/* Safe Zone Alert (FR-A03) */}
            {safeZone && (
              <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-3 shadow text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-400 mb-1">
                  <Shield className="w-4 h-4" />
                  Rekomendasi Zona Lebih Bersih
                </div>
                <p className="text-slate-300 text-[11px] leading-relaxed">
                  {safeZone.summary}
                </p>
                {safeZone.pointId !== 'center' && (
                  <div className="mt-2 flex items-center gap-2 text-[10px] font-semibold text-emerald-300">
                    <span>Arah: {safeZone.compassDirection} ({safeZone.bearingDegrees}°)</span>
                    <span>•</span>
                    <span>Jarak: {safeZone.distanceKm} km</span>
                    <span>•</span>
                    <span>AQI: {safeZone.usAqi}</span>
                  </div>
                )}
              </div>
            )}

            {/* 5 Pollutants Breakdown Cards with WHO Ratio Bars (FR-B02) */}
            {currentAirQuality && (
              <div className="space-y-2">
                <h2 className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-blue-400" />
                  Rincian 5 Parameter Polutan
                </h2>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(currentAirQuality.pollutants).map(([key, item]) => {
                    const ratioPercent = Math.min(100, (item.whoRatio / 3) * 100);
                    return (
                      <div
                        key={key}
                        className="bg-slate-800/50 p-2.5 rounded-lg border border-slate-700/50"
                      >
                        <div className="flex justify-between items-baseline mb-1">
                          <span className="font-bold text-slate-200 uppercase">{key}</span>
                          <span className="font-mono text-slate-400 text-[10px]">
                            Sub: {item.subIndex}
                          </span>
                        </div>
                        <div className="text-base font-extrabold text-white">
                          {item.value} <span className="text-[10px] font-normal text-slate-400">µg/m³</span>
                        </div>
                        {/* WHO ratio bar */}
                        <div className="mt-1.5">
                          <div className="flex justify-between text-[9px] text-slate-400 mb-0.5">
                            <span>WHO Guideline</span>
                            <span className={item.whoRatio > 1.0 ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                              {item.whoRatio}x
                            </span>
                          </div>
                          <div className="w-full bg-slate-700 h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                item.whoRatio > 2.0
                                  ? 'bg-rose-500'
                                  : item.whoRatio > 1.0
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                              }`}
                              style={{ width: `${ratioPercent}%` }}
                            ></div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Health Recommendations Matrix (FR-B02) */}
            {currentAirQuality && (
              <div className="bg-slate-800/40 rounded-xl p-3 border border-slate-700/50 space-y-2 text-xs">
                <h2 className="font-semibold text-slate-200 flex items-center gap-1.5 text-xs">
                  <Heart className="w-3.5 h-3.5 text-rose-400" />
                  Rekomendasi Aktivitas Kesehatan
                </h2>

                <div className="space-y-1.5 text-[11px]">
                  <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                    <span className="font-semibold text-blue-400 block">Olahraga Luar Ruangan:</span>
                    <span className="text-slate-300">{currentAirQuality.healthRecommendation.outdoorActivity}</span>
                  </div>
                  <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                    <span className="font-semibold text-amber-400 block">Kelompok Sensitif & Anak:</span>
                    <span className="text-slate-300">{currentAirQuality.healthRecommendation.sensitiveGroups}</span>
                  </div>
                  <div className="bg-slate-900/60 p-2 rounded border border-slate-800">
                    <span className="font-semibold text-emerald-400 block">Perlindungan / Masker:</span>
                    <span className="text-slate-300">{currentAirQuality.healthRecommendation.maskAdvice}</span>
                  </div>
                </div>
              </div>
            )}

            {/* 24-Hour Time-Series Trend Chart (FR-B03) */}
            {hourlyTrend.length > 0 && (
              <div className="bg-slate-800/50 rounded-xl p-3 border border-slate-700/50 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-purple-400" />
                    Tren AQI & PM (24 Jam + Prakiraan)
                  </h2>
                </div>
                <div className="w-full h-44 text-[10px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={hourlyTrend} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis
                        dataKey="time"
                        tickFormatter={(t) => (t ? t.slice(11, 16) : '')}
                        stroke="#94a3b8"
                        tick={{ fontSize: 9 }}
                      />
                      <YAxis stroke="#94a3b8" tick={{ fontSize: 9 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: '8px',
                          fontSize: '11px',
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
                        stroke="#38BDF8"
                        strokeWidth={1.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="pm10"
                        name="PM10"
                        stroke="#10B981"
                        strokeWidth={1.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <p className="text-[10px] text-slate-400 text-center">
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
              <span className="text-xs font-semibold text-slate-300">
                17 Titik Pantau (Radius {radiusKm} km)
              </span>
              <div className="flex gap-1 text-xs">
                {([1, 3, 5] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => onRadiusChange(r)}
                    className={`px-2 py-0.5 rounded font-semibold ${
                      radiusKm === r ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'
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
                    className={`p-2 rounded-lg border text-xs flex items-center justify-between transition ${
                      isSafe
                        ? 'bg-emerald-950/40 border-emerald-500/50 shadow'
                        : 'bg-slate-800/40 border-slate-700/50 hover:bg-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                        <span>{pt.pointId}</span>
                        {isSafe && (
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-500 text-white">
                            Zona Aman
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400">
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
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        PM2.5: {pt.pollutants.pm25}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: CORRIDOR / DESTINATION CHECK (FR-A05) */}
        {activeTab === 'corridor' && (
          <div className="space-y-3">
            <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-700">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Navigation className="w-4 h-4 text-purple-400" />
                  Mode Cek Tujuan (Destination Check)
                </span>
                <button
                  onClick={onToggleDestinationMode}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition ${
                    isDestinationMode
                      ? 'bg-purple-600 text-white animate-pulse'
                      : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                  }`}
                >
                  {isDestinationMode ? 'Mode Klik Aktif' : 'Aktifkan Mode Klik'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Saat mode ini aktif, klik sembarang titik di peta untuk memeriksa kondisi kualitas udara di titik tujuan dan titik tengah rute perjalanan.
              </p>
            </div>

            {corridorData && corridorData.points && corridorData.points.length === 3 ? (
              <div className="space-y-2 bg-slate-800/30 p-3 rounded-xl border border-slate-700">
                <div className="flex justify-between items-center text-xs text-slate-300 pb-2 border-b border-slate-700">
                  <span>Jarak Total: <strong>{corridorData.totalDistanceKm} km</strong></span>
                  <span>Arah: <strong>{corridorData.compassDirection} ({corridorData.bearingDegrees}°)</strong></span>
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
                        className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800 flex justify-between items-center text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-200 block">{label}</span>
                          <span className="text-[10px] text-slate-400">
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
                          <span className="text-[10px] text-slate-400 block mt-0.5">
                            PM2.5: {pt.pm25} µg/m³
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-2 rounded bg-purple-950/40 border border-purple-500/30 text-[11px] text-purple-300 mt-2">
                  Selisih AQI Titik Tujuan vs Asal:{' '}
                  <strong>
                    {corridorData.aqiDeltaDestination > 0
                      ? `+${corridorData.aqiDeltaDestination} (Lebih Buruk)`
                      : `${corridorData.aqiDeltaDestination} (Lebih Bersih)`}
                  </strong>
                </div>
              </div>
            ) : (
              <div className="p-6 bg-slate-800/20 rounded-xl text-center text-slate-500 text-xs">
                Belum ada titik tujuan yang dipilih. Aktifkan mode klik lalu pilih titik di peta.
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SCAN LOGS & EXPORT (FR-B03) */}
        {activeTab === 'history' && (
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                onClick={handleExportCsv}
                disabled={historyLogs.length === 0}
                className="flex-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Unduh CSV
              </button>
              <button
                onClick={handleExportGeoJson}
                disabled={historyLogs.length === 0}
                className="flex-1 py-1.5 px-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh GeoJSON
              </button>
            </div>

            <div className="space-y-1.5 max-h-[460px] overflow-y-auto pr-1">
              {historyLogs.length === 0 ? (
                <div className="p-6 text-center text-slate-500 text-xs">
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
                      className="p-2.5 bg-slate-800/40 hover:bg-slate-800 rounded-lg border border-slate-700/60 cursor-pointer transition text-xs flex justify-between items-center"
                    >
                      <div>
                        <div className="font-semibold text-slate-200">
                          {lat.toFixed(4)}, {lon.toFixed(4)}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {time} • Akurasi ±{Math.round(Number(log.accuracy_m))}m
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="px-2 py-0.5 rounded font-bold bg-slate-700 text-slate-200 text-xs">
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

      {/* Footer Attribution & License Notice (C9) */}
      <div className="p-3 border-t border-slate-800 text-[10px] text-slate-500 space-y-1 bg-slate-950/40">
        <p className="flex items-center gap-1 text-slate-400">
          <Info className="w-3 h-3 text-blue-400" />
          <span>Data: CAMS ENSEMBLE via Open-Meteo</span>
        </p>
        <p className="leading-tight text-slate-500">
          Resolusi model global ±11–45 km. Estimasi kualitas udara di radius 1–5 km dapat bersifat homogen karena resolusi grid model atmosfer.
        </p>
      </div>
    </div>
  );
}
