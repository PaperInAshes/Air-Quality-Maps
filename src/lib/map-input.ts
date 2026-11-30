export type MapAction = 'PAN' | 'SET_SCAN_POINT' | 'SET_DESTINATION' | 'NONE';

export interface GesturePoint {
  x: number;
  y: number;
}

export interface ResolveMapActionInput {
  pointerType: 'mouse' | 'touch' | 'pen';
  button: number;
  gesture: 'click' | 'drag';
  routeMode: boolean;
  scanMode: 'local' | 'region';
}

/**
 * Checks whether the pointer movement between down and up is within threshold (default 5px),
 * qualifying it as a click gesture rather than a drag.
 */
export function isClickGesture(
  down: GesturePoint,
  up: GesturePoint,
  thresholdPx: number = 5
): boolean {
  const dx = up.x - down.x;
  const dy = up.y - down.y;
  return Math.hypot(dx, dy) < thresholdPx;
}

/**
 * Resolves the resulting map action based on pointer type, button, gesture, and current mode.
 */
export function resolveMapAction(input: ResolveMapActionInput): MapAction {
  const { pointerType, button, gesture, routeMode, scanMode } = input;

  if (pointerType === 'touch') {
    if (gesture === 'drag') {
      return 'PAN';
    }
    if (gesture === 'click') {
      if (scanMode === 'region') {
        return 'NONE';
      }
      if (routeMode) {
        return 'SET_DESTINATION';
      }
      return 'SET_SCAN_POINT';
    }
    return 'NONE';
  }

  // Mouse / pen pointer
  if (button === 2) {
    // Right click
    if (gesture === 'drag') {
      return 'PAN';
    }
    return 'NONE';
  }

  if (button === 0) {
    // Left click
    if (gesture === 'drag') {
      return 'NONE';
    }
    if (gesture === 'click') {
      if (scanMode === 'region') {
        return 'NONE';
      }
      if (routeMode) {
        return 'SET_DESTINATION';
      }
      return 'SET_SCAN_POINT';
    }
  }

  return 'NONE';
}
