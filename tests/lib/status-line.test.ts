import { describe, expect, it } from 'vitest';
import { formatStatusLine } from '../../src/lib/status-line';

describe('baris status tanggal dan jam', () => {
  it('memformat tanggal huruf kapital dan jam WIB', () => {
    expect(formatStatusLine(new Date('2026-11-30T04:28:00Z'))).toMatch(/^30 NOV 2026 · 11[.:]28 WIB$/);
  });

  it('mendukung zona waktu lain dengan label sendiri', () => {
    expect(formatStatusLine(new Date('2026-11-30T04:28:00Z'), 'Asia/Makassar', 'WITA')).toMatch(
      /^30 NOV 2026 · 12[.:]28 WITA$/
    );
  });
});
