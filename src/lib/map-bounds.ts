export const WORLD_MAX_BOUNDS: [[number, number], [number, number]] = [
  [-85, -180],
  [85, 180],
];

/**
 * Computes the minimum Leaflet zoom level so the 256*2^zoom world canvas
 * covers the entire viewport without leaving gray empty borders above, below,
 * or beside the map when noWrap=true.
 */
export function computeMinZoomForViewport(
  viewportWidth: number,
  viewportHeight: number,
  baseMinZoom: number = 4
): number {
  if (
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return baseMinZoom;
  }

  const maxDim = Math.max(viewportWidth, viewportHeight);
  const fitZoom = Math.ceil(Math.log2(maxDim / 256));
  return Math.max(baseMinZoom, fitZoom);
}
