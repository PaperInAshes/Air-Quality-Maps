'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { AlertTriangle, Compass, Eye, Layers, MapPin, Navigation } from 'lucide-react';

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
  onDestinationSelect?: (coords: Coordinates) => void;
  onManualLocationChange?: (coords: Coordinates) => void;
  onRadiusChange?: (radius: 1 | 3 | 5) => void;
}

// Convert parameter value to EPA sub-index equivalent for color mapping (C7)
function getParamColor(val: number, param: PollutantParameter): string {
  let subIndex = val;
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
    if (ppm <= 0.085) return '#F97316';
    if (ppm <= 0.105) return '#EF4444';
    if (ppm <= 0.2) return '#8B5CF6';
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

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return [r, g, b];
}

// User location icon
function createUserIcon(signalClass: SignalClass) {
  let ringColor = 'border-blue-500 bg-blue-500/20';
  let dotColor = 'bg-blue-600';

  if (signalClass === 'NETWORK_MEDIUM') {
    ringColor = 'border-sky-400 bg-sky-400/20';
    dotColor = 'bg-sky-500';
  } else if (signalClass === 'IP_COARSE') {
    ringColor = 'border-orange-500 bg-orange-500/20';
    dotColor = 'bg-orange-600';
  } else if (signalClass === 'MANUAL_OVERRIDE') {
    ringColor = 'border-emerald-500 bg-emerald-500/20';
    dotColor = 'bg-emerald-600';
  }

  return L.divIcon({
    className: 'custom-user-marker',
    html: `
      <div class="relative flex items-center justify-center w-8 h-8">
        <div class="absolute w-8 h-8 rounded-full border-2 animate-ping ${ringColor}"></div>
        <div class="absolute w-6 h-6 rounded-full border-2 ${ringColor}"></div>
        <div class="w-3 h-3 rounded-full ${dotColor} shadow-md"></div>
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
      <div class="flex items-center justify-center px-1.5 py-0.5 rounded-full text-[10px] font-bold text-white shadow-md border border-white/60" style="background-color: ${colorHex};">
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
      <div class="flex items-center justify-center w-7 h-7 bg-emerald-600 text-white rounded-full border-2 border-white shadow-lg animate-bounce">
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
        <div class="px-2 py-0.5 rounded text-[11px] font-bold text-white shadow-lg" style="background-color: ${color};">
          ${label}
        </div>
        <div class="w-2 h-2 rotate-45 -mt-1" style="background-color: ${color};"></div>
      </div>
    `,
    iconSize: [40, 24],
    iconAnchor: [20, 24],
  });
}

