import { CZECHIA } from '../czechia.ts';
import { textWidth } from '../fonts.ts';
import { clockParts } from '../i18n/index.ts';
import { toImagePoint } from '../radar.ts';
import { label, rect, split } from '../draw.ts';
import { clockPage, gapOf, panels } from './panels.ts';
import type { Area } from '../draw.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles.ts';
import type { ScreenState } from '../types/display.ts';
import type { Coordinates } from '../types/weather.ts';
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
  // Part of the radar image that is always visible. Around it the map fills the free space.
  map: { left: number; width: number; middle: number; minHeight: number; maxHeight: number };
  cities: City[];
}

// Litomyšl is in the middle. The cities are close together, so the side and height of each
// label are chosen to avoid the others.
const LOCAL: Region = {
  map: { left: 281, width: 160, middle: 262, minHeight: 82, maxHeight: 200 },
  cities: [
    { name: 'Pardubice', latitude: 50.04, longitude: 15.78, side: -1, lift: 0 },
    { name: 'Vysoké Mýto', latitude: 49.953, longitude: 16.162, side: 1, lift: 14 },
    { name: 'Litomyšl', latitude: 49.87, longitude: 16.31, side: -1, lift: -6 },
    { name: 'Svitavy', latitude: 49.756, longitude: 16.468, side: 1, lift: 0 },
  ],
};
const COUNTRY: Region = {
  map: { left: 49, width: 504, middle: 270, minHeight: 296, maxHeight: 376 },
  cities: [
    { name: 'Praha', latitude: 50.08, longitude: 14.42, side: 1, lift: 0 },
    { name: 'Brno', latitude: 49.2, longitude: 16.61, side: 1, lift: 0 },
    { name: 'Ostrava', latitude: 49.83, longitude: 18.26, side: -1, lift: 0 },
  ],
};

// A map without rain or cities would look like dry weather, so missing data is a text.
function radarMap(
  style: Style,
  { map, cities }: Region,
  image: RadarImage | undefined,
  location: Coordinates | undefined,
  area: Area,
  id: string,
  noData: string,
): string {
  const { width } = area;
  const scale = Math.min(width / map.width, area.height / map.minHeight);
  const height = Math.min(area.height, map.maxHeight * scale);
  const left = map.left - (width / scale - map.width) / 2;
  const top = map.middle - height / scale / 2;
  const toPoint = (latitude: number, longitude: number) => {
    const point = toImagePoint(latitude, longitude);
    return { x: (point.x - left) * scale, y: (point.y - top) * scale };
  };

  const rain = (image ?? []).map((path, level) => `<path d="${path}" fill="${RAIN_COLORS[level]}"/>`).join('');
  // The white line below keeps the border readable on dark rain.
  const border = [
    ['#fff', 8],
    ['#000', 3.5],
  ]
    .map(
      ([color, thickness]) =>
        `<path d="${CZECHIA}" fill="none" stroke="${color}" stroke-width="${(Number(thickness) / scale).toFixed(2)}" stroke-linejoin="round"/>`,
    )
    .join('');
  const home = location && toPoint(location.latitude, location.longitude);
  const size = style.labelSize * 0.8 * Math.min(1, width / 540);
  const places = cities.map(({ name, latitude, longitude, side, lift }) => {
    const { x, y } = toPoint(latitude, longitude);
    const isHome = home && Math.hypot(home.x - x, home.y - y) < 9; // the ring covers the point and needs more room
    const besides = isHome ? 20 : 11;
    const distance = lift > 8 ? -5 : besides; // a label above its point starts at the point
    return {
      name: label(style, name, x + side * distance, y + (lift > 8 ? -lift + 4 : size * 0.36 - lift), size, {
        anchor: side === 1 ? 'start' : 'end',
      }),
      point: `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>`,
    };
  });
  const names = places.map(({ name, point }) => name + point).join('');
  // White outlines are below all labels and points, so they do not cover the neighbours.
  const outlined = `<g stroke="#fff" stroke-width="6" stroke-linejoin="round">${names}</g>${names}`;
  const ring = home
    ? `<circle cx="${home.x.toFixed(1)}" cy="${home.y.toFixed(1)}" r="11" fill="#fff" stroke="#000" stroke-width="6"/>`
    : '';

  const frame = `width="${width.toFixed(1)}" height="${height.toFixed(1)}" rx="${style.hasTiles ? 10 : 0}"`;
  return (
    `<clipPath id="${id}"><rect ${frame}/></clipPath><g transform="translate(${area.x.toFixed(1)} ${area.y.toFixed(1)})">`
    + `<g clip-path="url(#${id})"><rect ${frame} fill="#fff"/>`
    + `<g transform="scale(${scale.toFixed(4)}) translate(${(-left).toFixed(2)} ${(-top).toFixed(2)})">${rain}${border}</g>`
    + (image
      ? outlined + ring
      : label(style, noData, width / 2, height / 2 + 12, 36, { anchor: 'middle', outline: '#fff' }))
    + `</g><rect ${frame} fill="none" stroke="#000" stroke-width="3"/></g>`
  );
}

