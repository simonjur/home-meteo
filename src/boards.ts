import { clockParts } from './i18n.ts';
import type { Texts } from './i18n.ts';
import { weatherIcon } from './icons.ts';
import type { ScreenState } from './render.ts';
import type { Style } from './style.ts';
import { box, format, isNumber, text, translate } from './svg.ts';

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
