'use client';

import { useCallback, useRef, useState } from 'react';
import { LoadingState, initialLoadingState, loadingReducer } from '@/lib/loading-state';
import { normalizeBounds, boundsCacheKey } from '@/lib/region-scan';

export interface RegionScanBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export interface RegionPollutantData {
  value: number;
  unit: string;
  subIndex: number;
  whoRatio: number;
}

export interface RegionResult {
  id: string;
  name: string;
  province: string;
  type: 'provinsi' | 'kota';
  latitude: number;
  longitude: number;
  status: 'ok' | 'stale' | 'unavailable';
  usAqi: number | null;
  category: string | null;
  colorHex: string | null;
  dominantPollutant: string | null;
  pollutants: {
    pm25: RegionPollutantData | null;
    pm10: RegionPollutantData | null;
    co: RegionPollutantData | null;
    no2: RegionPollutantData | null;
    o3: RegionPollutantData | null;
  };
  weather: {
    windSpeedMs: number;
    windDirectionDeg: number;
    windCompass: string;
    precipitationMm: number;
    humidityPct: number;
  } | null;
  insight: {
    dominantLabel: string;
    exceedsWho: boolean;
    typicalSources: string[];
    sourcesDisclaimer: string;
    contextNotes: string[];
  } | null;
  fetchedAt: number | null;
  cacheStatus: 'HIT' | 'MISS' | 'STALE' | 'NONE';
}

export interface RegionScanData {
  status: string;
  timestamp: number;
  bounds: RegionScanBounds;
  regionCount: number;
  cacheHitCount: number;
  cacheMissCount: number;
  unavailableCount: number;
  regions: RegionResult[];
}

export type RegionScanStatus = 'idle' | 'loading' | 'success' | 'error';

const CLIENT_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

interface CacheEntry {
  data: RegionScanData;
  expiresAt: number;
}

// Module-level cache shared across renders
const scanCache = new Map<string, CacheEntry>();

export function useRegionScan() {
  const [status, setStatus] = useState<RegionScanStatus>('idle');
  const [data, setData] = useState<RegionScanData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingState, setLoadingState] = useState<LoadingState>(initialLoadingState);

  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef<number>(0);

  const scan = useCallback(async (rawBounds: RegionScanBounds, currentZoom?: number) => {
    // Normalize + cache key
    const normalized = normalizeBounds(rawBounds);
    const cacheKey = boundsCacheKey(normalized);

    // Check client-side cache
    const cached = scanCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      requestIdRef.current += 1;
      setData(cached.data);
      setStatus('success');
      setError(null);
      setLoadingState({
        phase: 'idle',
        isBusy: false,
        isSlow: false,
        errorMessage: null,
        requestId: requestIdRef.current,
      });
      return;
    }

    // Abort prior request
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    requestIdRef.current += 1;
    const reqId = requestIdRef.current;

    // Dispatch START via local state update (we maintain our own mini state)
    const startState = loadingReducer(initialLoadingState, { type: 'START', phase: 'scanning-region' });
    setLoadingState({ ...startState, requestId: reqId });
    setStatus('loading');
    setError(null);

    // 8s slow warning timer
    const slowTimer = setTimeout(() => {
      if (requestIdRef.current === reqId) {
        setLoadingState((prev) =>
          prev.requestId === reqId ? { ...prev, isSlow: true } : prev
        );
      }
    }, 8000);

    try {
      const res = await fetch('/api/air-quality/region-scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ bounds: normalized, zoom: currentZoom }),
      });

      clearTimeout(slowTimer);

      if (requestIdRef.current !== reqId) return; // stale

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || `HTTP ${res.status}`);
      }

      const result: RegionScanData = await res.json();

      // Store in client cache
      scanCache.set(cacheKey, { data: result, expiresAt: Date.now() + CLIENT_CACHE_TTL_MS });

      setData(result);
      setStatus('success');
      setLoadingState((prev) =>
        prev.requestId === reqId
          ? { phase: 'idle', isBusy: false, isSlow: false, errorMessage: null, requestId: reqId }
          : prev
      );
    } catch (err: unknown) {
      clearTimeout(slowTimer);
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (requestIdRef.current !== reqId) return;

      const msg = err instanceof Error ? err.message : 'Gagal memindai area';
      setError(msg);
      setStatus('error');
      setLoadingState((prev) =>
        prev.requestId === reqId
          ? { phase: 'error', isBusy: false, isSlow: false, errorMessage: msg, requestId: reqId }
          : prev
      );
    }
  }, []);

  const cancel = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setStatus('idle');
    setLoadingState(initialLoadingState);
  }, []);

  const reset = useCallback(() => {
    cancel();
    setData(null);
    setError(null);
  }, [cancel]);

  return { status, data, error, loadingState, scan, cancel, reset };
}
