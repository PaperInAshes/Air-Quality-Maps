'use client';

import React, { useCallback, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import L from 'leaflet';
import {
  Coordinates,
  NormalizedGpsDiagnostics,
  RouteCheckResponse,
  SpatialScanResponse,
} from '@/types/geospatial';
import { LoadingState } from '@/lib/loading-state';
import { formatStatusLine } from '@/lib/status-line';
import { boundsCacheKey, normalizeBounds } from '@/lib/region-scan';
import { nearestPlaceLabel } from '@/lib/place-label';
import { INDONESIA_REGIONS } from '@/data/indonesia-regions';
import { RegionResult, RegionScanBounds, RegionScanData } from '@/hooks/useRegionScan';
import { PollutantParameter } from '@/components/map/AirQualityMap';
import TopBar from './TopBar';
import BottomBar from './BottomBar';
import DetailDrawer, { DrawerTab } from './DetailDrawer';
import LocationDialog from './LocationDialog';
import LoadingOverlay from '@/components/ui/LoadingOverlay';
import AqiCallout from '@/components/callout/AqiCallout';
import StatRows from '@/components/callout/StatRows';
import LeaderLine from '@/components/callout/LeaderLine';

export type CalloutSubject = { kind: 'user' } | { kind: 'region'; id: string };

const AirQualityMap = dynamic(() => import('@/components/map/AirQualityMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[var(--bg)] text-[var(--muted)] text-xs">
      Memuat peta...
    </div>
  ),
});

export interface MapShellProps {
  diagnostics: NormalizedGpsDiagnostics | null;
  scanCenter: Coordinates | null;
  presets: Array<{ id: string; name: string; latitude: number; longitude: number }>;
  selectedPresetId: string;
  onSelectPreset: (presetId: string) => void;
  onManualLocation: (lat: number, lon: number) => void;
  isLiveTracking: boolean;
  onToggleLiveTracking: () => void;
  onRefreshGps: () => void;
  gpsError: string | null;
  manualNotice: string | null;
  radiusKm: 1 | 3 | 5;
  onRadiusChange: (r: 1 | 3 | 5) => void;
  selectedParameter: PollutantParameter;
  onParameterChange: (param: PollutantParameter) => void;
  scanData: SpatialScanResponse | null;
  corridorData: RouteCheckResponse | null;
  isDestinationMode: boolean;
  onToggleDestinationMode: () => void;
  onDestinationSelect: (coords: Coordinates) => void;
  historyLogs: Array<Record<string, unknown>>;
  lastFetchedTime: string | null;
  lastUpdatedAt: Date | null;
  loadingState: LoadingState;
  onCancelRequest: () => void;
  onRetryRequest: () => void;
  onSlowRequest: (requestId: number) => void;
  scanMode: 'local' | 'region';
  regionScanData: RegionScanData | null;
  regionError: string | null;
  onScanRegion: (bounds: RegionScanBounds, zoom: number) => void;
  onExitRegionMode: () => void;
}

