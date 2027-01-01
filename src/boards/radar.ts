import { CZECHIA } from '../czechia.ts';
import { clockParts } from '../i18n/index.ts';
import { toImagePoint } from '../radar.ts';
import { clamp, text, translate } from '../svg.ts';
import { GAP, TITLE_HEIGHT, titleBar } from './titleBar.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles/types.ts';
import type { ScreenState } from '../types/display.ts';
import type { RadarImage } from '../types/radar.ts';

const RAIN_COLORS = ['#ccc', '#999', '#555', '#000'];
// Part of the radar image with Litomyšl in the middle. The height of the part follows the free space.
const MAP = { left: 281, width: 160, middle: 262, minHeight: 96, maxHeight: 119 };
// The cities are close together, so the side and height of each label are chosen to avoid the others.
const CITIES = [
  { name: 'Pardubice', latitude: 50.04, longitude: 15.78, side: -1, lift: 0 },
  { name: 'Vysoké Mýto', latitude: 49.953, longitude: 16.162, side: 1, lift: 11 },
  { name: 'Litomyšl', latitude: 49.87, longitude: 16.31, side: -1, lift: -3 },
  { name: 'Svitavy', latitude: 49.756, longitude: 16.468, side: 1, lift: 0 },
] as const;

// Fits into the given area and is centered in it horizontally.
function radarMap(image: RadarImage | undefined, location: { latitude: number; longitude: number } | undefined, areaWidth: number, areaHeight: number, noData: string): string {
  const scale = Math.min(areaWidth / MAP.width, areaHeight / MAP.minHeight);
  const mapHeight = clamp(areaHeight / scale, MAP.minHeight, MAP.maxHeight);
  const top = MAP.middle - mapHeight / 2;
  const width = MAP.width * scale;
  const height = mapHeight * scale;
  const toPoint = (latitude: number, longitude: number) => {
    const point = toImagePoint(latitude, longitude);
    return { x: (point.x - MAP.left) * scale, y: (point.y - top) * scale };
  };

  const rain = (image ?? []).map((path, level) => `<path d="${path}" fill="${RAIN_COLORS[level]}"/>`).join('');
  // The white line below keeps the border readable on dark rain.
  const border = [['#fff', 6], ['#000', 2.5]].map(([color, thickness]) =>
    `<path d="${CZECHIA}" fill="none" stroke="${color}" stroke-width="${Number(thickness) / scale}" stroke-linejoin="round"/>`).join('');
  const home = location && toPoint(location.latitude, location.longitude);
  const places = CITIES.map(({ name, latitude, longitude, side, lift }) => {
    const { x, y } = toPoint(latitude, longitude);
    const isHome = home && Math.hypot(home.x - x, home.y - y) < 9; // the ring covers the point and needs more room
    const distance = lift > 8 ? -4 : isHome ? 16 : 8; // a label above its point starts at the point
    return {
      label: translate(x + side * distance, y + 5.5 - lift, text(name, 0, 0, 16, side === 1 ? 'start' : 'end')),
      point: `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`,
    };
  });
  const labels = places.map(({ label }) => label).join('');
  // White outlines are below all labels and points, so they do not cover the neighbours.
  const cities = `<g stroke="#fff" stroke-width="5" stroke-linejoin="round">${labels}</g>${labels}${places.map(({ point }) => point).join('')}`;
  const ring = home ? `<circle cx="${home.x.toFixed(1)}" cy="${home.y.toFixed(1)}" r="9" fill="#fff" stroke="#000" stroke-width="4"/>` : '';

  const content = `<g transform="scale(${scale.toFixed(4)}) translate(${-MAP.left} ${-top})">${rain}${border}</g>`
    + (image ? cities + ring : text(noData, width / 2, height / 2 + 10, 32, 'middle'));
  return translate((areaWidth - width) / 2, 0,
    `<svg width="${width.toFixed(1)}" height="${height.toFixed(1)}">${content}</svg>`
    + `<rect width="${width.toFixed(1)}" height="${height.toFixed(1)}" fill="none" stroke="#000" stroke-width="2.5"/>`);
}

export function radarBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  const { radar, weather, timeZone } = state;
  const isWide = width > 600;
  const labelHeight = 26;
  const legendHeight = 34;
  const mapWidth = isWide ? (width - 28) / 2 : width - 16;
  // Two maps side by side do not fill the height, so they are centered together with the legend.
  const tallest = labelHeight + 8 + (mapWidth / MAP.width) * MAP.maxHeight;
  const free = height - GAP - TITLE_HEIGHT - legendHeight;
  const available = isWide ? Math.min(free, tallest) : free;
  const top = GAP + TITLE_HEIGHT + (free - available) / 2;
  const mapHeight = (isWide ? available : available / 2) - labelHeight - 4;

  const map = (label: string, minutes: number, image: RadarImage | undefined, x: number, y: number) => {
    const time = radar ? ` ${clockParts(new Date(radar.time + minutes * 60 * 1000), timeZone, texts).time}` : '';
    return translate(x, y, text(style.label(label) + time, 4, 20, 18)
      + translate(0, labelHeight, radarMap(image, weather.location, mapWidth, mapHeight, style.label(texts.sources.none))));
  };
  const legend = texts.rain.map((label, level) => {
    const x = 12 + level * ((width - 24) / 4);
    return `<rect x="${x}" y="7" width="26" height="20" fill="${RAIN_COLORS[level]}" stroke="#000" stroke-width="1.5"/>`
      + text(style.label(label), x + 33, 23, 17);
  }).join('');

  return [
    translate(0, GAP, titleBar(texts.radar, state, width, texts, style)),
    map(texts.now, 0, radar?.now, 8, top)
      // The license requires the author.
      + text('Data: ČHMÚ, CC BY 4.0', width - 12, top + 19, 14, 'end'),
    map(texts.inAnHour, 60, radar?.inAnHour, isWide ? 20 + mapWidth : 8, isWide ? top : top + available / 2),
    translate(0, top + available, legend),
  ];
}
