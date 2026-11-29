/**
 * Exports telemetry log records to CSV format.
 */
export function toCsv(logs: Array<Record<string, unknown>>): string {
  const headers = [
    'id',
    'session_id',
    'recorded_at',
    'latitude',
    'longitude',
    'accuracy_m',
    'altitude_m',
    'heading_deg',
    'speed_mps',
    'location_source',
    'search_radius_km',
    'geohash',
    'us_aqi',
    'dominant_pollutant',
    'pm25',
    'pm10',
    'co',
    'no2',
    'o3',
    'safe_zone_lat',
    'safe_zone_lon',
    'safe_zone_aqi',
  ];

  const escapeField = (val: unknown): string => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = logs.map((log) => {
    const latStr =
      typeof log.latitude === 'number'
        ? log.latitude.toFixed(6)
        : log.latitude !== null && log.latitude !== undefined
        ? parseFloat(String(log.latitude)).toFixed(6)
        : '';
    const lonStr =
      typeof log.longitude === 'number'
        ? log.longitude.toFixed(6)
        : log.longitude !== null && log.longitude !== undefined
        ? parseFloat(String(log.longitude)).toFixed(6)
        : '';

    return [
      escapeField(log.id),
      escapeField(log.session_id),
      escapeField(log.recorded_at),
      escapeField(latStr),
      escapeField(lonStr),
      escapeField(log.accuracy_m),
      escapeField(log.altitude_m),
      escapeField(log.heading_deg),
      escapeField(log.speed_mps),
      escapeField(log.location_source),
      escapeField(log.search_radius_km),
      escapeField(log.geohash),
      escapeField(log.us_aqi),
      escapeField(log.dominant_pollutant),
      escapeField(log.pm25),
      escapeField(log.pm10),
      escapeField(log.co),
      escapeField(log.no2),
      escapeField(log.o3),
      escapeField(log.safe_zone_lat),
      escapeField(log.safe_zone_lon),
      escapeField(log.safe_zone_aqi),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Exports telemetry log records to standard GeoJSON FeatureCollection.
 */
export function toGeoJson(logs: Array<Record<string, unknown>>): string {
  const features = logs.map((log) => {
    const lon =
      typeof log.longitude === 'number' ? log.longitude : parseFloat(String(log.longitude));
    const lat =
      typeof log.latitude === 'number' ? log.latitude : parseFloat(String(log.latitude));

    const properties: Record<string, unknown> = { ...log };
    delete properties.latitude;
    delete properties.longitude;

    return {
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [lon, lat],
      },
      properties,
    };
  });

  return JSON.stringify(
    {
      type: 'FeatureCollection',
      features,
    },
    null,
    2
  );
}
