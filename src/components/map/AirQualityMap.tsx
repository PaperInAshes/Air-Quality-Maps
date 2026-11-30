'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Circle,
  CircleMarker,
  ImageOverlay,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  Coordinates,
  RouteCheckResponse,
  SafeZoneRecommendation,
  ScoredGridPoint,
  SignalClass,
} from '@/types/geospatial';
import { interpolateIdwGrid } from '@/lib/idw';
import { BASEMAP } from '@/lib/basemap';
import { DESIGN_TOKENS } from '@/lib/design-tokens';
import { formatNumberId, readableTextColor, visibleOnDark } from '@/lib/aqi-display';
import { computeMinZoomForViewport, WORLD_MAX_BOUNDS } from '@/lib/map-bounds';
import {
  calculateSubIndexCo,
  calculateSubIndexNo2,
  calculateSubIndexO3,
  calculateSubIndexPm10,
  calculateSubIndexPm25,
  getAqiCategory,
} from '@/lib/aqi-calculator';
import MapInteractions from './MapInteractions';
import RegionLayer from './RegionLayer';
import { RegionResult, RegionScanBounds } from '@/hooks/useRegionScan';

export type PollutantParameter = 'usAqi' | 'pm25' | 'pm10' | 'co' | 'no2' | 'o3';

export interface AirQualityMapProps {
  userLocation: Coordinates | null;
  userAqiColor?: string;
  accuracyMeters: number;
  signalClass: SignalClass;
  radiusKm: 1 | 3 | 5;
  samplePoints: ScoredGridPoint[];
  safeZone: SafeZoneRecommendation | null;
  corridorData: RouteCheckResponse | null;
  selectedParameter: PollutantParameter;
  opacity: number;
  isDestinationMode: boolean;
  scanMode: 'local' | 'region';
  onDestinationSelect?: (coords: Coordinates) => void;
  onManualLocationChange?: (coords: Coordinates) => void;
  regionData?: RegionResult[];
  selectedRegionId?: string | null;
  onSelectRegion?: (region: RegionResult) => void;
  flyToTarget?: {
    latitude: number;
    longitude: number;
    zoom?: number;
    seq: number;
  } | null;
  onMapReady?: (map: L.Map) => void;
  onZoomChange?: (zoom: number) => void;
  onBoundsChange?: (bounds: RegionScanBounds, zoom: number) => void;
}

function getParamColor(val: number, param: PollutantParameter): string {
  let subIndex = val;
  if (param === 'pm25') subIndex = calculateSubIndexPm25(val);
  else if (param === 'pm10') subIndex = calculateSubIndexPm10(val);
  else if (param === 'co') subIndex = calculateSubIndexCo(val);
  else if (param === 'no2') subIndex = calculateSubIndexNo2(val);
  else if (param === 'o3') subIndex = calculateSubIndexO3(val);
  return getAqiCategory(subIndex).colorHex;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.substring(0, 2), 16),
    parseInt(clean.substring(2, 4), 16),
    parseInt(clean.substring(4, 6), 16),
  ];
}

function createUserMarkerIcon(colorHex: string): L.DivIcon {
  const needsWhiteBorder = visibleOnDark(colorHex) !== colorHex;
  const borderColor = needsWhiteBorder ? DESIGN_TOKENS.white : colorHex;
  return L.divIcon({
    className: 'custom-user-marker',
    html: `
      <div style="width:24px;height:24px;border-radius:9999px;background:${colorHex};border:2px solid ${borderColor};display:flex;align-items:center;justify-content:center;">
        <div style="width:7px;height:7px;border-radius:9999px;background:${DESIGN_TOKENS.white};"></div>
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function createDestinationIcon(label: string, color: string): L.DivIcon {
  const textColor = readableTextColor(color);
  return L.divIcon({
    className: 'custom-dest-marker',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;">
        <div style="padding:2px 6px;border-radius:4px;font-size:11px;font-weight:700;color:${textColor};background:${color};border:1px solid ${DESIGN_TOKENS.white};white-space:nowrap;">
          ${label}
        </div>
      </div>
    `,
    iconSize: [64, 24],
    iconAnchor: [32, 12],
  });
}

