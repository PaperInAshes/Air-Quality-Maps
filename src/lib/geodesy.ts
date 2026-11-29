import { CompassDirection, Coordinates, RadialGridPoint } from '../types/geospatial';

export const EARTH_RADIUS_KM = 6371;

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/**
 * Calculates Haversine distance between two coordinates in kilometers.
 */
export function haversineDistanceKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const sinDlat2 = Math.sin(dLat / 2);
  const sinDlon2 = Math.sin(dLon / 2);

  const h = sinDlat2 * sinDlat2 + Math.cos(lat1) * Math.cos(lat2) * sinDlon2 * sinDlon2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_KM * c;
}

/**
 * Computes initial bearing from one coordinate to another in degrees [0, 360).
 */
export function calculateBearingDegrees(from: Coordinates, to: Coordinates): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);
  const dLon = toRad(to.longitude - from.longitude);

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

  const initialBearing = toDeg(Math.atan2(y, x));
  return (initialBearing + 360) % 360;
}

/**
 * Converts degrees azimuth [0, 360) to 8-point compass direction.
 */
export function bearingToCompass(bearingDegrees: number): CompassDirection {
  const normalized = (bearingDegrees % 360 + 360) % 360;
  const directions: CompassDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const index = Math.round(normalized / 45) % 8;
  return directions[index];
}

/**
 * Projects a destination coordinate using spherical trigonometry given an origin, distance, and bearing.
 */
export function projectCoordinate(
  origin: Coordinates,
  distanceKm: number,
  bearingDegrees: number
): Coordinates {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const delta = distanceKm / EARTH_RADIUS_KM;
  const theta = toRad(bearingDegrees);
  const phi0 = toRad(origin.latitude);
  const lambda0 = toRad(origin.longitude);

  const sinPhi0 = Math.sin(phi0);
  const cosPhi0 = Math.cos(phi0);
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);

  const phi = Math.asin(sinPhi0 * cosDelta + cosPhi0 * sinDelta * Math.cos(theta));
  const lambda =
    lambda0 +
    Math.atan2(
      Math.sin(theta) * sinDelta * cosPhi0,
      cosDelta - sinPhi0 * Math.sin(phi)
    );

  const destLat = toDeg(phi);
  let destLon = toDeg(lambda);
  // Normalize lon to [-180, 180]
  destLon = ((destLon + 180) % 360 + 360) % 360 - 180;

  return {
    latitude: Number(destLat.toFixed(6)),
    longitude: Number(destLon.toFixed(6)),
  };
}

/**
 * Calculates the spherical midpoint between two coordinates.
 */
export function calculateMidpoint(a: Coordinates, b: Coordinates): Coordinates {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;

  const lat1 = toRad(a.latitude);
  const lon1 = toRad(a.longitude);
  const lat2 = toRad(b.latitude);
  const dLon = toRad(b.longitude - a.longitude);

  const bx = Math.cos(lat2) * Math.cos(dLon);
  const by = Math.cos(lat2) * Math.sin(dLon);

  const lat3 = Math.atan2(
    Math.sin(lat1) + Math.sin(lat2),
    Math.sqrt((Math.cos(lat1) + bx) * (Math.cos(lat1) + bx) + by * by)
  );
  const lon3 = lon1 + Math.atan2(by, Math.cos(lat1) + bx);

  let midLon = toDeg(lon3);
  midLon = ((midLon + 180) % 360 + 360) % 360 - 180;

  return {
    latitude: Number(toDeg(lat3).toFixed(6)),
    longitude: Number(midLon.toFixed(6)),
  };
}

/**
 * Encodes latitude and longitude into standard Base-32 Geohash string.
 */
