import { box, format, isNumber, text, translate } from '../svg.ts';
import { GAP, TITLE_HEIGHT, titleBar } from './titleBar.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles/types.ts';
import type { ScreenState } from '../types/display.ts';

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
