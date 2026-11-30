export type LoadingPhase =
  | 'idle'
  | 'locating'
  | 'fetching-air'
  | 'scanning-region'
  | 'error';

export interface LoadingState {
  phase: LoadingPhase;
  isBusy: boolean;
  isSlow: boolean;
  errorMessage: string | null;
  requestId: number;
}

export type LoadingAction =
  | { type: 'START'; phase: 'locating' | 'fetching-air' | 'scanning-region' }
  | { type: 'DONE'; requestId: number }
  | { type: 'FAIL'; requestId: number; message: string }
  | { type: 'SLOW'; requestId: number };

export const initialLoadingState: LoadingState = {
  phase: 'idle',
  isBusy: false,
  isSlow: false,
  errorMessage: null,
  requestId: 0,
};

export function loadingReducer(
  state: LoadingState,
  action: LoadingAction
): LoadingState {
  switch (action.type) {
    case 'START':
      return {
        ...state,
        phase: action.phase,
        isBusy: true,
        isSlow: false,
        errorMessage: null,
        requestId: state.requestId + 1,
      };

    case 'DONE':
      if (action.requestId !== state.requestId) {
        return state;
      }
      return {
        ...state,
        phase: 'idle',
        isBusy: false,
        isSlow: false,
      };

    case 'FAIL':
      if (action.requestId !== state.requestId) {
        return state;
      }
      return {
        ...state,
        phase: 'error',
        isBusy: false,
        isSlow: false,
        errorMessage: action.message,
      };

    case 'SLOW':
      if (action.requestId !== state.requestId) {
        return state;
      }
      return {
        ...state,
        isSlow: true,
      };

    default:
      return state;
  }
}
