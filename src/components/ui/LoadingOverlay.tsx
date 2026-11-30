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

      showTimerRef.current = setTimeout(() => {
        visibleRef.current = true;
        setVisible(true);
        shownAtRef.current = Date.now();
      }, 150);

      slowTimerRef.current = setTimeout(() => {
        onSlowRef.current?.(state.requestId);
      }, 8000);
    } else {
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
      className="fixed inset-0 z-40 bg-black/50 flex items-center justify-center p-4 pointer-events-auto"
    >
      <div className="bg-[var(--panel)] border border-[var(--line)] rounded p-4 text-center max-w-sm w-full space-y-3 text-[var(--text)]">
        {state.phase === 'error' ? (
          <>
            <div className="text-[#EF4444] font-semibold text-sm">Gagal Memuat</div>
            <p className="text-xs text-[var(--muted)] leading-relaxed">{message}</p>
            {onRetry && (
              <div className="pt-1 flex justify-center gap-2">
                <button
                  onClick={onRetry}
                  className="px-3 py-2 min-h-[44px] rounded border border-[var(--line)] bg-[var(--bg)] text-[var(--text)] text-xs font-semibold hover:bg-white/10 transition"
                >
                  Coba lagi
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="w-5 h-5 border-2 border-[var(--text)] border-t-transparent rounded-full animate-spin mx-auto"></div>
            <div className="text-xs font-semibold text-[var(--text)]">{message}</div>
            {state.isSlow && (
              <div className="space-y-2 pt-2 border-t border-[var(--line-soft)]">
                <p className="text-[11px] text-[var(--muted)]">Lebih lama dari biasanya</p>
                {onCancel && (
                  <button
                    onClick={onCancel}
                    className="px-3 py-2 min-h-[44px] rounded border border-[var(--line)] bg-[var(--bg)] hover:bg-white/10 text-xs font-medium text-[var(--text)] transition"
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
