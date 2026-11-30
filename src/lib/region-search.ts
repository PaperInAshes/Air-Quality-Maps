import { Region } from '../data/indonesia-regions';

export interface RegionSearchItem {
  id: string;
  label: string;
  sublabel: string;
  kind: 'provinsi' | 'kota' | 'nominatim';
  latitude: number;
  longitude: number;
}

function formatRegionItem(r: Region): RegionSearchItem {
  const label = r.name === r.province ? r.name : `${r.name}, ${r.province}`;
  return {
    id: r.id,
    label,
    sublabel: r.isProvinceCapital ? `Ibu Kota Provinsi · ${r.province}` : `Kota · ${r.province}`,
    kind: r.type,
    latitude: r.latitude,
    longitude: r.longitude,
  };
}

/**
 * Searches Indonesian regions and provinces from the static dataset.
 * Empty query returns top province capitals ordered by priority.
 */
export function searchRegionsLocal(
  query: string,
  regions: Region[],
  limit: number = 8
): RegionSearchItem[] {
  const q = query.trim().toLowerCase();

  if (!q) {
    return [...regions]
      .filter((r) => r.isProvinceCapital)
      .sort((a, b) => a.priority - b.priority)
      .slice(0, limit)
      .map(formatRegionItem);
  }

  const matches = regions.filter(
    (r) =>
      r.name.toLowerCase().includes(q) ||
      r.province.toLowerCase().includes(q)
  );

  matches.sort((a, b) => {
    const aStarts =
      a.name.toLowerCase().startsWith(q) || a.province.toLowerCase().startsWith(q);
    const bStarts =
      b.name.toLowerCase().startsWith(q) || b.province.toLowerCase().startsWith(q);
    if (aStarts !== bStarts) return aStarts ? -1 : 1;
    if (a.isProvinceCapital !== b.isProvinceCapital) {
      return a.isProvinceCapital ? -1 : 1;
    }
    return a.priority - b.priority;
  });

  return matches.slice(0, limit).map(formatRegionItem);
}

interface NominatimRawItem {
  place_id?: number;
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    city?: string;
    town?: string;
    county?: string;
    state?: string;
  };
}

/**
 * Queries OpenStreetMap Nominatim restricted to Indonesia as an online geocoding fallback.
 * Never throws on network or HTTP failures.
 */
export async function searchNominatim(
  query: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch
): Promise<RegionSearchItem[]> {
  const q = query.trim();
  if (q.length < 3) return [];

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=id&limit=5&addressdetails=1&q=${encodeURIComponent(
      q
    )}`;
    const res = await fetchImpl(url, {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];

    const data = (await res.json()) as unknown;
    if (!Array.isArray(data)) return [];

    const items: RegionSearchItem[] = [];
    for (const raw of data as NominatimRawItem[]) {
      const lat = Number(raw.lat);
      const lon = Number(raw.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const primary =
        raw.address?.city ||
        raw.address?.town ||
        raw.address?.county ||
        raw.address?.state ||
        raw.display_name?.split(',')[0]?.trim() ||
        q;
      const state = raw.address?.state || 'Indonesia';
      const label = primary === state ? primary : `${primary}, ${state}`;

      items.push({
        id: `nominatim-${raw.place_id ?? `${lat}-${lon}`}`,
        label,
        sublabel: raw.display_name || 'Hasil Pencarian Peta',
        kind: 'nominatim',
        latitude: lat,
        longitude: lon,
      });
    }
    return items;
  } catch {
    return [];
  }
}
