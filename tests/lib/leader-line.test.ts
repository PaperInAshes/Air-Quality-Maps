import { describe, expect, it } from 'vitest';
import { computeLeaderLine } from '../../src/lib/leader-line';

const circle = { cx: 150, cy: 150, r: 100 };

describe('garis penghubung callout -> penanda', () => {
  it('mulai dari tepi lingkaran menuju target (horizontal)', () => {
    const line = computeLeaderLine(circle, { x: 450, y: 150 });
    expect(line).not.toBeNull();
    expect(line!.start.x).toBeCloseTo(250);
    expect(line!.start.y).toBeCloseTo(150);
    expect(line!.end).toEqual({ x: 450, y: 150 });
  });

  it('menghitung titik awal untuk arah diagonal (segitiga 3-4-5)', () => {
    const line = computeLeaderLine(circle, { x: 450, y: 550 });
    expect(line!.start.x).toBeCloseTo(210);
    expect(line!.start.y).toBeCloseTo(230);
  });

  it('mengembalikan null bila target di dalam atau tepat di tepi lingkaran', () => {
    expect(computeLeaderLine(circle, { x: 200, y: 150 })).toBeNull();
    expect(computeLeaderLine(circle, { x: 250, y: 150 })).toBeNull();
  });

  it('mengembalikan null bila target bukan angka hingga', () => {
    expect(computeLeaderLine(circle, { x: Number.NaN, y: 10 })).toBeNull();
    expect(computeLeaderLine(circle, { x: Infinity, y: 10 })).toBeNull();
  });
});
