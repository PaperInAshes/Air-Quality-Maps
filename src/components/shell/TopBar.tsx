'use client';

import React from 'react';
import { Menu, Pencil, X } from 'lucide-react';

export interface TopBarProps {
  title: string;
  statusLine: string;
  isDrawerOpen: boolean;
  onToggleDrawer: () => void;
  onOpenLocationDialog: () => void;
  menuButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

export default function TopBar({
  title,
  statusLine,
  isDrawerOpen,
  onToggleDrawer,
  onOpenLocationDialog,
  menuButtonRef,
}: TopBarProps) {
  return (
    <header className="fixed top-0 left-0 right-0 h-16 px-4 flex items-center justify-between pointer-events-none z-20">
      <button
        ref={menuButtonRef}
        type="button"
        onClick={onToggleDrawer}
        aria-label={isDrawerOpen ? 'Tutup panel detail' : 'Buka panel detail'}
        aria-expanded={isDrawerOpen}
        className="pointer-events-auto w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center bg-[var(--panel)] border border-[var(--line)] rounded text-[var(--text)] hover:bg-white/10 transition-colors"
      >
        {isDrawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      <div className="pointer-events-none flex flex-col items-center text-center px-3 max-w-[calc(100%-120px)]">
        <h1 className="text-base font-semibold text-[var(--text)] truncate max-w-full">
          {title}
        </h1>
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)] truncate max-w-full">
          {statusLine}
        </span>
      </div>

      <button
        type="button"
        onClick={onOpenLocationDialog}
        aria-label="Atur lokasi"
        className="pointer-events-auto w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center bg-[var(--panel)] border border-[var(--line)] rounded text-[var(--text)] hover:bg-white/10 transition-colors"
      >
        <Pencil className="w-5 h-5" />
      </button>
    </header>
  );
}
