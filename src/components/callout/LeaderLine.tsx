'use client';

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { Coordinates } from '@/types/geospatial';
import { computeLeaderLine, LeaderSegment } from '@/lib/leader-line';
import { visibleOnDark } from '@/lib/aqi-display';

export interface LeaderLineProps {
  map: L.Map | null;
  calloutRef: React.RefObject<HTMLButtonElement | null>;
  targetCoords: Coordinates | null;
  colorHex: string;
  visible: boolean;
}

export default function LeaderLine({
  map,
  calloutRef,
  targetCoords,
  colorHex,
  visible,
}: LeaderLineProps) {
  const [segment, setSegment] = useState<LeaderSegment | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!visible || !map || !targetCoords) {
      setSegment(null);
      return;
    }

    const update = () => {
      const el = calloutRef.current;
      if (!el) {
        setSegment(null);
        return;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        setSegment(null);
        return;
      }

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const r = rect.width / 2;

      const containerRect = map.getContainer().getBoundingClientRect();
      const pt = map.latLngToContainerPoint([targetCoords.latitude, targetCoords.longitude]);
      const screenX = containerRect.left + pt.x;
      const screenY = containerRect.top + pt.y;

      const isOffscreen =
        screenX < 0 ||
        screenY < 0 ||
        screenX > window.innerWidth ||
        screenY > window.innerHeight;

      if (isOffscreen) {
        setSegment(null);
        return;
      }

      setSegment(computeLeaderLine({ cx, cy, r }, { x: screenX, y: screenY }));
    };

    const scheduleUpdate = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        update();
      });
    };

    scheduleUpdate();

    map.on('move', scheduleUpdate);
    map.on('zoom', scheduleUpdate);
    window.addEventListener('resize', scheduleUpdate);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      map.off('move', scheduleUpdate);
      map.off('zoom', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [map, calloutRef, targetCoords, visible]);

  if (!visible || !segment) {
    return null;
  }

  const strokeColor = visibleOnDark(colorHex);

  return (
    <svg
      className="fixed inset-0 w-full h-full pointer-events-none z-10"
      aria-hidden="true"
    >
      <line
        x1={segment.start.x}
        y1={segment.start.y}
        x2={segment.end.x}
        y2={segment.end.y}
        stroke={strokeColor}
        strokeWidth={1}
      />
    </svg>
  );
}
