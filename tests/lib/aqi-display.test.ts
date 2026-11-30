import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  formatNumberId,
  readableTextColor,
  shortCategoryLabel,
  visibleOnDark,
} from '../../src/lib/aqi-display';

describe('helper tampilan AQI', () => {
  it('rasio kontras hitam-putih = 21', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });

  it('memilih warna teks dengan kontras terbaik di atas warna kategori', () => {
    expect(readableTextColor('#7F1D1D')).toBe('#FFFFFF');
    for (const hex of ['#10B981', '#F59E0B', '#F97316', '#EF4444']) {
      expect(readableTextColor(hex)).toBe('#111111');
    }
  });

  it('visibleOnDark mengganti warna yang terlalu gelap dengan putih, sisanya tetap', () => {
    expect(visibleOnDark('#7F1D1D')).toBe('#FFFFFF');
    expect(visibleOnDark('#F59E0B')).toBe('#F59E0B');
    expect(visibleOnDark('#EF4444')).toBe('#EF4444');
  });

  it('memberi label kategori singkat', () => {
    expect(shortCategoryLabel('Baik')).toBe('Baik');
    expect(shortCategoryLabel('Sedang')).toBe('Sedang');
    expect(shortCategoryLabel('Tidak Sehat bagi Kelompok Sensitif')).toBe('Sensitif');
    expect(shortCategoryLabel('Tidak Sehat')).toBe('Tidak Sehat');
    expect(shortCategoryLabel('Sangat Tidak Sehat')).toBe('Sangat Tidak Sehat');
    expect(shortCategoryLabel('Berbahaya')).toBe('Berbahaya');
    expect(shortCategoryLabel('Kategori Lain')).toBe('Kategori Lain');
  });

  it('memformat angka dengan koma desimal dan titik ribuan', () => {
    expect(formatNumberId(17.8, 1)).toBe('17,8');
    expect(formatNumberId(1234.5, 1)).toBe('1.234,5');
    expect(formatNumberId(252, 0)).toBe('252');
  });
});