export function encodeGeohash(
  latitude: number,
  longitude: number,
  precision: number = 6
): string {
  let latMin = -90;
  let latMax = 90;
  let lonMin = -180;
  let lonMax = 180;

  let isEven = true;
  let bit = 0;
  let ch = 0;
  let geohash = '';

  while (geohash.length < precision) {
    if (isEven) {
      const mid = (lonMin + lonMax) / 2;
      if (longitude >= mid) {
        ch |= 1 << (4 - bit);
        lonMin = mid;
      } else {
        lonMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (latitude >= mid) {
        ch |= 1 << (4 - bit);
        latMin = mid;
      } else {
        latMax = mid;
      }
    }

    isEven = !isEven;
    if (bit < 4) {
      bit++;
    } else {
      geohash += BASE32[ch];
      bit = 0;
      ch = 0;
    }
  }

  return geohash;
}

/**
 * Decodes Geohash string to cell center coordinates.
 */
export function decodeGeohash(geohash: string): Coordinates {
  let latMin = -90;
  let latMax = 90;
  let lonMin = -180;
  let lonMax = 180;

  let isEven = true;

  for (let i = 0; i < geohash.length; i++) {
    const c = geohash[i].toLowerCase();
    const cd = BASE32.indexOf(c);
    if (cd === -1) {
      throw new Error(`Invalid geohash character: ${c}`);
    }

    for (let mask = 16; mask > 0; mask >>= 1) {
      const bit = (cd & mask) !== 0;
      if (isEven) {
        const mid = (lonMin + lonMax) / 2;
        if (bit) {
          lonMin = mid;
        } else {
          lonMax = mid;
        }
      } else {
        const mid = (latMin + latMax) / 2;
        if (bit) {
          latMin = mid;
        } else {
          latMax = mid;
        }
      }
      isEven = !isEven;
    }
  }

  const centerLat = (latMin + latMax) / 2;
  const centerLon = (lonMin + lonMax) / 2;

  return {
    latitude: Number(centerLat.toFixed(6)),
    longitude: Number(centerLon.toFixed(6)),
  };
}

const AZIMUTHS: Array<{ bearing: number; dir: CompassDirection }> = [
  { bearing: 0, dir: 'N' },
  { bearing: 45, dir: 'NE' },
  { bearing: 90, dir: 'E' },
  { bearing: 135, dir: 'SE' },
  { bearing: 180, dir: 'S' },
  { bearing: 225, dir: 'SW' },
  { bearing: 270, dir: 'W' },
  { bearing: 315, dir: 'NW' },
];

/**
 * Generates 17-point radial spatial sampling grid around center coordinates:
 * - 1 Center point
 * - 8 Inner-ring points at 0.5 * radiusKm
 * - 8 Outer-ring points at 1.0 * radiusKm
 */
export function generateRadialGrid(
  center: Coordinates,
  radiusKm: 1 | 3 | 5
): RadialGridPoint[] {
  const points: RadialGridPoint[] = [];

  // Center point
  points.push({
    pointId: 'center',
    latitude: Number(center.latitude.toFixed(6)),
    longitude: Number(center.longitude.toFixed(6)),
    geohash: encodeGeohash(center.latitude, center.longitude, 6),
    distanceKm: 0,
    bearingDegrees: 0,
    compassDirection: 'CENTER',
  });

  // Inner ring at 0.5 * radiusKm
  const innerDistance = radiusKm * 0.5;
  for (const item of AZIMUTHS) {
    const proj = projectCoordinate(center, innerDistance, item.bearing);
    points.push({
      pointId: `ring-inner-${item.dir}`,
      latitude: proj.latitude,
      longitude: proj.longitude,
      geohash: encodeGeohash(proj.latitude, proj.longitude, 6),
      distanceKm: innerDistance,
      bearingDegrees: item.bearing,
      compassDirection: item.dir,
    });
  }

  // Outer ring at 1.0 * radiusKm
  const outerDistance = radiusKm * 1.0;
  for (const item of AZIMUTHS) {
    const proj = projectCoordinate(center, outerDistance, item.bearing);
    points.push({
      pointId: `ring-outer-${item.dir}`,
      latitude: proj.latitude,
      longitude: proj.longitude,
      geohash: encodeGeohash(proj.latitude, proj.longitude, 6),
      distanceKm: outerDistance,
      bearingDegrees: item.bearing,
      compassDirection: item.dir,
    });
  }

  return points;
}
