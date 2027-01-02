import { fitValue, label, rect, split, value } from '../draw.ts';
import { clockParts } from '../i18n/index.ts';
import { format, isNumber } from '../numbers.ts';
import { DUST_POINTS, DUST_STEP, dustEnd } from '../prometheus.ts';
import { clockPage, gapOf, labelBaseline, panels } from './panels.ts';
import type { Area } from '../draw.ts';
import type { Panel } from './panels.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles.ts';
import type { ScreenState } from '../types/display.ts';
import type { Dust, DustName } from '../types/prometheus.ts';

const NAMES: [DustName, string][] = [
  ['pm1', 'PM1'],
  ['pm25', 'PM2.5'],
  ['pm10', 'PM10'],
];
const LIMITS = [15, 25]; // of PM2.5 in µg/m³: up to the first is good, above the second is bad
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// 0 is good, 2 is bad.
export function airLevel(pm25: number): number {
  const rounded = Number(pm25.toFixed(1)); // as the limits have one decimal: 15.1 is moderate
  return LIMITS.filter((limit) => rounded > limit).length;
}

// Whole numbers, which most sensors give, without decimals
const show = (dust: Dust, texts: Texts) =>
  format(dust.value, Number.isInteger(dust.value) ? 0 : 1, texts.decimalSeparator);

// Mouths for a face with a radius of 50 around 0 0
const MOUTHS = [
  '<path d="M-25 12Q0 42 25 12"/>', // smiling
  '<path d="M-22 20H22"/>', // neither happy nor sad
  '<path d="M-22 30Q0 6 22 30"/>', // crying, with a tear below the left eye
];
const TEAR = '<path d="M-27 0C-36 13 -36 23 -27 23S-18 13 -27 0Z"';

function face(level: number, x: number, y: number, size: number, ink: string): string {
  return (
    `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(size / 108).toFixed(3)})" fill="none" stroke="${ink}" stroke-width="8" stroke-linecap="round">`
    + `<circle r="50"/><g fill="${ink}" stroke="none"><circle cx="-18" cy="-13" r="7"/><circle cx="18" cy="-13" r="7"/></g>${MOUTHS[level]}`
    + `${level === 2 ? `${TEAR} fill="${ink}" stroke="none"/>` : ''}</g>`
  );
}

const faceSize = (panel: Panel) => Math.min(panel.height * 0.5, panel.width * 0.4);

function valuePanel(
  style: Style,
  name: string,
  dust: Dust,
  digits: number,
  hasFace: boolean,
  panel: Panel,
  texts: Texts,
): string {
  const { x, y, width, height, back, isDark } = panel;
  const ink = isDark ? '#fff' : '#000';
  const top = labelBaseline(style, panel);
  const middle = (top + y + height) / 2;
  const size = faceSize(panel);
  return (
    back
    + label(style, name, x, top, style.labelSize, { ink })
    + value(style, show(dust, texts), '', x - 3, middle + digits / 2, digits, width, { ink })
    + (hasFace && isNumber(dust.value) ? face(airLevel(dust.value), x + width - size / 2, middle, size, ink) : '')
  );
}

// Midnights before the given time, latest first.
function midnights(before: number, count: number, state: ScreenState, texts: Texts): number[] {
  const result: number[] = [];
  let time = before - 1;
  while (result.length < count) {
    const [hours, minutes] = clockParts(new Date(time), state.timeZone, texts).time.split(':').map(Number);
    const midnight = Math.floor(time / 60000) * 60000 - hours! * HOUR_MS - minutes! * 60000;
    result.push(midnight);
    time = midnight - DAY_MS / 2;
  }
  return result;
}

