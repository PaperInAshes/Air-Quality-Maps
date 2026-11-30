'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { NormalizedGpsDiagnostics } from '@/types/geospatial';
import { validateCoordinates } from '@/lib/gps-filter';

export interface LocationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  diagnostics: NormalizedGpsDiagnostics | null;
  presets: Array<{ id: string; name: string; latitude: number; longitude: number }>;
  selectedPresetId: string;
  onSelectPreset: (presetId: string) => void;
  onManualLocation: (lat: number, lon: number) => void;
  isLiveTracking: boolean;
  onToggleLiveTracking: () => void;
  onRefreshGps: () => void;
  gpsError: string | null;
}

function getSignalLabel(sigClass?: string): string {
  switch (sigClass) {
    case 'GNSS_HIGH':
      return 'Tinggi (GNSS Satelit)';
    case 'NETWORK_MEDIUM':
      return 'Sedang (Jaringan)';
    case 'IP_COARSE':
      return 'Rendah (Estimasi IP)';
    case 'MANUAL_OVERRIDE':
      return 'Koreksi Manual';
    default:
      return 'Tidak Diketahui';
  }
}

export default function LocationDialog({
  isOpen,
  onClose,
  diagnostics,
  presets,
  selectedPresetId,
  onSelectPreset,
  onManualLocation,
  isLiveTracking,
  onToggleLiveTracking,
  onRefreshGps,
  gpsError,
}: LocationDialogProps) {
  const [coordInput, setCoordInput] = useState<string>('');
  const [coordError, setCoordError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && diagnostics) {
      setCoordInput(`${diagnostics.latitude.toFixed(6)}, ${diagnostics.longitude.toFixed(6)}`);
      setCoordError(null);
    }
  }, [isOpen, diagnostics]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parts = coordInput.split(',').map((s) => s.trim());
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      setCoordError('Masukkan format lintang, bujur (mis. -7.782889, 110.367069)');
      return;
    }

    const lat = Number(parts[0]);
    const lon = Number(parts[1]);
    const validation = validateCoordinates(lat, lon);
    if (!validation.valid) {
      setCoordError(validation.error || 'Koordinat tidak valid');
      return;
    }

    setCoordError(null);
    onManualLocation(lat, lon);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/50 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Atur lokasi"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[var(--panel)] border border-[var(--line)] rounded w-full max-w-md p-4 space-y-4 text-[var(--text)]">
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] pb-3">
          <h2 className="text-base font-semibold">Atur Lokasi</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog lokasi"
            className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center border border-[var(--line)] rounded text-[var(--text)] hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Signal badge & diagnostics */}
        <div className="flex items-center justify-between text-xs border-b border-[var(--line-soft)] pb-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
            Kelas Sinyal
          </span>
          <span className="px-2 py-0.5 border border-[var(--line)] rounded text-xs font-medium text-[var(--text)]">
            {getSignalLabel(diagnostics?.signalClass)}
          </span>
        </div>

        {gpsError && (
          <div className="text-xs text-[#F59E0B] border border-[var(--line)] rounded px-3 py-2">
            {gpsError}
          </div>
        )}

        {/* Preset select */}
        <div className="space-y-1.5">
          <label
            htmlFor="location-preset-select"
            className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]"
          >
            Preset Lokasi
          </label>
          <select
            id="location-preset-select"
            value={selectedPresetId}
            onChange={(e) => {
              onSelectPreset(e.target.value);
              onClose();
            }}
            className="w-full min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded px-3 py-2 text-xs text-[var(--text)] focus:outline-none focus:border-white"
          >
            <option value="" disabled>
              Pilih lokasi acuan...
            </option>
            {presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Manual lat, lon input */}
        <form onSubmit={handleManualSubmit} className="space-y-1.5">
          <label
            htmlFor="manual-coord-input"
            className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]"
          >
            Koordinat Manual (lat, lon)
          </label>
          <div className="flex gap-2">
            <input
              id="manual-coord-input"
              type="text"
              value={coordInput}
              onChange={(e) => setCoordInput(e.target.value)}
              placeholder="-7.782889, 110.367069"
              className="flex-1 min-h-[44px] bg-[var(--bg)] border border-[var(--line)] rounded px-3 py-2 text-xs font-mono text-[var(--text)] focus:outline-none focus:border-white"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 bg-[var(--bg)] border border-[var(--line)] rounded text-xs font-semibold text-[var(--text)] hover:bg-white/10 transition-colors"
            >
              Terapkan
            </button>
          </div>
          {coordError && <p className="text-xs text-[#EF4444]">{coordError}</p>}
        </form>

        {/* Live Tracking & Refresh GPS */}
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onToggleLiveTracking}
            className={`flex-1 min-h-[44px] px-3 py-2 rounded text-xs font-semibold border transition-colors ${
              isLiveTracking
                ? 'bg-white/15 border-white text-[var(--text)]'
                : 'bg-[var(--bg)] border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            {isLiveTracking ? 'Live Tracking: Aktif' : 'Live Tracking: Nonaktif'}
          </button>
          <button
            type="button"
            onClick={() => {
              onRefreshGps();
              onClose();
            }}
            className="min-h-[44px] px-4 py-2 bg-[var(--bg)] border border-[var(--line)] rounded text-xs font-semibold text-[var(--text)] hover:bg-white/10 transition-colors"
          >
            Refresh GPS
          </button>
        </div>

        {/* Map help block */}
        <div className="border-t border-[var(--line-soft)] pt-3 space-y-1 text-xs text-[var(--muted)]">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text)]">
            Cara memakai peta
          </div>
          <p>Klik kiri: pindahkan titik pindaian (atau pilih tujuan di mode Rute).</p>
          <p>Klik kanan + seret: geser peta (layar sentuh: seret satu jari).</p>
          <p>Scroll: perbesar atau perkecil peta (layar sentuh: cubit).</p>
        </div>
      </div>
    </div>
  );
}
