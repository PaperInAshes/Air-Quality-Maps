function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Computes WCAG 2.x contrast ratio between two hex colors.
 */
export function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Selects the highest-contrast text color ('#FFFFFF' or '#111111') for a background hex color.
 */
export function readableTextColor(bgHex: string): '#FFFFFF' | '#111111' {
  const whiteContrast = contrastRatio(bgHex, '#FFFFFF');
  const darkContrast = contrastRatio(bgHex, '#111111');
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#111111';
}

/**
 * Returns '#FFFFFF' if the color has insufficient contrast against dark background (default '#1C1C1C'),
 * otherwise returns the original hex color.
 */
export function visibleOnDark(
  hex: string,
  bgHex: string = '#1C1C1C',
  minRatio: number = 3
): string {
  return contrastRatio(hex, bgHex) < minRatio ? '#FFFFFF' : hex;
}

/**
 * Shortens long AQI category labels for compact callout display.
 */
export function shortCategoryLabel(category: string): string {
  if (category === 'Tidak Sehat bagi Kelompok Sensitif') {
    return 'Sensitif';
  }
  return category;
}

/**
 * Formats numbers using Indonesian locale (comma decimal, dot thousands separator).
 */
export function formatNumberId(value: number, fractionDigits: number): string {
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value);
}
