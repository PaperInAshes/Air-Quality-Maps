'use client';

import React, { useEffect, useRef, useState } from 'react';
import { LoadingPhase, LoadingState } from '@/lib/loading-state';

export interface LoadingOverlayProps {
  state: LoadingState;
  onCancel?: () => void;
  onRetry?: () => void;
  onSlow?: (requestId: number) => void;
}

const PHASE_MESSAGES: Record<LoadingPhase, string> = {
  idle: '',
  locating: 'Mencari lokasi perangkat...',
  'fetching-air': 'Mengambil data kualitas udara...',
  'scanning-region': 'Memindai seluruh area...',
  error: 'Terjadi kesalahan.',
};

export default function LoadingOverlay({
  state,
  onCancel,
  onRetry,
  onSlow,
}: LoadingOverlayProps) {
  const [visible, setVisible] = useState<boolean>(false);
  const visibleRef = useRef<boolean>(false);
  const shownAtRef = useRef<number | null>(null);
  const showTimerRef = useRef<NodeJS.Timeout | null>(null);
  const hideTimerRef = useRef<NodeJS.Timeout | null>(null);
  const slowTimerRef = useRef<NodeJS.Timeout | null>(null);
  const onSlowRef = useRef(onSlow);
  onSlowRef.current = onSlow;

  useEffect(() => {
    // If state is error, display immediately
    if (state.phase === 'error') {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
      visibleRef.current = true;
      setVisible(true);
      return;
    }

    if (state.isBusy) {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }

      // Delay show by 150ms
      showTimerRef.current = setTimeout(() => {
        visibleRef.current = true;
        setVisible(true);
        shownAtRef.current = Date.now();
      }, 150);

      // Trigger SLOW after 8000ms
      slowTimerRef.current = setTimeout(() => {
        onSlowRef.current?.(state.requestId);
      }, 8000);
    } else {
      // isBusy became false
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
      if (slowTimerRef.current) {
        clearTimeout(slowTimerRef.current);
        slowTimerRef.current = null;
      }

      if (visibleRef.current && shownAtRef.current) {
        const elapsed = Date.now() - shownAtRef.current;
        const remaining = Math.max(0, 400 - elapsed);
        hideTimerRef.current = setTimeout(() => {
          visibleRef.current = false;
          setVisible(false);
          shownAtRef.current = null;
        }, remaining);
      } else {
        visibleRef.current = false;
        setVisible(false);
        shownAtRef.current = null;
      }
    }

    return () => {
      if (showTimerRef.current) clearTimeout(showTimerRef.current);
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (slowTimerRef.current) clearTimeout(slowTimerRef.current);
    };
  }, [state.isBusy, state.phase, state.requestId]);

  if (!visible && state.phase !== 'error') {
    return null;
  }

  const message =
    state.phase === 'error'
      ? state.errorMessage || 'Terjadi kesalahan saat memuat data.'
      : PHASE_MESSAGES[state.phase] || 'Memuat...';

  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-[1100] bg-white/60 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#D4D4D0] rounded p-4 text-center max-w-sm w-full space-y-3">
        {state.phase === 'error' ? (
          <>
            <div className="text-[#EF4444] font-semibold text-sm">Gagal Memuat</div>
            <p className="text-xs text-[#5C5C58] leading-relaxed">{message}</p>
            {onRetry && (
              <div className="pt-1">
                <button
                  onClick={onRetry}
                  className="px-3 py-1.5 rounded bg-[#1F4E79] text-white text-xs font-semibold hover:bg-[#183D5E] transition"
                >
                  Coba lagi
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="w-5 h-5 border-2 border-[#1F4E79] border-t-transparent rounded-full animate-spin mx-auto"></div>
            <div className="text-xs font-semibold text-[#1C1C1A]">{message}</div>
            {state.isSlow && (
              <div className="space-y-2 pt-1 border-t border-[#F4F4F2]">
                <p className="text-[11px] text-[#5C5C58]">Lebih lama dari biasanya</p>
                {onCancel && (
                  <button
                    onClick={onCancel}
                    className="px-3 py-1 rounded border border-[#D4D4D0] bg-[#F4F4F2] hover:bg-[#EAEAE6] text-xs font-medium text-[#1C1C1A] transition"
                  >
                    Batalkan
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
