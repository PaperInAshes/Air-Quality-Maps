import { describe, expect, it } from 'vitest';
import { isClickGesture, resolveMapAction } from '../../src/lib/map-input';

const mouse = { pointerType: 'mouse' as const, routeMode: false, scanMode: 'local' as const };

describe('pemetaan input peta', () => {
  it('gerak di bawah 5 px dianggap klik', () => {
    expect(isClickGesture({ x: 10, y: 10 }, { x: 12, y: 13 })).toBe(true);
    expect(isClickGesture({ x: 10, y: 10 }, { x: 20, y: 10 })).toBe(false);
  });

  it('klik kanan + seret menggeser peta', () => {
    expect(resolveMapAction({ ...mouse, button: 2, gesture: 'drag' })).toBe('PAN');
  });

  it('klik kiri + seret tidak melakukan apa pun', () => {
    expect(resolveMapAction({ ...mouse, button: 0, gesture: 'drag' })).toBe('NONE');
  });

  it('klik kiri memindahkan titik pindaian', () => {
    expect(resolveMapAction({ ...mouse, button: 0, gesture: 'click' })).toBe('SET_SCAN_POINT');
  });

  it('klik kiri saat mode rute memilih tujuan', () => {
    expect(resolveMapAction({ ...mouse, routeMode: true, button: 0, gesture: 'click' })).toBe('SET_DESTINATION');
  });

  it('klik kiri saat mode pindai seluruh area tidak melakukan apa pun', () => {
    expect(resolveMapAction({ ...mouse, scanMode: 'region', button: 0, gesture: 'click' })).toBe('NONE');
  });

  it('klik kanan tanpa seret dan klik tengah diabaikan', () => {
    expect(resolveMapAction({ ...mouse, button: 2, gesture: 'click' })).toBe('NONE');
    expect(resolveMapAction({ ...mouse, button: 1, gesture: 'click' })).toBe('NONE');
  });

  it('sentuh: seret menggeser, ketuk memindahkan titik', () => {
    const touch = { ...mouse, pointerType: 'touch' as const, button: 0 };
    expect(resolveMapAction({ ...touch, gesture: 'drag' })).toBe('PAN');
    expect(resolveMapAction({ ...touch, gesture: 'click' })).toBe('SET_SCAN_POINT');
  });
});