// Map Click and View Synchronization Controller
function MapController({
  center,
  isDestinationMode,
  onMapClick,
}: {
  center: Coordinates | null;
  isDestinationMode: boolean;
  onMapClick: (coords: Coordinates) => void;
}) {
  const map = useMap();

  useMapEvents({
    click(e) {
      onMapClick({ latitude: e.latlng.lat, longitude: e.latlng.lng });
    },
  });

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
  onDestinationSelect,
  onManualLocationChange,
  onRadiusChange,
}: AirQualityMapProps) {
  const [opacity, setOpacity] = useState<number>(0.55);
  const [heatmapUrl, setHeatmapUrl] = useState<string | null>(null);
  const [heatmapBounds, setHeatmapBounds] = useState<[[number, number], [number, number]] | null>(
    null
  );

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

    const grid = interpolateIdwGrid(samples, width, height, {
      minX: minLon,
      maxX: maxLon,
      minY: minLat,
      maxY: maxLat,
    });

    // Render onto an offscreen canvas
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(width, height);
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        // Invert row index because canvas y increases downward while latitude increases upward
        const gridIndex = (height - 1 - r) * width + c;
        const val = grid[gridIndex];
        const hex = getParamColor(val, selectedParameter);
        const [red, green, blue] = hexToRgb(hex);

        const pixelIndex = (r * width + c) * 4;
        imgData.data[pixelIndex] = red;
        imgData.data[pixelIndex + 1] = green;
        imgData.data[pixelIndex + 2] = blue;
        imgData.data[pixelIndex + 3] = Math.round(255 * opacity);
      }
    }
    ctx.putImageData(imgData, 0, 0);

    setHeatmapUrl(canvas.toDataURL());
    setHeatmapBounds([
      [minLat, minLon],
      [maxLat, maxLon],
    ]);
  }, [samplePoints, selectedParameter, opacity, userLocation]);

  const accuracyCircleOptions = useMemo(() => {
    if (signalClass === 'GNSS_HIGH') {
      return { color: '#1D4ED8', fillColor: '#2563EB', fillOpacity: 0.15, weight: 1.5 };
    }
    if (signalClass === 'NETWORK_MEDIUM') {
      return { color: '#0284C7', fillColor: '#38BDF8', fillOpacity: 0.15, weight: 1.5 };
    }
    if (signalClass === 'IP_COARSE') {
      return { color: '#EA580C', fillColor: '#F97316', fillOpacity: 0.18, weight: 1.5 };
    }
    return { color: '#059669', fillColor: '#10B981', fillOpacity: 0.15, weight: 1.5 };
  }, [signalClass]);

  const handleMapClick = (coords: Coordinates) => {
    if (isDestinationMode) {
      onDestinationSelect?.(coords);
    } else {
      onManualLocationChange?.(coords);
    }
  };

  return (
    <div className="relative w-full h-full min-h-[420px] rounded-xl overflow-hidden border border-slate-700 shadow-xl bg-slate-900">
      {/* Low Accuracy Warning Banner (FR-A01) */}
      {signalClass === 'IP_COARSE' && (
        <div className="absolute top-3 left-14 z-[1000] flex items-center gap-2 bg-amber-500/90 text-slate-950 px-3 py-1.5 rounded-lg shadow-lg text-xs font-semibold backdrop-blur-sm animate-pulse">
          <AlertTriangle className="w-4 h-4" />
          <span>Akurasi lokasi rendah (±{Math.round(accuracyMeters)}m). Geser pin atau klik peta untuk koreksi.</span>
        </div>
      )}

      {/* Floating Controls Overlay */}
      <div className="absolute top-3 right-3 z-[1000] flex flex-col gap-2 bg-slate-900/90 p-2 rounded-lg border border-slate-700 shadow-xl backdrop-blur-md text-xs">
        {/* Parameter Selector (FR-B01) */}
        <div className="flex flex-col gap-1">
          <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-blue-400" />
            Parameter Heatmap
          </label>
          <div className="grid grid-cols-3 gap-1">
            {(['usAqi', 'pm25', 'pm10', 'co', 'no2', 'o3'] as PollutantParameter[]).map((p) => (
              <button
                key={p}
                onClick={() => onParameterChange(p)}
                className={`px-2 py-1 rounded text-[11px] font-medium transition ${
                  selectedParameter === p
                    ? 'bg-blue-600 text-white shadow'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {p === 'usAqi' ? 'AQI' : p.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Heatmap Opacity Slider */}
        <div className="flex flex-col gap-1 pt-1 border-t border-slate-800">
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>Opasitas Layer</span>
            <span>{Math.round(opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.1"
            max="0.9"
            step="0.05"
            value={opacity}
            onChange={(e) => setOpacity(parseFloat(e.target.value))}
            className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
          />
        </div>

        {/* Radius Selector (FR-A03) */}
        {onRadiusChange && (
          <div className="flex flex-col gap-1 pt-1 border-t border-slate-800">
            <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-emerald-400" />
              Radius Pemindaian
            </label>
            <div className="flex gap-1">
              {([1, 3, 5] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => onRadiusChange(r)}
                  className={`flex-1 py-1 rounded text-[11px] font-semibold transition ${
                    radiusKm === r
                      ? 'bg-emerald-600 text-white shadow'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {r} km
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* AQI Color Scale Legend (FR-B01) */}
      <div className="absolute bottom-3 left-3 z-[1000] bg-slate-900/90 px-2.5 py-1.5 rounded-lg border border-slate-700 shadow-xl backdrop-blur-md text-[10px] text-slate-300">
        <div className="font-semibold text-slate-200 mb-1">Skala Indeks Kualitas Udara (AQI)</div>
        <div className="flex items-center gap-1">
          <span className="w-4 h-3 rounded-sm bg-[#10B981] inline-block" title="0-50 Baik"></span>
          <span>0-50</span>
          <span className="w-4 h-3 rounded-sm bg-[#F59E0B] inline-block ml-1" title="51-100 Sedang"></span>
          <span>51-100</span>
          <span className="w-4 h-3 rounded-sm bg-[#F97316] inline-block ml-1" title="101-150 Sensitif"></span>
          <span>101-150</span>
          <span className="w-4 h-3 rounded-sm bg-[#EF4444] inline-block ml-1" title="151-200 Tidak Sehat"></span>
          <span>151-200</span>
          <span className="w-4 h-3 rounded-sm bg-[#8B5CF6] inline-block ml-1" title="201-300 Sangat Tidak Sehat"></span>
          <span>201-300</span>
          <span className="w-4 h-3 rounded-sm bg-[#7F1D1D] inline-block ml-1" title=">300 Berbahaya"></span>
          <span>&gt;300</span>
        </div>
      </div>

      {/* Leaflet Map Container */}
      <MapContainer
        center={[defaultCenter.latitude, defaultCenter.longitude]}
        zoom={radiusKm === 1 ? 15 : radiusKm === 3 ? 13 : 12}
        scrollWheelZoom={true}
        className="w-full h-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapController
          center={userLocation}
          isDestinationMode={isDestinationMode}
          onMapClick={handleMapClick}
        />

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

        {/* User Draggable Marker (FR-A01) */}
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
              <div className="text-xs text-slate-900">
                <p className="font-bold">Posisi Pengguna</p>
                <p>Lat: {userLocation.latitude.toFixed(6)}</p>
                <p>Lon: {userLocation.longitude.toFixed(6)}</p>
                <p>Akurasi: ±{Math.round(accuracyMeters)}m</p>
                <p className="text-[10px] text-slate-500 mt-1">Geser marker untuk koreksi manual.</p>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Sample Point Markers (FR-A03) */}
        {samplePoints.map((p) => {
          if (p.pointId === 'center') return null;
          const icon = createSamplePointIcon(p.usAqi, p.colorHex);
          if (!icon) return null;

          return (
            <Marker key={p.pointId} position={[p.latitude, p.longitude]} icon={icon}>
              <Popup>
                <div className="text-xs text-slate-900">
                  <p className="font-bold">{p.pointId} ({p.compassDirection})</p>
                  <p>AQI: <span className="font-bold" style={{ color: p.colorHex }}>{p.usAqi}</span> ({p.category})</p>
                  <p>Jarak: {p.distanceKm.toFixed(2)} km</p>
                  <p className="text-[10px] text-slate-600">PM2.5: {p.pollutants.pm25} µg/m³</p>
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
                weight: 3,
                dashArray: '5, 8',
              }}
            />
            <Marker
              position={[safeZone.latitude, safeZone.longitude]}
              icon={createSafeZoneIcon()}
            >
              <Popup>
                <div className="text-xs text-slate-900">
                  <p className="font-bold text-emerald-700">★ Rekomendasi Zona Bersih</p>
                  <p>AQI: <span className="font-bold text-emerald-600">{safeZone.usAqi}</span> ({safeZone.category})</p>
                  <p>Jarak: {safeZone.distanceKm} km ({safeZone.compassDirection})</p>
                  <p className="text-[11px] text-slate-600 mt-1">{safeZone.summary}</p>
                </div>
              </Popup>
            </Marker>
          </>
        )}

        {/* Corridor / Destination Line & Markers (FR-A05) */}
        {corridorData && corridorData.points && corridorData.points.length === 3 && (
          <>
            <Polyline
              positions={corridorData.points.map((pt) => [pt.latitude, pt.longitude])}
              pathOptions={{
                color: '#8B5CF6',
                weight: 4,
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
                    <div className="text-xs text-slate-900">
                      <p className="font-bold">{label}</p>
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
