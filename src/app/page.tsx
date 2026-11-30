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
  Loader2,
  Wind,
} from 'lucide-react';

// Dynamic import with SSR disabled for Leaflet map component (C8)
const AirQualityMap = dynamic(() => import('@/components/map/AirQualityMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[420px] flex flex-col items-center justify-center bg-white border border-[#D4D4D0] rounded text-[#5C5C58] text-sm gap-2">
      <Loader2 className="w-5 h-5 animate-spin text-[#1F4E79]" />
      <span>Memuat peta interaktif...</span>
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
      setLastFetchedTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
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
    <div className="flex flex-col lg:flex-row h-screen w-screen bg-[#F4F4F2] text-[#1C1C1A] overflow-hidden font-sans">
      {/* Top Mobile Bar */}
      <div className="lg:hidden flex items-center justify-between px-4 py-2.5 bg-white border-b border-[#D4D4D0] z-30">
        <div className="flex items-center gap-2">
          <Wind className="w-5 h-5 text-[#1F4E79]" />
          <h1 className="font-semibold text-sm text-[#1C1C1A]">Pemantauan Kualitas Udara</h1>
        </div>
        <div className="flex items-center gap-2">
          {apiLoading && <Loader2 className="w-4 h-4 animate-spin text-[#1F4E79]" />}
          <button
            onClick={() => setIsMobileSheetOpen((prev) => !prev)}
            className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded bg-[#F4F4F2] text-[#1C1C1A] border border-[#D4D4D0] min-h-[44px] min-w-[44px] justify-center"
          >
            {isMobileSheetOpen ? (
              <>
                <ChevronDown className="w-4 h-4" /> Tutup
              </>
            ) : (
              <>
                <ChevronUp className="w-4 h-4" /> Panel
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main Map Canvas Area */}
      <main className="relative flex-1 h-[65vh] lg:h-full w-full p-2 lg:p-3 flex flex-col gap-2">
        {/* Status Bar Above Map (Plain, No Blur, No Heavy Shadow) */}
        <div className="flex flex-wrap items-center justify-between bg-white border border-[#D4D4D0] px-3 py-1.5 rounded text-xs text-[#5C5C58]">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[#1C1C1A] flex items-center gap-1.5">
              <Wind className="w-4 h-4 text-[#1F4E79]" />
              Peta Pemantauan
            </span>
            {lastFetchedTime ? (
              <span className="flex items-center gap-1 text-[#5C5C58]">
                <Clock className="w-3.5 h-3.5 text-[#5C5C58]" />
                Diperbarui {lastFetchedTime} (cache 15 menit)
              </span>
            ) : (
              <span>Menunggu data lokasi...</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {apiLoading && (
              <span className="flex items-center gap-1 text-[#1F4E79]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Memuat data...
              </span>
            )}
            {gpsError && (
              <span className="text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 rounded text-[11px]">
                {gpsError}
              </span>
            )}
            {apiError && (
              <span className="text-[#B91C1C] bg-[#FEE2E2] border border-[#FECACA] px-2 py-0.5 rounded text-[11px] flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {apiError}
                <button onClick={executeSpatialScan} className="underline font-semibold ml-1">
                  Coba lagi
                </button>
              </span>
            )}
          </div>
        </div>

        {/* Map View */}
        <div className="w-full flex-1 relative rounded border border-[#D4D4D0] overflow-hidden bg-white">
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

      {/* Sidebar Dashboard */}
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
            isBusy={apiLoading || isGpsLoading}
          />
        </div>
      </aside>
    </div>
  );
}
