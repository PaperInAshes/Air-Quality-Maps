'use client';

import React from 'react';
import { Menu, Pencil, X } from 'lucide-react';
import RegionSearchBar from './RegionSearchBar';

export interface TopBarProps {
  title: string;
  statusLine: string;
  isDrawerOpen: boolean;
  onToggleDrawer: () => void;
  onOpenLocationDialog: () => void;
  onSelectSearchLocation: (selection: {
    latitude: number;
    longitude: number;
    label: string;
  }) => void;
  menuButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

export default function TopBar({
  title,
  statusLine,
  isDrawerOpen,
  onToggleDrawer,
  onOpenLocationDialog,
  onSelectSearchLocation,
  menuButtonRef,
}: TopBarProps) {
  return (
    <header className="fixed top-3 left-4 right-4 flex items-start justify-between gap-2 pointer-events-none z-20">
      <button
        ref={menuButtonRef}
        type="button"
        onClick={onToggleDrawer}
        aria-label={isDrawerOpen ? 'Tutup panel detail' : 'Buka panel detail'}
        aria-expanded={isDrawerOpen}
        className="pointer-events-auto liquid-glass-btn w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text)] transition-colors shrink-0"
      >
        {isDrawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      <div className="flex-1 max-w-md mx-auto flex flex-col items-center gap-2 min-w-0">
        <div className="pointer-events-auto liquid-glass px-4 py-1.5 flex flex-col items-center text-center max-w-full">
          <h1 className="text-sm md:text-base font-semibold text-[var(--text)] truncate max-w-full">
            {title}
          </h1>
          <span className="text-[10px] md:text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] truncate max-w-full">
            {statusLine}
          </span>
        </div>

        <RegionSearchBar onSelectLocation={onSelectSearchLocation} />
      </div>

      <button
        type="button"
        onClick={onOpenLocationDialog}
        aria-label="Atur lokasi"
        className="pointer-events-auto liquid-glass-btn w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--text)] transition-colors shrink-0"
      >
        <Pencil className="w-5 h-5" />
      </button>
    </header>
  );
}
