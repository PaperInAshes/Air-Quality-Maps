'use client';

import React, { forwardRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { readableTextColor, shortCategoryLabel, visibleOnDark } from '@/lib/aqi-display';

export interface AqiCalloutProps {
  usAqi: number | null;
  category: string | null;
  colorHex: string | null;
  isLoading?: boolean;
  onClick: () => void;
}

const AqiCallout = forwardRef<HTMLButtonElement, AqiCalloutProps>(function AqiCallout(
  { usAqi, category, colorHex, isLoading = false, onClick },
  ref
) {
  const hasData = !isLoading && usAqi !== null && colorHex !== null && category !== null;
  const bgStyle = hasData ? colorHex! : undefined;
  const textColor = hasData ? readableTextColor(colorHex!) : undefined;
  const needsWhiteBorder = hasData ? visibleOnDark(colorHex!) !== colorHex! : false;

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label="Buka detail kualitas udara"
      style={{
        backgroundColor: bgStyle,
        color: textColor,
      }}
      className={`pointer-events-auto relative rounded-full flex flex-col items-center justify-center text-center select-none transition-colors
        w-[112px] h-[112px] md:w-[clamp(120px,15vw,208px)] md:h-[clamp(120px,15vw,208px)]
        ${
          !hasData
            ? 'bg-[var(--panel)] border border-[var(--line)] text-[var(--text)]'
            : needsWhiteBorder
            ? 'border-2 border-white'
            : 'border-0'
        }`}
    >
      <span className="text-[10px] md:text-[11px] font-semibold uppercase tracking-[0.08em] opacity-85">
        US AQI
      </span>

      <span className="font-bold leading-none tabular-nums text-[40px] md:text-[clamp(43px,5.4vw,75px)] my-0.5">
        {hasData ? usAqi : '–'}
      </span>

      <span className="text-[11px] md:text-xs font-semibold uppercase tracking-[0.06em] max-w-[80%] truncate">
        {hasData ? shortCategoryLabel(category!) : 'Memuat'}
      </span>

      <ChevronRight
        className="w-5 h-5 absolute right-2 md:right-3 top-1/2 -translate-y-1/2 opacity-80"
        aria-hidden="true"
      />
    </button>
  );
});

export default AqiCallout;
