'use client';

import { useEffect, useRef } from 'react';
import { useMap } from 'react-leaflet';
import { Coordinates } from '@/types/geospatial';
import { isClickGesture, resolveMapAction } from '@/lib/map-input';

export interface MapInteractionsProps {
  routeMode: boolean;
  scanMode?: 'local' | 'region';
  onSetScanPoint: (coords: Coordinates) => void;
  onSetDestination: (coords: Coordinates) => void;
}

function isIgnoredElement(target: EventTarget | null, container: HTMLElement): boolean {
  if (!target || !(target instanceof Element)) return false;
  const overlayMatch = target.closest('[data-overlay-control], .pointer-events-auto');
  const overlayInsideContainer = overlayMatch ? container.contains(overlayMatch) : false;
  return !!(
    target.closest('.leaflet-marker-icon') ||
    target.closest('.leaflet-interactive') ||
    target.closest('.leaflet-control') ||
    target.closest('.leaflet-popup') ||
    overlayInsideContainer
  );
}

export default function MapInteractions({
  routeMode,
  scanMode = 'local',
  onSetScanPoint,
  onSetDestination,
}: MapInteractionsProps) {
  const map = useMap();
  const activePointersRef = useRef<Set<number>>(new Set());
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const pointerTypeRef = useRef<'mouse' | 'touch' | 'pen'>('mouse');
  const buttonRef = useRef<number>(0);
  const isPanningRef = useRef<boolean>(false);

  useEffect(() => {
    // Disable default Leaflet dragging to take full control of pointer gestures
    map.dragging.disable();

    const container = map.getContainer();
    container.style.touchAction = 'none';
    container.style.cursor = 'crosshair';

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (isIgnoredElement(e.target, container)) {
        return;
      }

      activePointersRef.current.add(e.pointerId);

      // If more than 1 pointer (e.g. pinch), stop custom pan
      if (activePointersRef.current.size > 1) {
        isPanningRef.current = false;
        startPosRef.current = null;
        lastPosRef.current = null;
        container.style.cursor = 'crosshair';
        return;
      }

      try {
        container.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors
      }

      startPosRef.current = { x: e.clientX, y: e.clientY };
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      pointerTypeRef.current = (e.pointerType as 'mouse' | 'touch' | 'pen') || 'mouse';
      buttonRef.current = e.button;
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!startPosRef.current || !lastPosRef.current) return;
      if (activePointersRef.current.size > 1) return;

      const currentPos = { x: e.clientX, y: e.clientY };
      const isClick = isClickGesture(startPosRef.current, currentPos);

      const action = resolveMapAction({
        pointerType: pointerTypeRef.current,
        button: buttonRef.current,
        gesture: isClick ? 'click' : 'drag',
        routeMode,
        scanMode,
      });

      if (action === 'PAN') {
        isPanningRef.current = true;
        container.style.cursor = 'grabbing';
        const dx = currentPos.x - lastPosRef.current.x;
        const dy = currentPos.y - lastPosRef.current.y;
        map.panBy([-dx, -dy], { animate: false });
        lastPosRef.current = currentPos;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      activePointersRef.current.delete(e.pointerId);

      try {
        container.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore pointer release errors
      }

      if (!startPosRef.current) {
        container.style.cursor = 'crosshair';
        return;
      }

      const upPos = { x: e.clientX, y: e.clientY };
      const isClick = isClickGesture(startPosRef.current, upPos);
      const action = resolveMapAction({
        pointerType: pointerTypeRef.current,
        button: buttonRef.current,
        gesture: isClick ? 'click' : 'drag',
        routeMode,
        scanMode,
      });

      startPosRef.current = null;
      lastPosRef.current = null;
      isPanningRef.current = false;
      container.style.cursor = 'crosshair';

      if (action === 'SET_SCAN_POINT' || action === 'SET_DESTINATION') {
        const rect = container.getBoundingClientRect();
        const clientX = e.clientX - rect.left;
        const clientY = e.clientY - rect.top;
        const latlng = map.containerPointToLatLng([clientX, clientY]);

        if (action === 'SET_SCAN_POINT') {
          onSetScanPoint({ latitude: latlng.lat, longitude: latlng.lng });
        } else {
          onSetDestination({ latitude: latlng.lat, longitude: latlng.lng });
        }
      }
    };

    const handleCancel = (e: PointerEvent) => {
      activePointersRef.current.delete(e.pointerId);
      try {
        container.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
      startPosRef.current = null;
      lastPosRef.current = null;
      isPanningRef.current = false;
      container.style.cursor = 'crosshair';
    };

    const handleWindowBlur = () => {
      activePointersRef.current.clear();
      startPosRef.current = null;
      lastPosRef.current = null;
      isPanningRef.current = false;
      container.style.cursor = 'crosshair';
    };

    container.addEventListener('contextmenu', handleContextMenu);
    container.addEventListener('pointerdown', handlePointerDown);
    container.addEventListener('pointermove', handlePointerMove);
    container.addEventListener('pointerup', handlePointerUp);
    container.addEventListener('pointercancel', handleCancel);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      container.removeEventListener('contextmenu', handleContextMenu);
      container.removeEventListener('pointerdown', handlePointerDown);
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerup', handlePointerUp);
      container.removeEventListener('pointercancel', handleCancel);
      window.removeEventListener('blur', handleWindowBlur);
      container.style.cursor = '';
      container.style.touchAction = '';
      map.dragging.enable();
    };
  }, [map, routeMode, scanMode, onSetScanPoint, onSetDestination]);

  return null;
}