// Bars of the last 7 days. All charts have the same scale, so that they can be compared.
function barChart(
  style: Style,
  name: string,
  { history }: Dust,
  scale: number,
  limits: number[],
  area: Area,
  state: ScreenState,
  texts: Texts,
): string {
  const { x, y, height } = area;
  const size = Math.min(style.labelSize * 0.8, height * 0.17);
  const top = y + size + 12;
  const title = label(style, name, x, top, size * 1.1, { isStrong: true });
  const known = history.filter(isNumber);
  if (!known.length)
    return title + label(style, '--', x + area.width / 2, y + height / 2 + 12, 36, { anchor: 'middle' });

  const width = area.width - size * 1.4; // the limits have their numbers on the right
  const axis = y + height - size - 10;
  const plotTop = top + 10;
  const toY = (number: number) => axis - (number / scale) * (axis - plotTop);
  const step = width / DUST_POINTS;
  const bars = history.map((number, index) => {
    if (!isNumber(number)) return '';
    const barTop = Math.min(toY(number), axis - 1.5);
    return rect({ x: x + (index + 0.15) * step, y: barTop, width: step * 0.7, height: axis - barTop }, '#000');
  });

  const end = dustEnd(state.now.getTime());
  const start = end - DUST_POINTS * DUST_STEP * 1000;
  const toX = (time: number) => x + ((time - start) / (end - start)) * width;
  const days = midnights(end, 8, state, texts).map((midnight) => {
    const [from, to] = [Math.max(midnight, start), Math.min(midnight + DAY_MS, end)];
    const { weekdayShort } = clockParts(new Date(midnight + DAY_MS / 2), state.timeZone, texts);
    return (
      (midnight > start ? rect({ x: toX(midnight) - 1, y: axis, width: 2, height: 8 }, '#000') : '')
      + (to - from > DAY_MS / 2
        ? label(style, weekdayShort, toX((from + to) / 2), axis + size + 3, size, { anchor: 'middle' })
        : '')
    );
  });
  const isRoomy = toY(LIMITS[0]!) - toY(LIMITS[1]!) > size * 0.8; // else the numbers would overlap, and only the last one is shown
  const lines = limits
    .filter((limit) => limit <= scale)
    .map(
      (limit, index, { length }) =>
        `<path d="M${x.toFixed(1)} ${toY(limit).toFixed(1)}h${width.toFixed(1)}" stroke="#000" stroke-width="2" stroke-dasharray="3 5"/>`
        + (isRoomy || index === length - 1
          ? label(style, String(limit), x + area.width, toY(limit) + size * 0.3, size * 0.85, { anchor: 'end' })
          : ''),
    );
  return (
    title
    + label(style, `max ${format(Math.max(...known), 0)}`, x + width, top, size, { anchor: 'end' })
    + lines.join('')
    + bars.join('')
    + rect({ x, y: axis, width, height: 2 }, '#000')
    + days.join('')
  );
}

export function airBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  const none: Dust = { value: undefined, history: [] };
  const air = NAMES.map(([key]) => state.air?.[key] ?? none);
  const { header, area } = clockPage(style, texts.airQuality, state, texts, width, height, 'µg/m³');
  // In portrait the values are above the charts, in landscape each one is next to its chart.
  const isWide = width > 600;
  const [valueArea, chartArea] = split(area, isWide ? 'columns' : 'rows', isWide ? [1, 2.4] : [1, 2.7], gapOf(style));
  const valuePanels = panels(style, valueArea!, isWide ? 'rows' : 'columns', isWide ? [1, 1, 1] : [1, 1.7, 1], 1);
  const chartPanels = panels(style, chartArea!, 'rows', [1, 1, 1]);
  const digits = Math.min(
    ...air.map((dust, index) => {
      const panel = valuePanels[index]!;
      return fitValue(
        style,
        show(dust, texts),
        '',
        (panel.height - style.labelSize - 32) * 0.7,
        panel.width - (index === 1 ? faceSize(panel) + 12 : 0),
      );
    }),
  );
  const scale = Math.max(LIMITS[0]!, ...air.flatMap(({ history }) => history.filter(isNumber)));
  const line =
    style.hasTiles || isWide
      ? ''
      : rect({ ...chartArea!, y: chartArea!.y - gapOf(style) / 2, height: style.lineWidth }, '#000');
  return [
    header + line,
    ...air.map((dust, index) =>
      valuePanel(style, NAMES[index]![1], dust, digits, index === 1, valuePanels[index]!, texts),
    ),
    ...air.map(
      (dust, index) =>
        chartPanels[index]!.back
        + barChart(
          style,
          isWide ? '' : NAMES[index]![1],
          dust,
          scale,
          index === 1 ? LIMITS : [],
          chartPanels[index]!,
          state,
          texts,
        ),
    ),
  ];
}
