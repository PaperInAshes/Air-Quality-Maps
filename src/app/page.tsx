'use client';

import React, { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useGeolocationLBS } from '@/hooks/useGeolocationLBS';
import { useRegionScan, RegionScanBounds } from '@/hooks/useRegionScan';
import MapShell from '@/components/shell/MapShell';
import { PollutantParameter } from '@/components/map/AirQualityMap';
import {
  Coordinates,
  RouteCheckResponse,
  SpatialScanResponse,
} from '@/types/geospatial';
import { initialLoadingState, loadingReducer } from '@/lib/loading-state';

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

  const [loadingState, dispatchLoading] = useReducer(loadingReducer, initialLoadingState);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);

  const [radiusKm, setRadiusKm] = useState<1 | 3 | 5>(3);
  const [selectedParameter, setSelectedParameter] = useState<PollutantParameter>('usAqi');
  const [scanData, setScanData] = useState<SpatialScanResponse | null>(null);
  const [corridorData, setCorridorData] = useState<RouteCheckResponse | null>(null);
  const [isDestinationMode, setIsDestinationMode] = useState<boolean>(false);
  const [historyLogs, setHistoryLogs] = useState<Array<Record<string, unknown>>>([]);
  const [lastFetchedTime, setLastFetchedTime] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [manualNotice, setManualNotice] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState<string>('');

  const [scanMode, setScanMode] = useState<'local' | 'region'>('local');
  const lastRegionScanRef = useRef<{ bounds: RegionScanBounds; zoom: number } | null>(null);
  const regionScan = useRegionScan();

  // Sync initial GPS locating phase
  useEffect(() => {
    if (isGpsLoading && !scanCenter && requestIdRef.current === 0) {
      requestIdRef.current += 1;
      dispatchLoading({ type: 'START', phase: 'locating' });
    } else if (!isGpsLoading && loadingState.phase === 'locating') {
      dispatchLoading({ type: 'DONE', requestId: requestIdRef.current });
    }
  }, [isGpsLoading, scanCenter, loadingState.phase]);

  const fetchHistory = useCallback(async () => {
    if (!sessionId || sessionId === 'init-session') return;
    try {
      const res = await fetch(
        `/api/telemetry/history?sessionId=${encodeURIComponent(sessionId)}&limit=50`
      );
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

  const handleCancelRequest = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    dispatchLoading({ type: 'DONE', requestId: requestIdRef.current });
  }, []);

  const executeSpatialScan = useCallback(async () => {
    if (!scanCenter) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const nextId = requestIdRef.current + 1;
    requestIdRef.current = nextId;
    dispatchLoading({ type: 'START', phase: 'fetching-air' });

    try {
      const res = await fetch('/api/air-quality/spatial-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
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
      const now = new Date();
      setLastUpdatedAt(now);
      setLastFetchedTime(now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
      dispatchLoading({ type: 'DONE', requestId: nextId });
      fetchHistory();
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message = err instanceof Error ? err.message : 'Gagal memuat data kualitas udara';
      dispatchLoading({ type: 'FAIL', requestId: nextId, message });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanCenter, radiusKm, sessionId, fetchHistory]);

  useEffect(() => {
    if (scanCenter) {
      executeSpatialScan();
    }
  }, [scanCenter, radiusKm, executeSpatialScan]);

  const handleDestinationSelect = useCallback(
    async (destinationCoords: Coordinates) => {
      if (!diagnostics) return;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const nextId = requestIdRef.current + 1;
      requestIdRef.current = nextId;
      dispatchLoading({ type: 'START', phase: 'fetching-air' });

      try {
        const res = await fetch('/api/air-quality/route-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            sessionId,
            origin: {
              latitude: diagnostics.latitude,
              longitude: diagnostics.longitude,
            },
            destination: destinationCoords,
          }),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data: RouteCheckResponse = await res.json();
        setCorridorData(data);
        dispatchLoading({ type: 'DONE', requestId: nextId });
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        const message = err instanceof Error ? err.message : 'Gagal memeriksa rute';
        dispatchLoading({ type: 'FAIL', requestId: nextId, message });
      }
    },
    [diagnostics, sessionId]
  );

  const handleManualLocation = useCallback(
    (lat: number, lon: number) => {
      setSelectedPresetId('');
      if (isLiveTracking) {
        toggleLiveTracking();
        setManualNotice('Live Tracking dimatikan karena titik dipindah manual');
        setTimeout(() => setManualNotice(null), 4000);
      }
      setManualLocation(lat, lon);
    },
    [isLiveTracking, toggleLiveTracking, setManualLocation]
  );

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      setSelectedPresetId(presetId);
      if (isLiveTracking) {
        toggleLiveTracking();
      }
      applyPresetLocation(presetId);
    },
    [isLiveTracking, toggleLiveTracking, applyPresetLocation]
  );

  const handleScanRegion = useCallback(
    (bounds: RegionScanBounds, zoom: number) => {
      setScanMode('region');
      lastRegionScanRef.current = { bounds, zoom };
      regionScan.scan(bounds, zoom);
    },
    [regionScan]
  );

  const handleExitRegionMode = useCallback(() => {
    setScanMode('local');
    regionScan.reset();
  }, [regionScan]);

  const handleRetry = useCallback(() => {
    if (scanMode === 'region' && lastRegionScanRef.current) {
      regionScan.scan(lastRegionScanRef.current.bounds, lastRegionScanRef.current.zoom);
    } else {
      executeSpatialScan();
    }
  }, [scanMode, regionScan, executeSpatialScan]);

  const handleSlow = useCallback((reqId: number) => {
    dispatchLoading({ type: 'SLOW', requestId: reqId });
  }, []);

  const activeLoadingState = scanMode === 'region' ? regionScan.loadingState : loadingState;

  return (
    <MapShell
      diagnostics={diagnostics}
      scanCenter={scanCenter}
      presets={presets}
      selectedPresetId={selectedPresetId}
      onSelectPreset={handleSelectPreset}
      onManualLocation={handleManualLocation}
      isLiveTracking={isLiveTracking}
      onToggleLiveTracking={toggleLiveTracking}
      onRefreshGps={refreshPosition}
      gpsError={gpsError}
      manualNotice={manualNotice}
      radiusKm={radiusKm}
      onRadiusChange={setRadiusKm}
      selectedParameter={selectedParameter}
      onParameterChange={setSelectedParameter}
      scanData={scanData}
      corridorData={corridorData}
      isDestinationMode={isDestinationMode}
      onToggleDestinationMode={() => setIsDestinationMode((prev) => !prev)}
      onDestinationSelect={handleDestinationSelect}
      historyLogs={historyLogs}
      lastFetchedTime={lastFetchedTime}
      lastUpdatedAt={lastUpdatedAt}
      loadingState={activeLoadingState}
      onCancelRequest={scanMode === 'region' ? regionScan.cancel : handleCancelRequest}
      onRetryRequest={handleRetry}
      onSlowRequest={handleSlow}
      scanMode={scanMode}
      regionScanData={regionScan.data}
      regionError={regionScan.error}
      onScanRegion={handleScanRegion}
      onExitRegionMode={handleExitRegionMode}
    />
  );
}
