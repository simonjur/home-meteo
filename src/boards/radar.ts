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
// Part of the radar image with Czechia. The height of the part follows the free space.
const MAP = { left: 49, width: 504, middle: 270, minHeight: 300, maxHeight: 376 };
const CITIES = [
  { name: 'Praha', latitude: 50.08, longitude: 14.42, anchor: 'start' },
  { name: 'Brno', latitude: 49.2, longitude: 16.61, anchor: 'start' },
  { name: 'Ostrava', latitude: 49.83, longitude: 18.26, anchor: 'end' },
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
    return { x: ((point.x - MAP.left) * scale).toFixed(1), y: ((point.y - top) * scale).toFixed(1) };
  };

  const rain = (image ?? []).map((path, level) => `<path d="${path}" fill="${RAIN_COLORS[level]}"/>`).join('');
  // The white line below keeps the border readable on dark rain.
  const border = [['#fff', 6], ['#000', 2.5]].map(([color, thickness]) =>
    `<path d="${CZECHIA}" fill="none" stroke="${color}" stroke-width="${Number(thickness) / scale}" stroke-linejoin="round"/>`).join('');
  const cities = CITIES.map(({ name, latitude, longitude, anchor }) => {
    const { x, y } = toPoint(latitude, longitude);
    const label = translate(anchor === 'start' ? 8 : -8, 5.5, text(name, 0, 0, 16, anchor));
    return `<g transform="translate(${x} ${y})"><g stroke="#fff" stroke-width="5" stroke-linejoin="round">${label}</g>${label}<circle r="4"/></g>`;
  }).join('');
  let home = '';
  if (location) {
    const { x, y } = toPoint(location.latitude, location.longitude);
    home = `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="#000" stroke-width="4"/>`;
  }

  const content = `<g transform="scale(${scale.toFixed(4)}) translate(${-MAP.left} ${-top})">${rain}${border}</g>`
    + (image ? cities + home : text(noData, width / 2, height / 2 + 10, 32, 'middle'));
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