export default function MapShell({
  diagnostics,
  scanCenter,
  presets,
  selectedPresetId,
  onSelectPreset,
  onManualLocation,
  isLiveTracking,
  onToggleLiveTracking,
  onRefreshGps,
  gpsError,
  manualNotice,
  radiusKm,
  onRadiusChange,
  selectedParameter,
  onParameterChange,
  scanData,
  corridorData,
  isDestinationMode,
  onToggleDestinationMode,
  onDestinationSelect,
  historyLogs,
  lastFetchedTime,
  lastUpdatedAt,
  loadingState,
  onCancelRequest,
  onRetryRequest,
  onSlowRequest,
  scanMode,
  regionScanData,
  regionError,
  onScanRegion,
  onExitRegionMode,
}: MapShellProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('overview');
  const [isLocationDialogOpen, setIsLocationDialogOpen] = useState<boolean>(false);
  const [opacity, setOpacity] = useState<number>(0.6);
  const [currentZoom, setCurrentZoom] = useState<number>(13);
  const [currentBounds, setCurrentBounds] = useState<RegionScanBounds | null>(null);
  const [calloutSubject, setCalloutSubject] = useState<CalloutSubject>({ kind: 'user' });
  const [flyToTarget, setFlyToTarget] = useState<{
    latitude: number;
    longitude: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [searchLabelOverride, setSearchLabelOverride] = useState<string | null>(null);
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);
  const flySeqRef = useRef<number>(0);

  const mapRef = useRef<L.Map | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const calloutRef = useRef<HTMLButtonElement | null>(null);

  const userLocation: Coordinates | null = diagnostics
    ? { latitude: diagnostics.latitude, longitude: diagnostics.longitude }
    : scanCenter;

  const activePreset = useMemo(
    () => presets.find((p) => p.id === selectedPresetId) ?? null,
    [presets, selectedPresetId]
  );

  const selectedRegionId = calloutSubject.kind === 'region' ? calloutSubject.id : null;

  const selectedRegion = useMemo(
    () =>
      selectedRegionId
        ? regionScanData?.regions.find((r) => r.id === selectedRegionId) ?? null
        : null,
    [regionScanData, selectedRegionId]
  );

  const calloutView = useMemo(() => {
    if (scanMode === 'region' && calloutSubject.kind === 'region' && selectedRegion) {
      return {
        usAqi: selectedRegion.usAqi,
        category: selectedRegion.status === 'unavailable' ? 'Tidak Tersedia' : selectedRegion.category,
        colorHex: selectedRegion.status === 'unavailable' ? null : selectedRegion.colorHex,
        dominantPollutant: selectedRegion.dominantPollutant,
        pollutants: selectedRegion.pollutants,
        targetCoords: { latitude: selectedRegion.latitude, longitude: selectedRegion.longitude },
        isLoading: loadingState.isBusy,
      };
    }

    const air = scanData?.currentAirQuality ?? null;
    return {
      usAqi: air?.usAqi ?? null,
      category: air?.category ?? null,
      colorHex: air?.colorHex ?? null,
      dominantPollutant: air?.dominantPollutant ?? null,
      pollutants: air?.pollutants ?? null,
      targetCoords: userLocation,
      isLoading: loadingState.isBusy && !air,
    };
  }, [scanMode, calloutSubject, selectedRegion, scanData, userLocation, loadingState.isBusy]);

  const title = useMemo(() => {
    if (scanMode === 'region' && selectedRegion) {
      return selectedRegion.name === selectedRegion.province
        ? selectedRegion.name
        : `${selectedRegion.name}, ${selectedRegion.province}`;
    }
    if (searchLabelOverride) {
      return searchLabelOverride;
    }
    if (userLocation) {
      const label = nearestPlaceLabel(userLocation, INDONESIA_REGIONS);
      if (label) return label;
      return `${userLocation.latitude.toFixed(6)}, ${userLocation.longitude.toFixed(6)}`;
    }
    if (activePreset) {
      return activePreset.name;
    }
    return 'Memuat lokasi...';
  }, [scanMode, selectedRegion, searchLabelOverride, activePreset, userLocation]);

  const statusLine = useMemo(() => {
    return formatStatusLine(lastUpdatedAt ?? new Date());
  }, [lastUpdatedAt]);

  const handleBoundsChange = useCallback((bounds: RegionScanBounds, zoom: number) => {
    setCurrentBounds(bounds);
    setCurrentZoom(zoom);
  }, []);

  const showRescanRegion = useMemo(() => {
    if (scanMode !== 'region' || !currentBounds || !regionScanData?.bounds) return false;
    const currentKey = boundsCacheKey(normalizeBounds(currentBounds));
    const lastKey = boundsCacheKey(normalizeBounds(regionScanData.bounds));
    return currentKey !== lastKey;
  }, [scanMode, currentBounds, regionScanData]);

  const handleTriggerRegionScan = useCallback(() => {
    const m = mapRef.current;
    if (!m) return;
    const b = m.getBounds();
    setCalloutSubject({ kind: 'user' });
    onScanRegion(
      {
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
      },
      m.getZoom()
    );
  }, [onScanRegion]);

  const handleSelectRegion = useCallback((region: RegionResult) => {
    setCalloutSubject({ kind: 'region', id: region.id });
    flySeqRef.current += 1;
    setFlyToTarget({
      latitude: region.latitude,
      longitude: region.longitude,
      zoom: 7,
      seq: flySeqRef.current,
    });
  }, []);

  const handleSelectSearchLocation = useCallback(
    (selection: { latitude: number; longitude: number; label: string }) => {
      if (scanMode === 'region') {
        onExitRegionMode();
      }
      setCalloutSubject({ kind: 'user' });
      setSearchLabelOverride(selection.label);
      flySeqRef.current += 1;
      setFlyToTarget({
        latitude: selection.latitude,
        longitude: selection.longitude,
        zoom: 9,
        seq: flySeqRef.current,
      });
      onManualLocation(selection.latitude, selection.longitude);
    },
    [scanMode, onExitRegionMode, onManualLocation]
  );

  const handleManualMapMove = useCallback(
    (lat: number, lon: number) => {
      setSearchLabelOverride(null);
      onManualLocation(lat, lon);
    },
    [onManualLocation]
  );

  const handlePresetPick = useCallback(
    (presetId: string) => {
      setSearchLabelOverride(null);
      onSelectPreset(presetId);
    },
    [onSelectPreset]
  );

  const handleExitRegion = useCallback(() => {
    setCalloutSubject({ kind: 'user' });
    if (drawerTab === 'region') {
      setDrawerTab('overview');
    }
    onExitRegionMode();
  }, [drawerTab, onExitRegionMode]);

  const handleMapReady = useCallback((m: L.Map) => {
    mapRef.current = m;
    setMapInstance(m);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Full-bleed Map Container (Layer 0) */}
      <div className="fixed inset-0 z-0">
        <AirQualityMap
          userLocation={userLocation}
          userAqiColor={scanData?.currentAirQuality?.colorHex ?? '#10B981'}
          accuracyMeters={diagnostics?.accuracyMeters ?? 20}
          signalClass={diagnostics?.signalClass ?? 'IP_COARSE'}
          radiusKm={radiusKm}
          samplePoints={scanMode === 'local' ? (scanData?.spatialAnalysis?.gridPoints ?? []) : []}
          safeZone={scanMode === 'local' ? (scanData?.spatialAnalysis?.recommendedSafeZone ?? null) : null}
          corridorData={corridorData}
          selectedParameter={selectedParameter}
          opacity={opacity}
          isDestinationMode={isDestinationMode}
          scanMode={scanMode}
          onDestinationSelect={onDestinationSelect}
          onManualLocationChange={(coords) => handleManualMapMove(coords.latitude, coords.longitude)}
          regionData={regionScanData?.regions ?? []}
          selectedRegionId={selectedRegionId}
          onSelectRegion={handleSelectRegion}
          flyToTarget={flyToTarget}
          onMapReady={handleMapReady}
          onZoomChange={setCurrentZoom}
          onBoundsChange={handleBoundsChange}
        />
      </div>

      {/* Sibling Overlay UI Wrapper (pointer-events-none so map events pass through) */}
      <div className="fixed inset-0 z-10 pointer-events-none">
        <LeaderLine
          map={mapInstance}
          calloutRef={calloutRef}
          targetCoords={calloutView.targetCoords}
          colorHex={calloutView.colorHex ?? '#10B981'}
          visible={!isDrawerOpen && calloutView.colorHex !== null}
        />

        <TopBar
          title={title}
          statusLine={statusLine}
          isDrawerOpen={isDrawerOpen}
          onToggleDrawer={() => setIsDrawerOpen((prev) => !prev)}
          onOpenLocationDialog={() => setIsLocationDialogOpen(true)}
          onSelectSearchLocation={handleSelectSearchLocation}
          menuButtonRef={menuButtonRef}
        />

        {/* Top-left Liquid Glass AQI Panel (open by default on load, hidden when DetailDrawer is open) */}
        {!isDrawerOpen && (
          <div className="fixed top-[124px] lg:top-[88px] left-4 lg:left-6 z-10 pointer-events-auto liquid-glass p-4 md:p-5 flex flex-col items-center md:items-start max-w-[calc(100vw-88px)]">
            <AqiCallout
              ref={calloutRef}
              usAqi={calloutView.usAqi}
              category={calloutView.category}
              colorHex={calloutView.colorHex}
              isLoading={calloutView.isLoading}
              onClick={() => {
                setDrawerTab('overview');
                setIsDrawerOpen(true);
              }}
            />
            <StatRows
              dominantPollutant={calloutView.dominantPollutant}
              pollutants={calloutView.pollutants}
              isLoading={calloutView.isLoading}
            />
          </div>
        )}

        {/* Custom Liquid Glass Zoom Controls (top-right below Pencil button at 72px) */}
        <div className="fixed top-[72px] right-4 z-10 pointer-events-auto flex flex-col gap-1.5">
          <button
            type="button"
            aria-label="Perbesar peta"
            onClick={() => mapRef.current?.zoomIn()}
            className="liquid-glass-btn w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-base font-semibold text-[var(--text)] transition-colors"
          >
            +
          </button>
          <button
            type="button"
            aria-label="Perkecil peta"
            onClick={() => mapRef.current?.zoomOut()}
            className="liquid-glass-btn w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-base font-semibold text-[var(--text)] transition-colors"
          >
            −
          </button>
        </div>

        {/* Non-intrusive notices */}
        {(manualNotice || regionError) && (
          <div className="fixed top-[118px] left-1/2 -translate-x-1/2 z-20 pointer-events-auto liquid-glass px-3.5 py-2 text-xs text-[var(--text)]">
            {regionError || manualNotice}
          </div>
        )}

        <BottomBar
          selectedParameter={selectedParameter}
          onParameterChange={onParameterChange}
          opacity={opacity}
          onOpacityChange={setOpacity}
          radiusKm={radiusKm}
          onRadiusChange={onRadiusChange}
          scanMode={scanMode}
          currentZoom={currentZoom}
          isBusy={loadingState.isBusy}
          showRescanRegion={showRescanRegion}
          onScanRegion={handleTriggerRegionScan}
          onExitRegionMode={handleExitRegion}
        />

        <DetailDrawer
          isOpen={isDrawerOpen}
          onClose={() => setIsDrawerOpen(false)}
          returnFocusRef={menuButtonRef}
          activeTab={drawerTab}
          onTabChange={setDrawerTab}
          diagnostics={diagnostics}
          currentAirQuality={scanData?.currentAirQuality ?? null}
          safeZone={scanData?.spatialAnalysis?.recommendedSafeZone ?? null}
          gridPoints={scanData?.spatialAnalysis?.gridPoints ?? []}
          radiusKm={radiusKm}
          onRadiusChange={onRadiusChange}
          hourlyTrend={scanData?.hourlyTrend ?? []}
          historyLogs={historyLogs}
          isDestinationMode={isDestinationMode}
          onToggleDestinationMode={onToggleDestinationMode}
          corridorData={corridorData}
          onSelectHistoryCoord={(lat, lon) => onManualLocation(lat, lon)}
          isFallbackData={scanData?.isFallbackData ?? false}
          isBusy={loadingState.isBusy}
          scanMode={scanMode}
          regionScanData={regionScanData}
          selectedRegionId={selectedRegionId}
          onSelectRegion={handleSelectRegion}
          lastFetchedTime={lastFetchedTime}
        />

        <LocationDialog
          isOpen={isLocationDialogOpen}
          onClose={() => setIsLocationDialogOpen(false)}
          diagnostics={diagnostics}
          presets={presets}
          selectedPresetId={selectedPresetId}
          onSelectPreset={handlePresetPick}
          onManualLocation={handleManualMapMove}
          isLiveTracking={isLiveTracking}
          onToggleLiveTracking={onToggleLiveTracking}
          onRefreshGps={() => {
            setSearchLabelOverride(null);
            onRefreshGps();
          }}
          gpsError={gpsError}
        />

        <LoadingOverlay
          state={loadingState}
          onCancel={onCancelRequest}
          onRetry={onRetryRequest}
          onSlow={onSlowRequest}
        />
      </div>
    </div>
  );
}
