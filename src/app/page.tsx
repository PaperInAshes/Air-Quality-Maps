'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useGeolocationLBS } from '@/hooks/useGeolocationLBS';
import AirQualitySidebar from '@/components/dashboard/AirQualitySidebar';
import {
  Coordinates,
  RouteCheckResponse,
  SpatialScanResponse,
} from '@/types/geospatial';
import { PollutantParameter } from '@/components/map/AirQualityMap';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Loader2,
  Navigation,
  RefreshCw,
  Wind,
} from 'lucide-react';

// Dynamic import with SSR disabled for Leaflet map component (C8)
const AirQualityMap = dynamic(() => import('@/components/map/AirQualityMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[420px] flex flex-col items-center justify-center bg-slate-900 border border-slate-800 rounded-xl text-slate-400 text-sm gap-2">
      <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
      <span>Memuat peta interaktif LBS...</span>
    </div>
  ),
});

export default function HomePage() {
  const {
    sessionId,
    diagnostics,
    isLiveTracking,
    isLoading: isGpsLoading,
    error: gpsError,
    scanCenter,
    toggleLiveTracking,
    refreshPosition,
    setManualLocation,
    applyPresetLocation,
    presets,
  } = useGeolocationLBS();

  const [radiusKm, setRadiusKm] = useState<1 | 3 | 5>(3);
  const [selectedParameter, setSelectedParameter] = useState<PollutantParameter>('usAqi');
  const [scanData, setScanData] = useState<SpatialScanResponse | null>(null);
  const [corridorData, setCorridorData] = useState<RouteCheckResponse | null>(null);
  const [isDestinationMode, setIsDestinationMode] = useState<boolean>(false);
  const [historyLogs, setHistoryLogs] = useState<Array<Record<string, unknown>>>([]);
  const [apiLoading, setApiLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [lastFetchedTime, setLastFetchedTime] = useState<string | null>(null);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState<boolean>(true);

  // Fetch telemetry history for this session
  const fetchHistory = useCallback(async () => {
    if (!sessionId || sessionId === 'init-session') return;
    try {
      const res = await fetch(`/api/telemetry/history?sessionId=${encodeURIComponent(sessionId)}&limit=50`);
      if (res.ok) {
        const data = await res.json();
        if (data.status === 'success' && Array.isArray(data.logs)) {
          setHistoryLogs(data.logs);
        }
      }
    } catch {
      // Ignore background history fetch errors
    }
  }, [sessionId]);

  // Execute spatial scan when scanCenter or radius changes
  const executeSpatialScan = useCallback(async () => {
    if (!scanCenter) return;

    setApiLoading(true);
    setApiError(null);

    try {
      const res = await fetch('/api/air-quality/spatial-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          telemetry: {
            latitude: scanCenter.latitude,
            longitude: scanCenter.longitude,
            accuracy: diagnostics?.accuracyMeters ?? 20,
            altitude: diagnostics?.altitudeMeters,
            heading: diagnostics?.headingDegrees,
            speed: diagnostics?.speedMps,
            isManualOverride: diagnostics?.isFallback,
          },
          radiusKm,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || `HTTP ${res.status}`);
      }

      const data: SpatialScanResponse = await res.json();
      setScanData(data);
      setLastFetchedTime(new Date().toLocaleTimeString('id-ID'));
      fetchHistory();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Gagal memuat data kualitas udara');
    } finally {
      setApiLoading(false);
    }
  }, [scanCenter, radiusKm, sessionId, diagnostics, fetchHistory]);

  // Trigger spatial scan when scanCenter or radiusKm updates
  useEffect(() => {
    if (scanCenter) {
      executeSpatialScan();
    }
  }, [scanCenter, radiusKm, executeSpatialScan]);

  // Handle Destination Check click on map
  const handleDestinationSelect = async (destinationCoords: Coordinates) => {
    if (!diagnostics) return;

    setApiLoading(true);
    try {
      const res = await fetch('/api/air-quality/route-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          origin: {
            latitude: diagnostics.latitude,
            longitude: diagnostics.longitude,
          },
          destination: destinationCoords,
        }),
      });

      if (res.ok) {
        const data: RouteCheckResponse = await res.json();
        setCorridorData(data);
      }
    } catch {
      // Route check error handled silently
    } finally {
      setApiLoading(false);
    }
  };

  const handleManualLocationChange = (coords: Coordinates) => {
    setManualLocation(coords.latitude, coords.longitude);
  };

  const handleSelectHistoryCoord = (lat: number, lon: number) => {
    setManualLocation(lat, lon);
  };

  return (
    <div className="flex flex-col lg:flex-row h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Top Mobile Bar (on < 1024px) */}
      <div className="lg:hidden flex items-center justify-between px-4 py-3 bg-slate-900 border-b border-slate-800 z-30">
        <div className="flex items-center gap-2">
          <Wind className="w-5 h-5 text-blue-400" />
          <h1 className="font-bold text-sm tracking-wide text-white">LBS Air Quality</h1>
        </div>
        <div className="flex items-center gap-2">
          {apiLoading && <Loader2 className="w-4 h-4 animate-spin text-blue-400" />}
          <button
            onClick={() => setIsMobileSheetOpen((prev) => !prev)}
            className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-200 border border-slate-700 min-h-[44px] min-w-[44px] justify-center"
          >
            {isMobileSheetOpen ? (
              <>
                <ChevronDown className="w-4 h-4" /> Tutup Panel
              </>
            ) : (
              <>
                <ChevronUp className="w-4 h-4" /> Buka Panel
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Map Canvas Area (NFR-03: >= 65% height on mobile) */}
      <main className="relative flex-1 h-[65vh] lg:h-full w-full p-2 lg:p-3 flex flex-col gap-2">
        {/* Status & Feedback Floating Bar */}
        <div className="absolute top-5 left-5 z-[1000] flex flex-wrap items-center gap-2 pointer-events-auto">
          {apiLoading && (
            <div className="flex items-center gap-1.5 bg-blue-600/90 text-white text-xs px-3 py-1.5 rounded-lg shadow-lg backdrop-blur">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Memindai grid spasial...</span>
            </div>
          )}

          {lastFetchedTime && !apiLoading && (
            <div className="flex items-center gap-1.5 bg-slate-900/85 border border-slate-700/80 text-slate-300 text-xs px-3 py-1.5 rounded-lg shadow-lg backdrop-blur">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span>Data pukul {lastFetchedTime} • TTL 15 Menit</span>
            </div>
          )}

          {apiError && (
            <div className="flex items-center gap-1.5 bg-rose-600/90 text-white text-xs px-3 py-1.5 rounded-lg shadow-lg backdrop-blur">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{apiError}</span>
              <button
                onClick={executeSpatialScan}
                className="underline ml-1 font-bold hover:text-slate-200"
              >
                Coba Lagi
              </button>
            </div>
          )}

          {gpsError && (
            <div className="flex items-center gap-1.5 bg-amber-500/90 text-slate-950 text-xs px-3 py-1.5 rounded-lg shadow-lg font-medium backdrop-blur">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>{gpsError}</span>
            </div>
          )}
        </div>

        {/* Map View */}
        <div className="w-full h-full relative rounded-xl overflow-hidden shadow-2xl">
          <AirQualityMap
            userLocation={
              diagnostics
                ? { latitude: diagnostics.latitude, longitude: diagnostics.longitude }
                : scanCenter
            }
            accuracyMeters={diagnostics?.accuracyMeters ?? 20}
            signalClass={diagnostics?.signalClass ?? 'IP_COARSE'}
            radiusKm={radiusKm}
            samplePoints={scanData?.spatialAnalysis?.gridPoints ?? []}
            safeZone={scanData?.spatialAnalysis?.recommendedSafeZone ?? null}
            corridorData={corridorData}
            selectedParameter={selectedParameter}
            onParameterChange={setSelectedParameter}
            isDestinationMode={isDestinationMode}
            onDestinationSelect={handleDestinationSelect}
            onManualLocationChange={handleManualLocationChange}
            onRadiusChange={setRadiusKm}
          />
        </div>
      </main>

      {/* Sidebar Dashboard (Split-View on Desktop >= 1024px; Collapsible Drawer on Mobile) */}
      <aside
        className={`w-full lg:w-[440px] xl:w-[480px] h-[35vh] lg:h-full z-20 transition-all ${
          isMobileSheetOpen ? 'flex' : 'hidden lg:flex'
        }`}
      >
        <div className="w-full h-full">
          <AirQualitySidebar
            diagnostics={diagnostics}
            currentAirQuality={scanData?.currentAirQuality ?? null}
            safeZone={scanData?.spatialAnalysis?.recommendedSafeZone ?? null}
            gridPoints={scanData?.spatialAnalysis?.gridPoints ?? []}
            radiusKm={radiusKm}
            onRadiusChange={setRadiusKm}
            hourlyTrend={scanData?.hourlyTrend ?? []}
            historyLogs={historyLogs}
            isLiveTracking={isLiveTracking}
            onToggleLiveTracking={toggleLiveTracking}
            onRefreshGps={refreshPosition}
            isDestinationMode={isDestinationMode}
            onToggleDestinationMode={() => setIsDestinationMode((prev) => !prev)}
            corridorData={corridorData}
            onSelectHistoryCoord={handleSelectHistoryCoord}
            isFallbackData={scanData?.isFallbackData ?? false}
            presets={presets}
            onSelectPreset={applyPresetLocation}
          />
        </div>
      </aside>
    </div>
  );
}
