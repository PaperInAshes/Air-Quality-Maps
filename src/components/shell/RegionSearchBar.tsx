'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { INDONESIA_REGIONS } from '@/data/indonesia-regions';
import {
  RegionSearchItem,
  searchNominatim,
  searchRegionsLocal,
} from '@/lib/region-search';

export interface RegionSearchBarProps {
  onSelectLocation: (selection: {
    latitude: number;
    longitude: number;
    label: string;
  }) => void;
}

export default function RegionSearchBar({ onSelectLocation }: RegionSearchBarProps) {
  const [query, setQuery] = useState<string>('');
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [remoteResults, setRemoteResults] = useState<RegionSearchItem[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const localResults = useMemo(
    () => searchRegionsLocal(query, INDONESIA_REGIONS, 8),
    [query]
  );

  // Debounced Nominatim fallback when query >= 3 chars and local results < 3
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || trimmed.length < 3 || localResults.length >= 3) {
      setRemoteResults([]);
      setIsSearchingRemote(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingRemote(true);
      const fetched = await searchNominatim(trimmed, controller.signal);
      if (!controller.signal.aborted) {
        setRemoteResults(fetched);
        setIsSearchingRemote(false);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen, localResults.length]);

  const combinedResults = useMemo(() => {
    if (remoteResults.length === 0) return localResults;
    const seen = new Set(localResults.map((r) => r.label.toLowerCase()));
    const extra = remoteResults.filter((r) => !seen.has(r.label.toLowerCase()));
    return [...localResults, ...extra].slice(0, 10);
  }, [localResults, remoteResults]);

  // Close on outside click
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  const handleSelect = (item: RegionSearchItem) => {
    setQuery(item.label);
    setIsOpen(false);
    setActiveIndex(-1);
    onSelectLocation({
      latitude: item.latitude,
      longitude: item.longitude,
      label: item.label,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setIsOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        combinedResults.length === 0 ? -1 : (prev + 1) % combinedResults.length
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        combinedResults.length === 0
          ? -1
          : prev <= 0
          ? combinedResults.length - 1
          : prev - 1
      );
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0 && combinedResults[activeIndex]) {
        e.preventDefault();
        handleSelect(combinedResults[activeIndex]);
      } else if (combinedResults.length > 0) {
        e.preventDefault();
        handleSelect(combinedResults[0]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full pointer-events-auto">
      <div className="liquid-glass flex items-center h-11 min-h-[44px] px-3 gap-2">
        <Search className="w-4 h-4 text-[var(--muted)] shrink-0" aria-hidden="true" />
        <input
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Cari provinsi atau kota..."
          aria-label="Cari provinsi atau kota"
          aria-expanded={isOpen}
          aria-autocomplete="list"
          role="combobox"
          aria-controls="region-search-listbox"
          className="flex-1 bg-transparent text-xs md:text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none min-w-0"
        />
        {query.length > 0 && (
          <button
            type="button"
            aria-label="Hapus pencarian"
            onClick={() => {
              setQuery('');
              setRemoteResults([]);
              setActiveIndex(-1);
              setIsOpen(true);
            }}
            className="w-8 h-8 flex items-center justify-center rounded-xl text-[var(--muted)] hover:text-[var(--text)] hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {isOpen && (
        <div
          id="region-search-listbox"
          role="listbox"
          className="liquid-glass absolute left-0 right-0 mt-1.5 max-h-72 overflow-y-auto z-40 py-1"
        >
          {combinedResults.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[var(--muted)]">
              {isSearchingRemote ? 'Mencari wilayah...' : 'Wilayah tidak ditemukan.'}
            </div>
          ) : (
            combinedResults.map((item, idx) => {
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isHighlighted}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(item)}
                  className={`w-full min-h-[44px] px-3 py-2 text-left flex items-center gap-2.5 transition-colors ${
                    isHighlighted ? 'bg-white/15' : 'hover:bg-white/10'
                  }`}
                >
                  <MapPin className="w-4 h-4 text-[var(--muted)] shrink-0" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--text)] truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[var(--muted)] truncate">
                      {item.sublabel}
                    </div>
                  </div>
                </button>
              );
            })
          )}
          {isSearchingRemote && combinedResults.length > 0 && (
            <div className="px-3 py-1.5 text-[11px] text-[var(--muted)] border-t border-white/10">
              Mencari lokasi tambahan...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
