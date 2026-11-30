'use client';

import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useMap, useMapEvents, CircleMarker } from 'react-leaflet';
import L from 'leaflet';
import { RegionResult } from '@/hooks/useRegionScan';
import { PollutantParameter } from './AirQualityMap';
import RegionCard from './RegionCard';
import {
  calculateSubIndexCo,
  calculateSubIndexNo2,
  calculateSubIndexO3,
  calculateSubIndexPm10,
  calculateSubIndexPm25,
  getAqiCategory,
} from '@/lib/aqi-calculator';
import { haversineDistanceKm } from '@/lib/geodesy';
import { visibleOnDark } from '@/lib/aqi-display';
import { DESIGN_TOKENS } from '@/lib/design-tokens';

interface RegionLayerProps {
  regions: RegionResult[];
  selectedParameter: PollutantParameter;
  opacity: number;
  selectedRegionId?: string | null;
  onSelectRegion?: (region: RegionResult) => void;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  return [
    parseInt(c.substring(0, 2), 16),
    parseInt(c.substring(2, 4), 16),
    parseInt(c.substring(4, 6), 16),
  ];
}

function getRegionValue(r: RegionResult, param: PollutantParameter): number | null {
  if (r.status === 'unavailable') return null;
  if (param === 'usAqi') return r.usAqi;
  const p = r.pollutants[param as keyof typeof r.pollutants];
  return p?.value ?? null;
}

function getParamAqiColor(val: number, param: PollutantParameter): string {
  let subIndex = val;
  if (param === 'pm25') subIndex = calculateSubIndexPm25(val);
  else if (param === 'pm10') subIndex = calculateSubIndexPm10(val);
  else if (param === 'co') subIndex = calculateSubIndexCo(val);
  else if (param === 'no2') subIndex = calculateSubIndexNo2(val);
  else if (param === 'o3') subIndex = calculateSubIndexO3(val);
  return getAqiCategory(subIndex).colorHex;
}

