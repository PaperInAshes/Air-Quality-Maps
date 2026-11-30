/**
 * Formats a status timestamp line like "30 NOV 2026 · 11.28 WIB".
 */
export function formatStatusLine(
  date: Date,
  timeZone: string = 'Asia/Jakarta',
  zoneLabel: string = 'WIB'
): string {
  const parts = new Intl.DateTimeFormat('id-ID', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const day = get('day');
  const month = get('month').replace('.', '').toUpperCase();
  const year = get('year');
  const hour = get('hour');
  const minute = get('minute');

  return `${day} ${month} ${year} · ${hour}.${minute} ${zoneLabel}`;
}
