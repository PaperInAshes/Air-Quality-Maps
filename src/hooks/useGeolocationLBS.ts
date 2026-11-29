'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coordinates,
  NormalizedGpsDiagnostics,
  RawGpsTelemetry,
} from '@/types/geospatial';
import {
  normalizeGpsTelemetry,
  shouldAcceptGpsUpdate,
  smoothCoordinate,
} from '@/lib/gps-filter';

export interface LocationPreset {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
}

export const LOCATION_PRESETS: LocationPreset[] = [
  {
    id: 'monas',
    name: 'Jakarta (Monas)',
    latitude: -6.175392,
    longitude: 106.827153,
  },
  {
    id: 'gedung-sate',
    name: 'Bandung (Gedung Sate)',
    latitude: -6.902476,
    longitude: 107.61878,
  },
  {
    id: 'tugu-jogja',
    name: 'Yogyakarta (Tugu)',
    latitude: -7.782889,
    longitude: 110.367069,
  },
  {
    id: 'kampus-itb',
    name: 'Kampus (ITB Ganesha)',
    latitude: -6.89148,
    longitude: 107.610659,
  },
];

const SESSION_STORAGE_KEY = 'air_quality_lbs_session_id';

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') {
    return 'server-session';
  }
  try {
    const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (existing) {
      return existing;
    }
    const newId = crypto.randomUUID();
    window.localStorage.setItem(SESSION_STORAGE_KEY, newId);
    return newId;
  } catch {
    return crypto.randomUUID();
  }
}

export function useGeolocationLBS() {
  const [sessionId, setSessionId] = useState<string>('init-session');
  const [diagnostics, setDiagnostics] = useState<NormalizedGpsDiagnostics | null>(null);
  const [isLiveTracking, setIsLiveTracking] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastDisplacementMeters, setLastDisplacementMeters] = useState<number>(0);
  const [scanCenter, setScanCenter] = useState<Coordinates | null>(null);

  const prevRawRef = useRef<RawGpsTelemetry | null>(null);
  const currentCoordsRef = useRef<Coordinates | null>(null);
  const scanCenterRef = useRef<Coordinates | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Initialize Session ID
  useEffect(() => {
    setSessionId(getOrCreateSessionId());
  }, []);

  const handlePositionSuccess = useCallback(
    (position: GeolocationPosition, isManual: boolean = false) => {
      const raw: RawGpsTelemetry = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        altitude: position.coords.altitude,
        altitudeAccuracy: position.coords.altitudeAccuracy,
        heading: position.coords.heading,
        speed: position.coords.speed,
        timestamp: position.timestamp,
        isManualOverride: isManual,
      };

      const prevRaw = prevRawRef.current;
      const decision = shouldAcceptGpsUpdate(prevRaw, raw);

      if (!decision.acceptPosition && prevRaw) {
        // Stationary noise suppressed
        setLastDisplacementMeters(decision.displacementMeters);
        return;
      }

      setLastDisplacementMeters(decision.displacementMeters);

      let finalCoords: Coordinates = {
        latitude: raw.latitude,
        longitude: raw.longitude,
      };

      if (currentCoordsRef.current && !isManual) {
        finalCoords = smoothCoordinate(
          currentCoordsRef.current,
          finalCoords,
          raw.accuracy
        );
      }

      currentCoordsRef.current = finalCoords;
      prevRawRef.current = raw;

      const norm = normalizeGpsTelemetry(
        {
          ...raw,
          latitude: finalCoords.latitude,
          longitude: finalCoords.longitude,
        },
        prevRaw
      );

      setDiagnostics(norm);
      setIsLoading(false);
      setError(null);

      // Check if grid rescan center should update (initial or >= 250m)
      if (!scanCenterRef.current || decision.triggerGridRescan) {
        scanCenterRef.current = finalCoords;
        setScanCenter(finalCoords);
      }
    },
    []
  );

  const handlePositionError = useCallback((err: GeolocationPositionError) => {
    setIsLoading(false);
    let msg = 'Gagal mengakses sensor GPS';
    if (err.code === err.PERMISSION_DENIED) {
      msg = 'Izin akses lokasi ditolak oleh pengguna';
    } else if (err.code === err.TIMEOUT) {
      msg = 'Waktu permintaan lokasi GPS habis (timeout)';
    } else if (err.code === err.POSITION_UNAVAILABLE) {
      msg = 'Informasi lokasi tidak tersedia pada perangkat';
    }
    setError(msg);

    // Apply default fallback location if diagnostics not set
    if (!currentCoordsRef.current) {
      const defaultPreset = LOCATION_PRESETS[0];
      const fallbackDiag = normalizeGpsTelemetry({
        latitude: defaultPreset.latitude,
        longitude: defaultPreset.longitude,
        accuracy: 10,
        isManualOverride: true,
      });
      setDiagnostics(fallbackDiag);
      currentCoordsRef.current = defaultPreset;
      scanCenterRef.current = defaultPreset;
      setScanCenter(defaultPreset);
    }
  }, []);

  // One-time initial GPS acquisition
  const refreshPosition = useCallback(() => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setError('Geolocation API tidak didukung browser ini');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => handlePositionSuccess(pos, false),
      (err) => handlePositionError(err),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, [handlePositionSuccess, handlePositionError]);

  useEffect(() => {
    refreshPosition();
  }, [refreshPosition]);

  // Manage watchPosition lifecycle (Live Tracking)
  useEffect(() => {
    if (isLiveTracking) {
      if (typeof window !== 'undefined' && navigator.geolocation) {
        watchIdRef.current = navigator.geolocation.watchPosition(
          (pos) => handlePositionSuccess(pos, false),
          (err) => handlePositionError(err),
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
        );
      }
    } else {
      if (watchIdRef.current !== null && typeof window !== 'undefined') {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    }

    return () => {
      if (watchIdRef.current !== null && typeof window !== 'undefined') {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isLiveTracking, handlePositionSuccess, handlePositionError]);

  const toggleLiveTracking = useCallback(() => {
    setIsLiveTracking((prev) => !prev);
  }, []);

  // Manual location override (map click or coordinate input)
  const setManualLocation = useCallback((latitude: number, longitude: number) => {
    const raw: RawGpsTelemetry = {
      latitude,
      longitude,
      accuracy: 5,
      altitude: null,
      heading: null,
      speed: null,
      timestamp: Date.now(),
      isManualOverride: true,
    };

    prevRawRef.current = raw;
    const coords = { latitude, longitude };
    currentCoordsRef.current = coords;
    scanCenterRef.current = coords;

    const norm = normalizeGpsTelemetry(raw);
    setDiagnostics(norm);
    setScanCenter(coords);
    setIsLoading(false);
    setError(null);
  }, []);

  // Apply location preset
  const applyPresetLocation = useCallback(
    (presetId: string) => {
      const found = LOCATION_PRESETS.find((p) => p.id === presetId);
      if (found) {
        setManualLocation(found.latitude, found.longitude);
      }
    },
    [setManualLocation]
  );

  return {
    sessionId,
    diagnostics,
    isLiveTracking,
    isLoading,
    error,
    lastDisplacementMeters,
    scanCenter,
    toggleLiveTracking,
    refreshPosition,
    setManualLocation,
    applyPresetLocation,
    presets: LOCATION_PRESETS,
  };
}
