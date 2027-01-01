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

interface City {
  name: string;
  latitude: number;
  longitude: number;
  side: 1 | -1; // label on the right or on the left of the point
  lift: number; // moves the label up, or down if negative
}

interface Region {
  // Part of the radar image. The height of the part follows the free space.
  map: { left: number; width: number; middle: number; minHeight: number; maxHeight: number };
  cities: City[];
}

// Litomyšl is in the middle. The cities are close together, so the side and height of each
// label are chosen to avoid the others.
const LOCAL: Region = {
  map: { left: 281, width: 160, middle: 262, minHeight: 96, maxHeight: 119 },
  cities: [
    { name: 'Pardubice', latitude: 50.04, longitude: 15.78, side: -1, lift: 0 },
    { name: 'Vysoké Mýto', latitude: 49.953, longitude: 16.162, side: 1, lift: 11 },
    { name: 'Litomyšl', latitude: 49.87, longitude: 16.31, side: -1, lift: -3 },
    { name: 'Svitavy', latitude: 49.756, longitude: 16.468, side: 1, lift: 0 },
  ],
};
const COUNTRY: Region = {
  map: { left: 49, width: 504, middle: 270, minHeight: 300, maxHeight: 376 },
  cities: [
    { name: 'Praha', latitude: 50.08, longitude: 14.42, side: 1, lift: 0 },
    { name: 'Brno', latitude: 49.2, longitude: 16.61, side: 1, lift: 0 },
    { name: 'Ostrava', latitude: 49.83, longitude: 18.26, side: -1, lift: 0 },
  ],
};

// Fits into the given area and is centered in it horizontally.
function radarMap({ map, cities }: Region, image: RadarImage | undefined, location: { latitude: number; longitude: number } | undefined, areaWidth: number, areaHeight: number, noData: string): string {
  const scale = Math.min(areaWidth / map.width, areaHeight / map.minHeight);
  const mapHeight = clamp(areaHeight / scale, map.minHeight, map.maxHeight);
  const top = map.middle - mapHeight / 2;
  const width = map.width * scale;
  const height = mapHeight * scale;
  const toPoint = (latitude: number, longitude: number) => {
    const point = toImagePoint(latitude, longitude);
    return { x: (point.x - map.left) * scale, y: (point.y - top) * scale };
  };

  const rain = (image ?? []).map((path, level) => `<path d="${path}" fill="${RAIN_COLORS[level]}"/>`).join('');
  // The white line below keeps the border readable on dark rain.
  const border = [['#fff', 6], ['#000', 2.5]].map(([color, thickness]) =>
    `<path d="${CZECHIA}" fill="none" stroke="${color}" stroke-width="${Number(thickness) / scale}" stroke-linejoin="round"/>`).join('');
  const home = location && toPoint(location.latitude, location.longitude);
  const places = cities.map(({ name, latitude, longitude, side, lift }) => {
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
  const names = `<g stroke="#fff" stroke-width="5" stroke-linejoin="round">${labels}</g>${labels}${places.map(({ point }) => point).join('')}`;
  const ring = home ? `<circle cx="${home.x.toFixed(1)}" cy="${home.y.toFixed(1)}" r="9" fill="#fff" stroke="#000" stroke-width="4"/>` : '';

  const content = `<g transform="scale(${scale.toFixed(4)}) translate(${-map.left} ${-top})">${rain}${border}</g>`
    + (image ? names + ring : text(noData, width / 2, height / 2 + 10, 32, 'middle'));
  return translate((areaWidth - width) / 2, 0,
    `<svg width="${width.toFixed(1)}" height="${height.toFixed(1)}">${content}</svg>`
    + `<rect width="${width.toFixed(1)}" height="${height.toFixed(1)}" fill="none" stroke="#000" stroke-width="2.5"/>`);
}

function radarBoard(region: Region, title: string, state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  const { radar, weather, timeZone } = state;
  const isWide = width > 600;
  const labelHeight = 26;
  const legendHeight = 34;
  const mapWidth = isWide ? (width - 28) / 2 : width - 16;
  // Two maps side by side do not fill the height, so they are centered together with the legend.
  const tallest = labelHeight + 8 + (mapWidth / region.map.width) * region.map.maxHeight;
  const free = height - GAP - TITLE_HEIGHT - legendHeight;
  const available = isWide ? Math.min(free, tallest) : free;
  const top = GAP + TITLE_HEIGHT + (free - available) / 2;
  const mapHeight = (isWide ? available : available / 2) - labelHeight - 4;

  const map = (label: string, minutes: number, image: RadarImage | undefined, x: number, y: number) => {
    const time = radar ? ` ${clockParts(new Date(radar.time + minutes * 60 * 1000), timeZone, texts).time}` : '';
    return translate(x, y, text(style.label(label) + time, 4, 20, 18)
      + translate(0, labelHeight, radarMap(region, image, weather.location, mapWidth, mapHeight, style.label(texts.sources.none))));
  };
  const legend = texts.rain.map((label, level) => {
    const x = 12 + level * ((width - 24) / 4);
    return `<rect x="${x}" y="7" width="26" height="20" fill="${RAIN_COLORS[level]}" stroke="#000" stroke-width="1.5"/>`
      + text(style.label(label), x + 33, 23, 17);
  }).join('');

  return [
    translate(0, GAP, titleBar(style.title(title), state, width, texts, style)),
    map(texts.now, 0, radar?.now, 8, top)
      // The license requires the author.
      + text('Data: ČHMÚ, CC BY 4.0', width - 12, top + 19, 14, 'end'),
    map(texts.inAnHour, 60, radar?.inAnHour, isWide ? 20 + mapWidth : 8, isWide ? top : top + available / 2),
    translate(0, top + available, legend),
  ];
}

export const localRadarBoard = (state: ScreenState, width: number, height: number, style: Style, texts: Texts) =>
  radarBoard(LOCAL, texts.localRadar, state, width, height, style, texts);

export const countryRadarBoard = (state: ScreenState, width: number, height: number, style: Style, texts: Texts) =>
  radarBoard(COUNTRY, texts.countryRadar, state, width, height, style, texts);
