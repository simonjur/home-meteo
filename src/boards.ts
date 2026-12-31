import { CZECHIA } from './czechia.ts';
import { clockParts } from './i18n/index.ts';
import { weatherIcon } from './icons.ts';
import { toImagePoint } from './radar.ts';
import { box, clamp, format, isNumber, text, translate } from './svg.ts';
import type { Texts } from './i18n/types.ts';
import type { Style } from './styles/types.ts';
import type { ScreenState } from './types/display.ts';
import type { RadarImage } from './types/radar.ts';

// The boards besides the main weather board. They work in both orientations.

const TITLE_HEIGHT = 44;
const GAP = 10;

function titleBar(title: string, state: ScreenState, width: number, texts: Texts, style: Style): string {
  const { time, weekday } = clockParts(state.now, state.timeZone, texts);
  return box(8, 0, width - 16, TITLE_HEIGHT)
    + text(style.label(title), 22, 30, 24)
    + text(`${style.label(weekday.toUpperCase())} ${time}`, width - 22, 30, 24, 'end');
}

// Line chart of the last 24 hours. The values are spread evenly from left to right.
function chart(title: string, unit: string, values: (number | null)[], x: number, y: number, width: number, height: number): string {
  const known = values.filter(isNumber);
  let content = text(title, x, y + 16, 18);
  const left = x + 46;
  const right = x + width - 14;
  const top = y + 34;
  const bottom = y + height - 26;
  if (!known.length) return content + text('--', (left + right) / 2, (top + bottom) / 2, 40, 'middle');

  const low = Math.floor(Math.min(...known));
  let high = Math.max(low + 2, Math.ceil(Math.max(...known)));
  if ((high - low) % 2) high += 1; // so that the middle line is a whole number
  const toY = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - top);

  for (const value of [low, (low + high) / 2, high]) {
    const lineY = toY(value).toFixed(1);
    content += `<line x1="${left}" y1="${lineY}" x2="${right}" y2="${lineY}" stroke="#000" stroke-width="1.5" stroke-dasharray="${value === low ? 'none' : '3 6'}"/>`
      + text(`${value}${unit}`, left - 6, toY(value) + 5.5, 16, 'end');
  }
  for (let hours = 24; hours >= 0; hours -= 6) {
    content += text(hours ? `-${hours}h` : '0h', right - (hours / 24) * (right - left), bottom + 21, 16, hours === 24 ? 'start' : 'middle');
  }

  let path = '';
  let isDrawing = false;
  values.forEach((value, index) => {
    if (isNumber(value)) {
      const pointX = left + (index / (values.length - 1)) * (right - left);
      path += `${isDrawing ? 'L' : 'M'}${pointX.toFixed(1)} ${toY(value).toFixed(1)}`;
    }
    isDrawing = isNumber(value);
  });
  return `${content}<path d="${path}" fill="none" stroke="#000" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`;
}

export function outdoorBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  const { outdoor, weather, outdoorHistory, outdoorSource } = state;
  const isWide = width > 600;
  const extreme = (label: string, value: number | null | undefined, x: number, y: number, boxWidth: number) =>
    box(x, y, boxWidth, 64)
      + text(style.label(label), x + 14, y + 38, 18)
      + style.number(format(value, 1, texts.decimalSeparator), '°', x + boxWidth - 12, y + 12, 40);

  const climateTop = GAP + TITLE_HEIGHT + GAP;
  const extremes = isWide
    ? extreme('MIN 24H', weather.min, 620, climateTop, width - 628) + extreme('MAX 24H', weather.max, 620, climateTop + 74, width - 628)
    : extreme('MIN 24H', weather.min, 8, climateTop + 124, 287) + extreme('MAX 24H', weather.max, 305, climateTop + 124, 287);
  const chartsTop = climateTop + (isWide ? 138 : 188) + GAP;
  const available = height - chartsTop;

  const temperature = outdoorHistory?.temperature ?? [];
  const humidity = outdoorHistory?.humidity ?? [];
  const chartWidth = isWide ? (width - 44) / 2 : width - 24;
  const chartHeight = isWide ? available : (available - GAP) / 2;
  return [
    translate(0, GAP, titleBar(`${texts.out}: ${texts.sources[outdoorSource]}`, state, width, texts, style)),
    translate(0, climateTop, style.climate(texts, texts.out, outdoor, outdoor, 0)),
    extremes,
    chart(style.label(texts.temperature), '°', temperature, 12, chartsTop, chartWidth, chartHeight),
    chart(style.label(texts.humidity), '%', humidity, isWide ? 32 + chartWidth : 12, isWide ? chartsTop : chartsTop + chartHeight + GAP, chartWidth, chartHeight),
  ];
}

export function forecastBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  const dayMs = 24 * 60 * 60 * 1000;
  const days = (state.weather.days ?? []).filter(({ start }) => start + dayMs > state.now.getTime()).slice(0, 5);
  const top = GAP + TITLE_HEIGHT;
  const rowHeight = (height - top) / 5;
  const smallIcon = (name: 'sun' | 'moon', x: number, y: number, size: number) =>
    `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(size / 130).toFixed(3)})">${weatherIcon(name)}</g>`;
  const iconScale = Math.min(1, (rowHeight - 8) / 130);

  const rows = Array.from({ length: 5 }, (_, index) => {
    const day = days[index];
    if (!day) return '';
    const middle = rowHeight / 2;
    const { weekday, date } = clockParts(new Date(day.start + dayMs / 2), state.timeZone, texts);
    const temperatureX = width * 0.76;
    const line = index ? `<line x1="12" y1="0" x2="${width - 12}" y2="0" stroke="#000" stroke-width="2"/>` : '';
    return translate(0, top + index * rowHeight, line
      + text(style.label(index ? weekday.toUpperCase() : texts.today), 16, middle - 2, 28)
      + text(date.slice(0, 6), 16, middle + 26, 20)
      + `<g transform="translate(${(width * 0.42 - 65 * iconScale).toFixed(1)} ${(middle - 65 * iconScale).toFixed(1)}) scale(${iconScale.toFixed(3)})">${weatherIcon(day.condition)}</g>`
      // The highest temperature is that of the day, the lowest that of the night.
      + smallIcon('sun', temperatureX - 138, middle - 40, 40)
      + smallIcon('moon', temperatureX - 135, middle + 9, 34)
      + style.number(format(day.max), '°', temperatureX, middle - 42, 44)
      + style.number(format(day.min), '°', temperatureX, middle + 14, 26)
      + text(isNumber(day.rainChance) ? `${format(day.rainChance)}%` : '--', width - 16, middle - 4, 26, 'end')
      + text(`${format(day.rain, 1, texts.decimalSeparator)} mm`, width - 16, middle + 26, 20, 'end'));
  });
  return [translate(0, GAP, titleBar(texts.forecast, state, width, texts, style)), ...rows];
}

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