// Canvas IDW heatmap painted on map moveend/zoomend
function RegionHeatmap({
  regions,
  selectedParameter,
  opacity,
}: {
  regions: RegionResult[];
  selectedParameter: PollutantParameter;
  opacity: number;
}) {
  const map = useMap();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayRef = useRef<L.ImageOverlay | null>(null);

  const CELL_PX = 8;

  const paint = useCallback(() => {
    const zoom = map.getZoom();
    const maxDistKm = zoom <= 6 ? 220 : 140;
    const samples = regions
      .map((r) => ({ lat: r.latitude, lon: r.longitude, val: getRegionValue(r, selectedParameter) }))
      .filter((s) => s.val !== null) as Array<{ lat: number; lon: number; val: number }>;

    if (samples.length === 0) {
      if (overlayRef.current) {
        overlayRef.current.remove();
        overlayRef.current = null;
      }
      return;
    }

    const bounds = map.getBounds();
    const size = map.getSize();
    const cols = Math.max(1, Math.ceil(size.x / CELL_PX));
    const rows = Math.max(1, Math.ceil(size.y / CELL_PX));

    if (!canvasRef.current) {
      canvasRef.current = document.createElement('canvas');
    }
    const canvas = canvasRef.current;
    canvas.width = cols;
    canvas.height = rows;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.createImageData(cols, rows);
    const south = bounds.getSouth();
    const north = bounds.getNorth();
    const west = bounds.getWest();
    const east = bounds.getEast();

    for (let row = 0; row < rows; row++) {
      const lat = north - ((row + 0.5) / rows) * (north - south);
      for (let col = 0; col < cols; col++) {
        const lon = west + ((col + 0.5) / cols) * (east - west);

        let sumW = 0;
        let sumWV = 0;
        let minDist = Infinity;

        for (const s of samples) {
          const d = haversineDistanceKm(
            { latitude: lat, longitude: lon },
            { latitude: s.lat, longitude: s.lon }
          );
          if (d < minDist) minDist = d;
          if (d < 0.001) {
            sumW = 1;
            sumWV = s.val;
            break;
          }
          const w = 1 / (d * d);
          sumW += w;
          sumWV += w * s.val;
        }

        const idx = (row * cols + col) * 4;
        if (minDist > maxDistKm || sumW === 0) {
          imgData.data[idx + 3] = 0;
          continue;
        }

        const val = sumWV / sumW;
        const color = getParamAqiColor(val, selectedParameter);
        const [r, g, b] = hexToRgb(color);
        imgData.data[idx] = r;
        imgData.data[idx + 1] = g;
        imgData.data[idx + 2] = b;
        imgData.data[idx + 3] = Math.round(opacity * 255);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const dataUrl = canvas.toDataURL();
    const leafBounds: L.LatLngBoundsExpression = [
      [south, west],
      [north, east],
    ];

    if (overlayRef.current) {
      overlayRef.current.setUrl(dataUrl);
      overlayRef.current.setBounds(L.latLngBounds(leafBounds));
    } else {
      overlayRef.current = L.imageOverlay(dataUrl, leafBounds, { opacity: 1, zIndex: 50 }).addTo(map);
    }
  }, [map, regions, selectedParameter, opacity]);

  useMapEvents({
    moveend: paint,
    zoomend: paint,
  });

  useEffect(() => {
    paint();
    return () => {
      if (overlayRef.current) {
        overlayRef.current.remove();
        overlayRef.current = null;
      }
    };
  }, [paint]);

  return null;
}

export default function RegionLayer({
  regions,
  selectedParameter,
  opacity,
  selectedRegionId = null,
  onSelectRegion,
}: RegionLayerProps) {
  const [hoveredRegion, setHoveredRegion] = useState<RegionResult | null>(null);
  const [pinnedRegion, setPinnedRegion] = useState<RegionResult | null>(null);
  const [cardPos, setCardPos] = useState<{ x: number; y: number } | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const map = useMap();
  const canvasRenderer = useMemo(() => L.canvas({ padding: 0.5 }), []);

  useEffect(() => {
    if (!selectedRegionId) return;
    const found = regions.find((r) => r.id === selectedRegionId);
    if (found) {
      setPinnedRegion(found);
      const pt = map.latLngToContainerPoint([found.latitude, found.longitude]);
      setCardPos({ x: pt.x, y: pt.y });
    }
  }, [selectedRegionId, regions, map]);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  const displayedCard = pinnedRegion ?? hoveredRegion;

  // Keep pinned/hovered card anchored to marker during pan/zoom
  const updateCardPosition = useCallback(() => {
    if (!displayedCard) return;
    const pt = map.latLngToContainerPoint([displayedCard.latitude, displayedCard.longitude]);
    setCardPos({ x: pt.x, y: pt.y });
  }, [displayedCard, map]);

  useMapEvents({
    move: updateCardPosition,
    zoom: updateCardPosition,
  });

  const handleMouseOver = useCallback(
    (region: RegionResult, e: L.LeafletMouseEvent) => {
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = setTimeout(() => {
        const point = map.latLngToContainerPoint(e.latlng);
        setCardPos({ x: point.x, y: point.y });
        setHoveredRegion(region);
      }, 80);
    },
    [map]
  );

  const handleMouseOut = useCallback(() => {
    if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    leaveTimerRef.current = setTimeout(() => {
      setHoveredRegion(null);
      if (!pinnedRegion) {
        setCardPos(null);
      }
    }, 150);
  }, [pinnedRegion]);

  const handleClick = useCallback(
    (region: RegionResult, e: L.LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(e);
      const point = map.latLngToContainerPoint(e.latlng);
      setCardPos({ x: point.x, y: point.y });
      setPinnedRegion((prev) => (prev?.id === region.id ? null : region));
      onSelectRegion?.(region);
    },
    [map, onSelectRegion]
  );

  return (
    <>
      <RegionHeatmap regions={regions} selectedParameter={selectedParameter} opacity={opacity} />

      {regions.map((region) => {
        const isUnavailable = region.status === 'unavailable';
        const isSelected = region.id === selectedRegionId;
        const baseColor = region.colorHex ?? '#10B981';
        const visibleColor = visibleOnDark(baseColor);

        if (isUnavailable) {
          return (
            <React.Fragment key={region.id}>
              <CircleMarker
                center={[region.latitude, region.longitude]}
                radius={9}
                renderer={canvasRenderer}
                pathOptions={{
                  color: DESIGN_TOKENS.unavailable,
                  weight: 1.5,
                  dashArray: '3, 3',
                  fillColor: DESIGN_TOKENS.ringFill,
                  fillOpacity: 0.2,
                }}
                eventHandlers={{
                  mouseover: (e) => handleMouseOver(region, e as L.LeafletMouseEvent),
                  mouseout: handleMouseOut,
                  click: (e) => handleClick(region, e as L.LeafletMouseEvent),
                }}
              />
              <CircleMarker
                center={[region.latitude, region.longitude]}
                radius={3}
                renderer={canvasRenderer}
                pathOptions={{
                  stroke: false,
                  fillColor: DESIGN_TOKENS.unavailable,
                  fillOpacity: 1,
                }}
                interactive={false}
              />
            </React.Fragment>
          );
        }

        if (isSelected) {
          return (
            <React.Fragment key={region.id}>
              <CircleMarker
                center={[region.latitude, region.longitude]}
                radius={10}
                renderer={canvasRenderer}
                pathOptions={{
                  color: visibleColor !== baseColor ? DESIGN_TOKENS.white : baseColor,
                  weight: 2,
                  fillColor: baseColor,
                  fillOpacity: 1,
                }}
                eventHandlers={{
                  mouseover: (e) => handleMouseOver(region, e as L.LeafletMouseEvent),
                  mouseout: handleMouseOut,
                  click: (e) => handleClick(region, e as L.LeafletMouseEvent),
                }}
              />
              <CircleMarker
                center={[region.latitude, region.longitude]}
                radius={3}
                renderer={canvasRenderer}
                pathOptions={{
                  stroke: false,
                  fillColor: DESIGN_TOKENS.white,
                  fillOpacity: 1,
                }}
                interactive={false}
              />
            </React.Fragment>
          );
        }

        return (
          <React.Fragment key={region.id}>
            <CircleMarker
              center={[region.latitude, region.longitude]}
              radius={10}
              renderer={canvasRenderer}
              pathOptions={{
                color: DESIGN_TOKENS.ring,
                weight: 1.5,
                fillColor: DESIGN_TOKENS.white,
                fillOpacity: 0.08,
              }}
              eventHandlers={{
                mouseover: (e) => handleMouseOver(region, e as L.LeafletMouseEvent),
                mouseout: handleMouseOut,
                click: (e) => handleClick(region, e as L.LeafletMouseEvent),
              }}
            />
            <CircleMarker
              center={[region.latitude, region.longitude]}
              radius={4}
              renderer={canvasRenderer}
              pathOptions={{
                stroke: false,
                fillColor: visibleColor,
                fillOpacity: 1,
              }}
              interactive={false}
            />
          </React.Fragment>
        );
      })}

      {displayedCard && cardPos && (
        <RegionCard
          region={displayedCard}
          posX={cardPos.x}
          posY={cardPos.y}
          isPinned={pinnedRegion?.id === displayedCard.id}
          onClose={() => {
            setPinnedRegion(null);
            setHoveredRegion(null);
            setCardPos(null);
          }}
          mapSize={map.getSize()}
        />
      )}
    </>
  );
}
