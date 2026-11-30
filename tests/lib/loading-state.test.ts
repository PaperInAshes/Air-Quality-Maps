import { describe, expect, it } from 'vitest';
import { initialLoadingState, loadingReducer } from '../../src/lib/loading-state';

describe('loading state machine', () => {
  it('berpindah idle -> locating -> fetching-air -> idle', () => {
    let s = loadingReducer(initialLoadingState, { type: 'START', phase: 'locating' });
    expect(s).toMatchObject({ phase: 'locating', isBusy: true });
    s = loadingReducer(s, { type: 'START', phase: 'fetching-air' });
    expect(s.phase).toBe('fetching-air');
    s = loadingReducer(s, { type: 'DONE', requestId: s.requestId });
    expect(s).toMatchObject({ phase: 'idle', isBusy: false, isSlow: false });
  });

  it('menyimpan pesan error, dan START berikutnya menghapusnya', () => {
    let s = loadingReducer(initialLoadingState, { type: 'START', phase: 'fetching-air' });
    s = loadingReducer(s, { type: 'FAIL', requestId: s.requestId, message: 'Gagal mengambil data' });
    expect(s).toMatchObject({ phase: 'error', isBusy: false, errorMessage: 'Gagal mengambil data' });
    s = loadingReducer(s, { type: 'START', phase: 'fetching-air' });
    expect(s.errorMessage).toBeNull();
    expect(s.isBusy).toBe(true);
  });

  it('menandai loading lambat lalu mereset saat selesai', () => {
    let s = loadingReducer(initialLoadingState, { type: 'START', phase: 'scanning-region' });
    s = loadingReducer(s, { type: 'SLOW', requestId: s.requestId });
    expect(s.isSlow).toBe(true);
    s = loadingReducer(s, { type: 'DONE', requestId: s.requestId });
    expect(s.isSlow).toBe(false);
  });

  it('mengabaikan DONE/FAIL/SLOW dari request yang sudah usang', () => {
    let s = loadingReducer(initialLoadingState, { type: 'START', phase: 'fetching-air' });
    const oldId = s.requestId;
    s = loadingReducer(s, { type: 'START', phase: 'fetching-air' });
    expect(loadingReducer(s, { type: 'DONE', requestId: oldId }).isBusy).toBe(true);
    expect(loadingReducer(s, { type: 'FAIL', requestId: oldId, message: 'x' }).phase).toBe('fetching-air');
    expect(loadingReducer(s, { type: 'SLOW', requestId: oldId }).isSlow).toBe(false);
    expect(loadingReducer(s, { type: 'DONE', requestId: s.requestId }).isBusy).toBe(false);
  });
});
