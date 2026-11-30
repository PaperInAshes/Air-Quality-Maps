'use client';

import React, { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Circle,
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
import MapInteractions from './MapInteractions';
import RegionLayer from './RegionLayer';
import { RegionResult } from '@/hooks/useRegionScan';
import { Layers, Map as MapIcon, ArrowLeft } from 'lucide-react';

export type PollutantParameter = 'usAqi' | 'pm25' | 'pm10' | 'co' | 'no2' | 'o3';

export interface AirQualityMapProps {
  userLocation: Coordinates | null;
  accuracyMeters: number;
  signalClass: SignalClass;
  radiusKm: 1 | 3 | 5;
  samplePoints: ScoredGridPoint[];
  safeZone: SafeZoneRecommendation | null;
  corridorData: RouteCheckResponse | null;
  selectedParameter: PollutantParameter;
  onParameterChange: (param: PollutantParameter) => void;
  isDestinationMode: boolean;
  scanMode?: 'local' | 'region';
  onDestinationSelect?: (coords: Coordinates) => void;
  onManualLocationChange?: (coords: Coordinates) => void;
  onRadiusChange?: (radius: 1 | 3 | 5) => void;
  // Region scan props
  regionData?: RegionResult[];
  onScanRegion?: (bounds: { south: number; west: number; north: number; east: number }, zoom: number) => void;
  onExitRegionMode?: () => void;
}

// Convert parameter value to EPA sub-index equivalent for color mapping (C7)
function getParamColor(val: number, param: PollutantParameter): string {
  if (param === 'pm25') {
    if (val <= 12.0) return '#10B981';
    if (val <= 35.4) return '#F59E0B';
    if (val <= 55.4) return '#F97316';
    if (val <= 150.4) return '#EF4444';
    if (val <= 250.4) return '#8B5CF6';
    return '#7F1D1D';
  } else if (param === 'pm10') {
    if (val <= 54) return '#10B981';
    if (val <= 154) return '#F59E0B';
    if (val <= 254) return '#F97316';
    if (val <= 354) return '#EF4444';
    if (val <= 424) return '#8B5CF6';
    return '#7F1D1D';
  } else if (param === 'co') {
    const ppm = val / 1145;
    if (ppm <= 4.4) return '#10B981';
    if (ppm <= 9.4) return '#F59E0B';
    if (ppm <= 12.4) return '#F97316';
    if (ppm <= 15.4) return '#EF4444';
    if (ppm <= 30.4) return '#8B5CF6';
    return '#7F1D1D';
  } else if (param === 'no2') {
    const ppb = val / 1.88;
    if (ppb <= 53) return '#10B981';
    if (ppb <= 100) return '#F59E0B';
    if (ppb <= 360) return '#F97316';
    if (ppb <= 649) return '#EF4444';
    if (ppb <= 1249) return '#8B5CF6';
    return '#7F1D1D';
  } else if (param === 'o3') {
    const ppm = val / 1960;
    if (ppm <= 0.054) return '#10B981';
    if (ppm <= 0.07) return '#F59E0B';
    if (ppbToPpm(val) <= 0.085) return '#F97316';
    if (ppbToPpm(val) <= 0.105) return '#EF4444';
    if (ppbToPpm(val) <= 0.2) return '#8B5CF6';
    return '#7F1D1D';
  } else {
    // usAqi direct
    if (val <= 50) return '#10B981';
    if (val <= 100) return '#F59E0B';
    if (val <= 150) return '#F97316';
    if (val <= 200) return '#EF4444';
    if (val <= 300) return '#8B5CF6';
    return '#7F1D1D';
  }
}

function ppbToPpm(val: number): number {
  return val / 1960;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return [r, g, b];
}

// User location icon
function createUserIcon(signalClass: SignalClass) {
  let ringColor = 'border-[#1F4E79] bg-[#1F4E79]/20';
  let dotColor = 'bg-[#1F4E79]';

  if (signalClass === 'NETWORK_MEDIUM') {
    ringColor = 'border-[#0284C7] bg-[#0284C7]/20';
    dotColor = 'bg-[#0284C7]';
  } else if (signalClass === 'IP_COARSE') {
    ringColor = 'border-[#D97706] bg-[#D97706]/20';
    dotColor = 'bg-[#D97706]';
  } else if (signalClass === 'MANUAL_OVERRIDE') {
    ringColor = 'border-[#059669] bg-[#059669]/20';
    dotColor = 'bg-[#059669]';
  }

  return L.divIcon({
    className: 'custom-user-marker',
    html: `
      <div class="relative flex items-center justify-center w-8 h-8">
        <div class="absolute w-7 h-7 rounded-full border-2 ${ringColor}"></div>
        <div class="w-3.5 h-3.5 rounded-full ${dotColor} border border-white"></div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  });
}

// Sample point icon
function createSamplePointIcon(usAqi: number, colorHex: string, isCenter: boolean = false) {
  if (isCenter) return null;
  return L.divIcon({
    className: 'custom-sample-marker',
    html: `
      <div class="flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white border border-white" style="background-color: ${colorHex};">
        ${usAqi}
      </div>
    `,
    iconSize: [30, 20],
    iconAnchor: [15, 10],
  });
}

// Safe zone star icon
function createSafeZoneIcon() {
  return L.divIcon({
    className: 'custom-safezone-marker',
    html: `
      <div class="flex items-center justify-center w-7 h-7 bg-[#10B981] text-white rounded-full border-2 border-white font-bold text-xs">
        ★
      </div>
    `,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

// Destination icon
function createDestinationIcon(label: string, color: string) {
  return L.divIcon({
    className: 'custom-dest-marker',
    html: `
      <div class="flex flex-col items-center">
        <div class="px-2 py-0.5 rounded text-[11px] font-bold text-white border border-white" style="background-color: ${color};">
          ${label}
        </div>
        <div class="w-2 h-2 rotate-45 -mt-1" style="background-color: ${color};"></div>
      </div>
    `,
    iconSize: [40, 24],
    iconAnchor: [20, 24],
  });
}

// Zoom watcher — emits zoom level changes
const REGION_SCAN_MAX_ZOOM = 9;

function ZoomWatcher({ onZoomChange }: { onZoomChange: (zoom: number) => void }) {
  useMapEvents({
    zoomend: (e) => onZoomChange(e.target.getZoom()),
  });
  return null;
}

// Map Center Synchronization Controller
function MapViewController({ center }: { center: Coordinates | null }) {
  const map = useMap();

  useEffect(() => {
    if (center) {
      map.panTo([center.latitude, center.longitude], { animate: true });
    }
  }, [center, map]);

  return null;
}

export default function AirQualityMap({
  userLocation,
  accuracyMeters,
  signalClass,
  radiusKm,
  samplePoints,
  safeZone,
  corridorData,
  selectedParameter,
  onParameterChange,
  isDestinationMode,
  scanMode = 'local',
  onDestinationSelect,
  onManualLocationChange,
  onRadiusChange,
  regionData = [],
  onScanRegion,
  onExitRegionMode,
}: AirQualityMapProps) {
  const [opacity, setOpacity] = useState<number>(0.55);
  const [heatmapUrl, setHeatmapUrl] = useState<string | null>(null);
  const [heatmapBounds, setHeatmapBounds] = useState<[[number, number], [number, number]] | null>(
    null
  );
  const [currentZoom, setCurrentZoom] = useState<number>(13);
  const mapRef = React.useRef<L.Map | null>(null);

  const showRegionScanButton = currentZoom <= REGION_SCAN_MAX_ZOOM && scanMode === 'local';

  const handleScanRegion = () => {
    if (!mapRef.current || !onScanRegion) return;
    const b = mapRef.current.getBounds();
    onScanRegion(
      {
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
      },
      mapRef.current.getZoom()
    );
  };

  const defaultCenter = userLocation || { latitude: -6.2, longitude: 106.816666 };

  // Generate IDW canvas overlay whenever samplePoints or selectedParameter changes
  useEffect(() => {
    if (samplePoints.length === 0 || !userLocation) return;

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

      return {
        x: p.longitude,
        y: p.latitude,
        val,
      };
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
    const dataUrl = canvas.toDataURL();

    setHeatmapUrl(dataUrl);
    setHeatmapBounds([
      [minLat, minLon],
      [maxLat, maxLon],
    ]);
  }, [samplePoints, userLocation, selectedParameter, opacity]);

  const accuracyCircleOptions = useMemo(() => {
    let strokeColor = '#1F4E79';
    let fillColor = '#1F4E79';
    let dashArray = undefined;

    if (signalClass === 'NETWORK_MEDIUM') {
      strokeColor = '#0284C7';
      fillColor = '#0284C7';
    } else if (signalClass === 'IP_COARSE') {
      strokeColor = '#D97706';
      fillColor = '#D97706';
      dashArray = '4, 4';
    } else if (signalClass === 'MANUAL_OVERRIDE') {
      strokeColor = '#059669';
      fillColor = '#059669';
    }

    return {
      color: strokeColor,
      fillColor,
      fillOpacity: 0.15,
      weight: 1.5,
      dashArray,
    };
  }, [signalClass]);

  return (
    <div className="relative w-full h-full">
      {/* Parameter & Opacity Map Control Overlay (FR-B01 / FR-C03) */}
      <div className="absolute top-3 right-3 z-[1000] flex flex-col gap-2 pointer-events-auto" data-overlay-control="true">
        <div className="bg-white p-2.5 rounded border border-[#D4D4D0] text-xs text-[#1C1C1A] flex flex-col gap-2 min-w-[200px]">
          <div className="flex items-center justify-between font-semibold text-[#1C1C1A] pb-1.5 border-b border-[#F4F4F2]">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[#1F4E79]" />
              Lapisan Heatmap
            </span>
          </div>

          {/* Parameter Dropdown */}
          <div>
            <label className="text-[11px] text-[#5C5C58] block mb-1">Parameter:</label>
            <select
              value={selectedParameter}
              onChange={(e) => onParameterChange(e.target.value as PollutantParameter)}
              className="w-full bg-white border border-[#D4D4D0] rounded px-2 py-1 text-xs text-[#1C1C1A] focus:outline-none focus:border-[#1F4E79]"
            >
              <option value="usAqi">US EPA AQI (Komposit)</option>
              <option value="pm25">PM2.5 (Partikel Halus)</option>
              <option value="pm10">PM10 (Partikel Kasar)</option>
              <option value="co">CO (Karbon Monoksida)</option>
              <option value="no2">NO2 (Nitrogen Dioksida)</option>
              <option value="o3">O3 (Ozon Permukaan)</option>
            </select>
          </div>

          {/* Opacity Slider */}
          <div>
            <div className="flex justify-between text-[11px] text-[#5C5C58] mb-1">
              <span>Opasitas:</span>
              <span className="font-mono">{Math.round(opacity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="0.9"
              step="0.05"
              value={opacity}
              onChange={(e) => setOpacity(parseFloat(e.target.value))}
              className="w-full accent-[#1F4E79] cursor-pointer"
            />
          </div>

          {/* Radius Segment Control (local mode only) */}
          {onRadiusChange && scanMode === 'local' && (
            <div>
              <label className="text-[11px] text-[#5C5C58] block mb-1">Radius Pemantauan:</label>
              <div className="flex gap-1">
                {([1, 3, 5] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => onRadiusChange(r)}
                    className={`flex-1 py-1 rounded text-[11px] font-semibold border transition ${
                      radiusKm === r
                        ? 'bg-[#1F4E79] text-white border-[#1F4E79]'
                        : 'bg-[#F4F4F2] text-[#5C5C58] border-[#D4D4D0] hover:bg-[#EAEAE6]'
                    }`}
                  >
                    {r} km
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Region Scan / Exit button — shown when zoom <= 9 or in region mode */}
      {(showRegionScanButton || scanMode === 'region') && (
        <div className="absolute top-3 left-3 z-[1000] pointer-events-auto" data-overlay-control="true">
          {scanMode === 'region' ? (
            <button
              onClick={onExitRegionMode}
              className="flex items-center gap-1.5 bg-white border border-[#D4D4D0] rounded px-3 py-1.5 text-xs font-semibold text-[#1C1C1A] hover:bg-[#F4F4F2] min-h-[44px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Kembali ke titik lokal
            </button>
          ) : (
            <button
              onClick={handleScanRegion}
              className="flex items-center gap-1.5 bg-[#1F4E79] text-white border border-[#1F4E79] rounded px-3 py-1.5 text-xs font-semibold hover:bg-[#163a5c] min-h-[44px]"
            >
              <MapIcon className="w-3.5 h-3.5" />
              Pindai seluruh area
            </button>
          )}
        </div>
      )}

      {/* Map Control Guide (FR-C02) - Bottom Right, above AQI Legend */}
      <div className="absolute bottom-[80px] right-3 z-[1000] bg-white px-2.5 py-1 rounded border border-[#D4D4D0] text-[10px] text-[#5C5C58] pointer-events-auto" data-overlay-control="true">
        Klik kiri: pindahkan titik pindaian | Klik kanan + seret: geser peta | Scroll: zoom
      </div>

      {/* AQI Color Scale Legend (FR-B01 / FR-C03) - Right Bottom, 28px bottom margin */}
      <div className="absolute bottom-[28px] right-3 z-[1000] bg-white px-3 py-2 rounded border border-[#D4D4D0] text-[10px] text-[#1C1C1A] pointer-events-auto" data-overlay-control="true">
        <div className="font-semibold text-[#1C1C1A] mb-1.5">Skala Indeks Kualitas Udara (AQI)</div>
        <div className="flex flex-col gap-1">
          <div className="grid grid-cols-6 h-3 w-56 rounded-sm overflow-hidden border border-[#D4D4D0]">
            <div className="bg-[#10B981]" title="0-50 Baik"></div>
            <div className="bg-[#F59E0B]" title="51-100 Sedang"></div>
            <div className="bg-[#F97316]" title="101-150 Tidak Sehat (Kelompok Sensitif)"></div>
            <div className="bg-[#EF4444]" title="151-200 Tidak Sehat"></div>
            <div className="bg-[#8B5CF6]" title="201-300 Sangat Tidak Sehat"></div>
            <div className="bg-[#7F1D1D]" title=">300 Berbahaya"></div>
          </div>
          <div className="grid grid-cols-6 w-56 text-[9px] text-[#5C5C58] text-center font-mono">
            <span>0-50</span>
            <span>51-100</span>
            <span>101-150</span>
            <span>151-200</span>
            <span>201-300</span>
            <span>&gt;300</span>
          </div>
        </div>
      </div>

      {/* Leaflet Map Container */}
      <MapContainer
        center={[defaultCenter.latitude, defaultCenter.longitude]}
        zoom={radiusKm === 1 ? 15 : radiusKm === 3 ? 13 : 12}
        scrollWheelZoom={true}
        className="w-full h-full"
        ref={(m) => { mapRef.current = m; }}
      >
        <TileLayer
          attribution={BASEMAP.attribution}
          url={BASEMAP.url}
        />

        <MapViewController center={userLocation} />
        <ZoomWatcher onZoomChange={setCurrentZoom} />

        {/* Map Pointer Gestures: right-drag pan, left-click scan/destination */}
        <MapInteractions
          routeMode={isDestinationMode}
          scanMode={scanMode}
          onSetScanPoint={(coords) => onManualLocationChange?.(coords)}
          onSetDestination={(coords) => onDestinationSelect?.(coords)}
        />

        {/* Region Layer (mode region) */}
        {scanMode === 'region' && regionData.length > 0 && (
          <RegionLayer
            regions={regionData}
            selectedParameter={selectedParameter}
            opacity={opacity}
          />
        )}

        {/* Local-mode layers — hidden in region mode */}
        {scanMode === 'local' && (
          <>
            {/* Heatmap IDW Layer (FR-B01) */}
            {heatmapUrl && heatmapBounds && (
              <ImageOverlay url={heatmapUrl} bounds={heatmapBounds} opacity={1.0} zIndex={50} />
            )}

            {/* Dynamic Radius Ring (FR-A03) */}
            {userLocation && (
              <Circle
                center={[userLocation.latitude, userLocation.longitude]}
                radius={radiusKm * 1000}
                pathOptions={{
                  color: '#94A3B8',
                  dashArray: '6, 8',
                  weight: 2,
                  fill: false,
                }}
              />
            )}

            {/* Accuracy Uncertainty Circle (FR-A01) */}
            {userLocation && accuracyMeters > 0 && (
              <Circle
                center={[userLocation.latitude, userLocation.longitude]}
                radius={accuracyMeters}
                pathOptions={accuracyCircleOptions}
              />
            )}

            {/* Sample Point Markers (FR-A03) */}
            {samplePoints.map((p) => {
              if (p.pointId === 'center') return null;
              const icon = createSamplePointIcon(p.usAqi, p.colorHex);
              if (!icon) return null;

              return (
                <Marker key={p.pointId} position={[p.latitude, p.longitude]} icon={icon}>
                  <Popup>
                    <div className="text-xs text-[#1C1C1A]">
                      <p className="font-semibold">{p.pointId} ({p.compassDirection})</p>
                      <p>AQI: <span className="font-bold" style={{ color: p.colorHex }}>{p.usAqi}</span> ({p.category})</p>
                      <p>Jarak: {p.distanceKm.toFixed(2)} km</p>
                      <p className="text-[11px] text-[#5C5C58]">PM2.5: {p.pollutants.pm25} µg/m³</p>
                    </div>
                  </Popup>
                </Marker>
              );
            })}

            {/* Safe Zone Vector Line & Marker (FR-A03) */}
            {userLocation && safeZone && safeZone.pointId !== 'center' && (
              <>
                <Polyline
                  positions={[
                    [userLocation.latitude, userLocation.longitude],
                    [safeZone.latitude, safeZone.longitude],
                  ]}
                  pathOptions={{
                    color: '#10B981',
                    weight: 2.5,
                    dashArray: '5, 8',
                  }}
                />
                <Marker
                  position={[safeZone.latitude, safeZone.longitude]}
                  icon={createSafeZoneIcon()}
                >
                  <Popup>
                    <div className="text-xs text-[#1C1C1A]">
                      <p className="font-semibold text-[#065F46]">Rekomendasi Zona Bersih</p>
                      <p>AQI: <span className="font-bold text-[#10B981]">{safeZone.usAqi}</span> ({safeZone.category})</p>
                      <p>Jarak: {safeZone.distanceKm} km ({safeZone.compassDirection})</p>
                      <p className="text-[11px] text-[#5C5C58] mt-1">{safeZone.summary}</p>
                    </div>
                  </Popup>
                </Marker>
              </>
            )}
          </>
        )}

        {/* User Marker — always shown */}
        {userLocation && (
          <Marker
            position={[userLocation.latitude, userLocation.longitude]}
            icon={createUserIcon(signalClass)}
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
              <div className="text-xs text-[#1C1C1A]">
                <p className="font-semibold">Posisi Pengguna</p>
                <p>Lat: {userLocation.latitude.toFixed(6)}</p>
                <p>Lon: {userLocation.longitude.toFixed(6)}</p>
                <p>Akurasi: ±{Math.round(accuracyMeters)}m</p>
                <p className="text-[11px] text-[#5C5C58] mt-1">Geser penanda untuk koreksi manual.</p>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Corridor / Destination Line & Markers (FR-A05) */}
        {corridorData && corridorData.points && corridorData.points.length === 3 && (
          <>
            <Polyline
              positions={corridorData.points.map((pt) => [pt.latitude, pt.longitude])}
              pathOptions={{
                color: '#1F4E79',
                weight: 3,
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
                    <div className="text-xs text-[#1C1C1A]">
                      <p className="font-semibold">{label}</p>
                      <p>AQI: <span className="font-bold" style={{ color: pt.colorHex }}>{pt.usAqi}</span> ({pt.category})</p>
                      <p>PM2.5: {pt.pm25} µg/m³</p>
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