const LEGEND_HEIGHT = 36;
const LABEL_HEIGHT = 46;

function legend(style: Style, { x, y, width }: Area, texts: Texts): string {
  const size = style.labelSize * 0.77;
  const shares = texts.rainLevels.map((name) => 31 + textWidth(name, size, style.family, style.labelWeight));
  const gap = (width - shares.reduce((sum, share) => sum + share, 0)) / 3;
  return split({ x, y, width, height: LEGEND_HEIGHT }, 'columns', shares, gap)
    .map(
      (part, level) =>
        `<rect x="${part.x + 1}" y="${y + 9}" width="22" height="20" fill="${RAIN_COLORS[level]}" stroke="#000" stroke-width="2"/>`
        + label(style, texts.rainLevels[level]!, part.x + 31, y + 19 + size * 0.36, size),
    )
    .join('');
}

function radarBoard(
  region: Region,
  title: string,
  state: ScreenState,
  width: number,
  height: number,
  style: Style,
  texts: Texts,
): string[] {
  const { radar, weather, timeZone } = state;
  const isWide = width > 600;
  const isBar = style.title === 'bar'; // maps from edge to edge with a label in the corner
  const { header, area } = clockPage(style, title, state, texts, width, height);
  const available = area.height - LEGEND_HEIGHT;
  // Two maps side by side may not fill the height. They are then centered with the legend.
  const [sides, bottom] = style.hasTiles ? [20, 10] : [0, 2]; // free space of a panel around the map
  const mapWidth = isBar ? width / 2 : (area.width - gapOf(style)) / 2 - sides;
  const tallest = mapWidth * (region.map.maxHeight / region.map.width) + (isBar ? 0 : LABEL_HEIGHT + bottom);
  const freeHeight = isWide ? Math.min(available, tallest) : available;
  const free = { ...area, y: area.y + (available - freeHeight) / 2, height: freeHeight };
  const direction = isWide ? 'columns' : 'rows';
  const areas = isBar
    ? split({ ...free, x: 0, width }, direction, [1, 1], 0).map((part) => ({ ...part, back: '' }))
    : panels({ ...style, lineWidth: 0 }, free, direction, [1, 1]);

  const map = (name: string, minutes: number, image: RadarImage | undefined, index: number) => {
    const part = areas[index]!;
    const time = radar ? ` ${clockParts(new Date(radar.time + minutes * 60 * 1000), timeZone, texts).time}` : '';
    const inset = style.hasTiles ? 8 : 0; // the map is wider than the text of the tile
    const mapArea = isBar
      ? part
      : {
          x: part.x - inset,
          y: part.y + LABEL_HEIGHT,
          width: part.width + 2 * inset,
          height: part.height - LABEL_HEIGHT - bottom,
        };
    const drawing =
      part.back + radarMap(style, region, image, weather.location, mapArea, `map-${index}`, texts.sources.none);
    // The license requires the author.
    const creditPlace = isBar
      ? { x: part.x + part.width - 8, y: part.y + part.height - 10, outline: '#fff' }
      : { x: part.x + part.width, y: part.y + 32, outline: undefined };
    const creditText = label(style, 'Data: ČHMÚ, CC BY 4.0', creditPlace.x, creditPlace.y, style.labelSize * 0.6, {
      anchor: 'end',
      outline: creditPlace.outline,
    });
    const credit = index ? '' : creditText;
    if (!isBar) return drawing + label(style, name + time, part.x, part.y + 33, style.labelSize) + credit;
    const tagWidth = textWidth(name + time, 24, style.family, style.valueWeight) + 24;
    return (
      drawing
      + rect({ x: part.x, y: part.y, width: tagWidth, height: 36 }, '#000')
      + label(style, name + time, part.x + 12, part.y + 27, 24, { ink: '#fff', isStrong: true })
      + credit
    );
  };
  return [
    header,
    map(texts.now, 0, radar?.now, 0),
    map(texts.inAnHour, 60, radar?.inAnHour, 1),
    legend(style, { ...area, x: 20, width: width - 40, y: free.y + free.height }, texts),
  ];
}

export const localRadarBoard = (state: ScreenState, width: number, height: number, style: Style, texts: Texts) =>
  radarBoard(LOCAL, texts.localRadar, state, width, height, style, texts);

export const countryRadarBoard = (state: ScreenState, width: number, height: number, style: Style, texts: Texts) =>
  radarBoard(COUNTRY, texts.countryRadar, state, width, height, style, texts);
