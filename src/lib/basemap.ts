export const BASEMAP = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  cssFilter: 'invert(1) hue-rotate(180deg) brightness(0.8) contrast(0.95) saturate(0.3)',
} as const;