function MapLifecycleController({
  center,
  flyToTarget,
  onMapReady,
  onZoomChange,
  onBoundsChange,
  onMinZoomChange,
}: {
  center: Coordinates | null;
  flyToTarget?: {
    latitude: number;
    longitude: number;
    zoom?: number;
    seq: number;
  } | null;
  onMapReady?: (map: L.Map) => void;
  onZoomChange?: (zoom: number) => void;
  onBoundsChange?: (bounds: RegionScanBounds, zoom: number) => void;
  onMinZoomChange?: (minZoom: number) => void;
}) {
  const map = useMap();
  const lastCenterRef = useRef<Coordinates | null>(null);
  const lastFlySeqRef = useRef<number>(0);

  useEffect(() => {
    onMapReady?.(map);
    const b = map.getBounds();
    const z = map.getZoom();
    onZoomChange?.(z);
    onBoundsChange?.(
      { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
      z
    );
  }, [map, onMapReady, onZoomChange, onBoundsChange]);

  // Keep Leaflet minZoom matched to viewport dimensions so no gray bars appear
  useEffect(() => {
    const syncMinZoom = () => {
      const nextMin = computeMinZoomForViewport(window.innerWidth, window.innerHeight);
      map.setMinZoom(nextMin);
      onMinZoomChange?.(nextMin);
      if (map.getZoom() < nextMin) {
        map.setZoom(nextMin, { animate: false });
      }
    };
    syncMinZoom();
    window.addEventListener('resize', syncMinZoom);
    return () => window.removeEventListener('resize', syncMinZoom);
  }, [map, onMinZoomChange]);

  useEffect(() => {
    if (!flyToTarget || flyToTarget.seq === lastFlySeqRef.current) return;
    lastFlySeqRef.current = flyToTarget.seq;
    lastCenterRef.current = {
      latitude: flyToTarget.latitude,
      longitude: flyToTarget.longitude,
    };
    const targetZoom = flyToTarget.zoom ?? Math.max(map.getZoom(), 7);
    map.flyTo([flyToTarget.latitude, flyToTarget.longitude], targetZoom, {
      duration: 0.8,
    });
  }, [flyToTarget, map]);

  useEffect(() => {
    if (!center) return;
    const prev = lastCenterRef.current;
    if (
      prev &&
      Math.abs(prev.latitude - center.latitude) < 1e-6 &&
      Math.abs(prev.longitude - center.longitude) < 1e-6
    ) {
      return;
    }
    lastCenterRef.current = center;
    map.panTo([center.latitude, center.longitude], { animate: true });
  }, [center, map]);

  useMapEvents({
    zoomend: (e) => {
      const m = e.target as L.Map;
      const z = m.getZoom();
      const b = m.getBounds();
      onZoomChange?.(z);
      onBoundsChange?.(
        { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
        z
      );
    },
    moveend: (e) => {
      const m = e.target as L.Map;
      const b = m.getBounds();
      onBoundsChange?.(
        { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
        m.getZoom()
      );
    },
  });

  return null;
}

export default function AirQualityMap({
  userLocation,
  userAqiColor = '#10B981',
  accuracyMeters,
  signalClass,
  radiusKm,
  samplePoints,
  safeZone,
  corridorData,
  selectedParameter,
  opacity,
  isDestinationMode,
  scanMode,
  onDestinationSelect,
  onManualLocationChange,
  regionData = [],
  selectedRegionId = null,
  onSelectRegion,
  flyToTarget = null,
  onMapReady,
  onZoomChange,
  onBoundsChange,
}: AirQualityMapProps) {
  const [heatmapUrl, setHeatmapUrl] = useState<string | null>(null);
  const [heatmapBounds, setHeatmapBounds] = useState<[[number, number], [number, number]] | null>(
    null
  );
  const [minZoom, setMinZoom] = useState<number>(() =>
    typeof window === 'undefined'
      ? 4
      : computeMinZoomForViewport(window.innerWidth, window.innerHeight)
  );

  const defaultCenter = userLocation || { latitude: -6.2, longitude: 106.816666 };

  // Generate IDW canvas overlay whenever samplePoints or selectedParameter changes
  useEffect(() => {
    if (samplePoints.length === 0 || !userLocation) {
      setHeatmapUrl(null);
      setHeatmapBounds(null);
      return;
    }

    const lats = samplePoints.map((p) => p.latitude);
    const lons = samplePoints.map((p) => p.longitude);

    const minLat = Math.min(...lats) - 0.005;
    const maxLat = Math.max(...lats) + 0.005;
    const minLon = Math.min(...lons) - 0.005;
    const maxLon = Math.max(...lons) + 0.005;

    const width = 100;
    const height = 100;

    const samples = samplePoints.map((p) => {
      let val = p.usAqi;
      if (selectedParameter === 'pm25') val = p.pollutants.pm25;
      else if (selectedParameter === 'pm10') val = p.pollutants.pm10;
      else if (selectedParameter === 'co') val = p.pollutants.co;
      else if (selectedParameter === 'no2') val = p.pollutants.no2;
      else if (selectedParameter === 'o3') val = p.pollutants.o3;

      return { x: p.longitude, y: p.latitude, val };
    });

    const grid = interpolateIdwGrid(
      samples,
      width,
      height,
      { minX: minLon, maxX: maxLon, minY: minLat, maxY: maxLat },
      2
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(width, height);
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const gridRow = height - 1 - r;
        const val = grid[gridRow * width + c];
        const colorHex = getParamColor(val, selectedParameter);
        const [red, green, blue] = hexToRgb(colorHex);

        const idx = (r * width + c) * 4;
        imgData.data[idx] = red;
        imgData.data[idx + 1] = green;
        imgData.data[idx + 2] = blue;
        imgData.data[idx + 3] = Math.round(opacity * 255);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    setHeatmapUrl(canvas.toDataURL());
    setHeatmapBounds([
      [minLat, minLon],
      [maxLat, maxLon],
    ]);
  }, [samplePoints, userLocation, selectedParameter, opacity]);

  // Neutral white accuracy circle per FR-A01 amendment
  const accuracyCircleOptions = useMemo(() => {
    const isCoarse = signalClass === 'IP_COARSE';
    return {
      color: DESIGN_TOKENS.white,
      fillColor: DESIGN_TOKENS.white,
      fillOpacity: 0.08,
      weight: 1.5,
      opacity: 0.65,
      dashArray: isCoarse ? '4, 4' : undefined,
    };
  }, [signalClass]);

  const userIcon = useMemo(() => createUserMarkerIcon(userAqiColor), [userAqiColor]);

  return (
    <div className="w-full h-full">
      <MapContainer
        center={[defaultCenter.latitude, defaultCenter.longitude]}
        zoom={radiusKm === 1 ? 15 : radiusKm === 3 ? 13 : 12}
        minZoom={minZoom}
        maxBounds={WORLD_MAX_BOUNDS}
        maxBoundsViscosity={1.0}
        worldCopyJump={false}
        scrollWheelZoom={true}
        zoomControl={false}
        className="w-full h-full"
      >
        <TileLayer
          attribution={BASEMAP.attribution}
          url={BASEMAP.url}
          noWrap={true}
          bounds={WORLD_MAX_BOUNDS}
        />

        <MapLifecycleController
          center={userLocation}
          flyToTarget={flyToTarget}
          onMapReady={onMapReady}
          onZoomChange={onZoomChange}
          onBoundsChange={onBoundsChange}
          onMinZoomChange={setMinZoom}
        />

        <MapInteractions
          routeMode={isDestinationMode}
          scanMode={scanMode}
          onSetScanPoint={(coords) => onManualLocationChange?.(coords)}
          onSetDestination={(coords) => onDestinationSelect?.(coords)}
        />

        {/* Region Layer (full-area scan mode) */}
        {scanMode === 'region' && regionData.length > 0 && (
          <RegionLayer
            regions={regionData}
            selectedParameter={selectedParameter}
            opacity={opacity}
            selectedRegionId={selectedRegionId}
            onSelectRegion={onSelectRegion}
          />
        )}

        {/* Local-mode layers */}
        {scanMode === 'local' && (
          <>
            {heatmapUrl && heatmapBounds && (
              <ImageOverlay url={heatmapUrl} bounds={heatmapBounds} opacity={1.0} zIndex={50} />
            )}

            {/* Dynamic Radius Ring (white dashed 1px) */}
            {userLocation && (
              <Circle
                center={[userLocation.latitude, userLocation.longitude]}
                radius={radiusKm * 1000}
                pathOptions={{
                  color: DESIGN_TOKENS.white,
                  dashArray: '4, 6',
                  weight: 1,
                  opacity: 0.65,
                  fill: false,
                }}
              />
            )}

            {/* Neutral White Accuracy Circle */}
            {userLocation && accuracyMeters > 0 && (
              <Circle
                center={[userLocation.latitude, userLocation.longitude]}
                radius={accuracyMeters}
                pathOptions={accuracyCircleOptions}
              />
            )}

            {/* Sample Point Markers: ring (radius 11px, stroke --ring 1.5px, fill white 8%) + colored center dot */}
            {samplePoints.map((p) => {
              if (p.pointId === 'center') return null;
              const dotColor = visibleOnDark(p.colorHex);
              return (
                <React.Fragment key={p.pointId}>
                  <CircleMarker
                    center={[p.latitude, p.longitude]}
                    radius={11}
                    pathOptions={{
                      color: DESIGN_TOKENS.ring,
                      weight: 1.5,
                      fillColor: DESIGN_TOKENS.white,
                      fillOpacity: 0.08,
                    }}
                  >
                    <Popup>
                      <div className="text-xs">
                        <p className="font-semibold">
                          {p.pointId} ({p.compassDirection})
                        </p>
                        <p>
                          AQI: <strong style={{ color: dotColor }}>{p.usAqi}</strong> ({p.category})
                        </p>
                        <p>Jarak: {formatNumberId(p.distanceKm, 2)} km</p>
                        <p className="text-[11px] opacity-80">
                          PM2.5: {formatNumberId(p.pollutants.pm25, 1)} µg/m³
                        </p>
                      </div>
                    </Popup>
                  </CircleMarker>
                  <CircleMarker
                    center={[p.latitude, p.longitude]}
                    radius={4}
                    pathOptions={{
                      stroke: false,
                      fillColor: dotColor,
                      fillOpacity: 1,
                    }}
                    interactive={false}
                  />
                </React.Fragment>
              );
            })}

            {/* Safe Zone Vector Line (white 80%) & Marker */}
            {userLocation && safeZone && safeZone.pointId !== 'center' && (
              <>
                <Polyline
                  positions={[
                    [userLocation.latitude, userLocation.longitude],
                    [safeZone.latitude, safeZone.longitude],
                  ]}
                  pathOptions={{
                    color: DESIGN_TOKENS.safeZoneLine,
                    weight: 2,
                    dashArray: '5, 8',
                  }}
                />
                <CircleMarker
                  center={[safeZone.latitude, safeZone.longitude]}
                  radius={9}
                  pathOptions={{
                    color: DESIGN_TOKENS.white,
                    weight: 2,
                    fillColor: safeZone.colorHex,
                    fillOpacity: 0.9,
                  }}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-semibold">Rekomendasi Zona Bersih</p>
                      <p>
                        AQI:{' '}
                        <strong style={{ color: visibleOnDark(safeZone.colorHex) }}>
                          {safeZone.usAqi}
                        </strong>{' '}
                        ({safeZone.category})
                      </p>
                      <p>
                        Jarak: {formatNumberId(safeZone.distanceKm, 2)} km ({safeZone.compassDirection})
                      </p>
                      <p className="text-[11px] opacity-80 mt-1">{safeZone.summary}</p>
                    </div>
                  </Popup>
                </CircleMarker>
              </>
            )}
          </>
        )}

        {/* User Marker (filled AQI color + white dot) */}
        {userLocation && (
          <Marker
            position={[userLocation.latitude, userLocation.longitude]}
            icon={userIcon}
            draggable={true}
            eventHandlers={{
              dragend: (e) => {
                const marker = e.target;
                const position = marker.getLatLng();
                onManualLocationChange?.({
                  latitude: position.lat,
                  longitude: position.lng,
                });
              },
            }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-semibold">Posisi Pengguna</p>
                <p className="font-mono">Lat: {userLocation.latitude.toFixed(6)}</p>
                <p className="font-mono">Lon: {userLocation.longitude.toFixed(6)}</p>
                <p>Akurasi: ±{Math.round(accuracyMeters)} m</p>
                <p className="text-[11px] opacity-80 mt-1">Geser penanda untuk koreksi manual.</p>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Corridor / Destination Line & Markers */}
        {corridorData && corridorData.points && corridorData.points.length === 3 && (
          <>
            <Polyline
              positions={corridorData.points.map((pt) => [pt.latitude, pt.longitude])}
              pathOptions={{
                color: DESIGN_TOKENS.white,
                weight: 2.5,
                opacity: 0.85,
              }}
            />
            {corridorData.points.map((pt) => {
              const label =
                pt.pointId === 'origin'
                  ? 'A (Asal)'
                  : pt.pointId === 'midpoint'
                  ? 'M (Tengah)'
                  : 'B (Tujuan)';
              return (
                <Marker
                  key={pt.pointId}
                  position={[pt.latitude, pt.longitude]}
                  icon={createDestinationIcon(label, pt.colorHex)}
                >
                  <Popup>
                    <div className="text-xs">
                      <p className="font-semibold">{label}</p>
                      <p>
                        AQI:{' '}
                        <strong style={{ color: visibleOnDark(pt.colorHex) }}>{pt.usAqi}</strong> (
                        {pt.category})
                      </p>
                      <p>PM2.5: {formatNumberId(pt.pm25, 1)} µg/m³</p>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </>
        )}
      </MapContainer>
    </div>
  );
}
