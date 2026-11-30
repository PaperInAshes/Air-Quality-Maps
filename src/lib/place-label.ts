import { Region } from '../data/indonesia-regions';
import { Coordinates } from '../types/geospatial';
import { haversineDistanceKm } from './geodesy';

/**
 * Finds the nearest region within maxKm (default 100 km) and formats it as "Name, Province",
 * or just "Name" if Name equals Province. Returns null if no region is within maxKm.
 */
export function nearestPlaceLabel(
  coords: Coordinates,
  regions: Region[],
  maxKm: number = 100
): string | null {
  if (regions.length === 0) return null;

  let nearest: Region | null = null;
  let minDistance = Infinity;

  for (const r of regions) {
    const d = haversineDistanceKm(coords, { latitude: r.latitude, longitude: r.longitude });
    if (d < minDistance) {
      minDistance = d;
      nearest = r;
    }
  }

  if (!nearest || minDistance > maxKm) {
    return null;
  }

  if (nearest.name === nearest.province) {
    return nearest.name;
  }

  return `${nearest.name}, ${nearest.province}`;
}
