import { textWidth } from './fonts.ts';
import { weatherIcon } from './icons.ts';
import { format, isNumber } from './numbers.ts';
import type { Style } from './styles.ts';
import type { Maybe } from './types/display.ts';
import type { Condition } from './types/weather.ts';

// Shapes, texts and charts of all styles. They fit into any given size.

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const TILE_COLOR = '#e9e9e9';
const UNIT_SCALE = 0.42;
const UNIT_GAP = 0.015;
const COMMA_SCALE = 0.75; // a full-size comma would reach too far below the digits

const round = (value: number) => Number(value.toFixed(1));

export const rect = ({ x, y, width, height }: Area, fill: string, radius = 0) =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}" rx="${radius}" fill="${fill}"/>`;

export const tile = (area: Area, isDark = false) => rect(area, isDark ? '#000' : TILE_COLOR, 18);

// Splits an area into rows or columns with sizes in the given proportions.
export function split(area: Area, direction: 'rows' | 'columns', shares: number[], gap: number): Area[] {
  const isRows = direction === 'rows';
  const free = (isRows ? area.height : area.width) - gap * (shares.length - 1);
  const sum = shares.reduce((total, share) => total + share, 0);
  let start = isRows ? area.y : area.x;
  return shares.map((share) => {
    const size = (free * share) / sum;
    const part = isRows ? { ...area, y: start, height: size } : { ...area, x: start, width: size };
    start += size + gap;
    return part;
  });
}

interface TextOptions {
  anchor?: 'start' | 'middle' | 'end';
  ink?: string;
  max?: number; // longer texts get smaller
  isStrong?: boolean; // with the weight of values
  note?: string; // smaller text after the label
  outline?: string; // keeps the text readable on a map
}

export function label(
  style: Style,
  content: string,
  x: number,
  y: number,
  size: number,
  options: TextOptions = {},
): string {
  const { anchor = 'start', ink = '#000', max = Infinity, isStrong = false, note = '', outline } = options;
  const weight = isStrong ? style.valueWeight : style.labelWeight;
  const fitted = Math.min(size, (size * max) / textWidth(content, size, style.family, weight));
  const text = (attributes: string) =>
    `<text x="${round(x)}" y="${round(y)}" font-size="${round(fitted)}" font-weight="${weight}" text-anchor="${anchor}" ${attributes}>${content}</text>`;
  return (
    (outline ? text(`fill="${outline}" stroke="${outline}" stroke-width="5" stroke-linejoin="round"`) : '')
    + text(`fill="${ink}"`)
    + (note && label(style, note, x + textWidth(content, fitted, style.family, weight) + 14, y, size * 0.66, { ink }))
  );
}

// Width of a value in multiples of its font size.
export function valueWidth(style: Style, content: string, unit: string): { digits: number; total: number } {
  const digits = [...content].reduce(
    (sum, char) => sum + textWidth(char, char === ',' ? COMMA_SCALE : 1, style.family, style.valueWeight),
    0,
  );
  return {
    digits,
    total: digits + (unit ? UNIT_GAP + textWidth(unit, UNIT_SCALE, style.family, style.labelWeight) : 0),
  };
}

// Height of the digits after they are fitted into the given width.
export const fitValue = (style: Style, content: string, unit: string, height: number, max: number) =>
  Math.max(1, Math.min(height, (max / valueWidth(style, content, unit).total) * style.capHeight));

// Large number with a small raised unit. The height is that of the digits.
export function value(
  style: Style,
  content: string,
  unit: string,
  x: number,
  baseline: number,
  height: number,
  max: number,
  options: TextOptions = {},
): string {
  const { anchor = 'start', ink = '#000' } = options;
  const size = fitValue(style, content, unit, height, max) / style.capHeight;
  const width = valueWidth(style, content, unit);
  const left = x - width.total * size * { start: 0, middle: 0.5, end: 1 }[anchor];
  const digits = content.replace(',', `<tspan font-size="${round(size * COMMA_SCALE)}">,</tspan>`);
  return (
    `<text x="${round(left)}" y="${round(baseline)}" font-size="${round(size)}" font-weight="${style.valueWeight}" fill="${ink}">${digits}</text>`
    + (unit
      && label(
        style,
        unit,
        left + (width.digits + UNIT_GAP) * size,
        baseline - size * (1 - UNIT_SCALE) * style.capHeight,
        size * UNIT_SCALE,
        { ink },
      ))
  );
}

export function icon(
  style: Style,
  condition: Maybe<Condition>,
  x: number,
  y: number,
  size: number,
  isDark = false,
): string {
  const ink = isDark ? '#fff' : '#000';
  const surface = style.hasTiles ? TILE_COLOR : '#fff';
  const paper = isDark ? '#000' : surface;
  return (
    `<g transform="translate(${round(x)} ${round(y)}) scale(${(size / 130).toFixed(3)})">`
    + (condition
      ? weatherIcon(condition, { ink, paper, isSolid: style.hasSolidIcons })
      : label(style, '--', 65, 78, 40, { anchor: 'middle', ink }))
    + '</g>'
  );
}

interface ChartOptions {
  unit: string;
  decimals: number;
  separator: string;
  now: string;
  hasTexts?: boolean;
}

// Line of the last 24 hours. Only the highest and the lowest value have a label.
export function chart(
  style: Style,
  values: (number | null)[],
  area: Area,
  { unit, decimals, separator, now, hasTexts = true }: ChartOptions,
): string {
  const { x, y, width, height } = area;
  const known = values.filter(isNumber);
  if (!known.length) return label(style, '--', x + width / 2, y + height / 2 + 12, 36, { anchor: 'middle' });

  const size = Math.min(style.labelSize * 0.85, height * 0.13, width * 0.1);
  const line = Math.max(4, Math.min(7, height * 0.035));
  const top = y + (hasTexts ? size + 12 : line * 1.5);
  const axis = y + height - size - 6;
  const bottom = hasTexts ? axis - size - 14 : y + height - line * 1.5;
  const [low, high] = [Math.min(...known), Math.max(...known)];
  const range = Math.max(2, high - low); // so that tiny changes do not look like a storm
  const middle = (low + high) / 2;
  const toX = (index: number) => x + line + (index / Math.max(1, values.length - 1)) * (width - 2 * line);
  const toY = (number: number) => (top + bottom) / 2 - ((number - middle) / range) * (bottom - top);

  let path = '';
  let isDrawing = false;
  values.forEach((number, index) => {
    if (isNumber(number)) {
      const point = `${round(toX(index))} ${round(toY(number))}`;
      path += isDrawing ? `L${point}` : `M${point}h0.1`; // the short line shows a value without neighbours as a dot
    }
    isDrawing = isNumber(number);
  });

  const mark = (number: number, dy: number) => {
    const pointX = toX(values.lastIndexOf(number));
    const content = format(number, decimals, separator) + unit;
    const half = textWidth(content, size, style.family, style.labelWeight) / 2;
    return (
      `<circle cx="${round(pointX)}" cy="${round(toY(number))}" r="${round(line * 1.3)}"/>`
      + (hasTexts
        ? label(style, content, Math.min(x + width - half, Math.max(x + half, pointX)), toY(number) + dy, size, {
            anchor: 'middle',
          })
        : '')
    );
  };
  return (
    `<path d="${path}" fill="none" stroke="#000" stroke-width="${round(line)}" stroke-linejoin="round" stroke-linecap="round"/>`
    + mark(high, -12)
    + (low < high ? mark(low, size + 7) : '')
    + (hasTexts
      ? rect({ x, y: axis, width, height: 2 }, '#000')
        + label(style, '-24h', x, axis + size + 4, size)
        + label(style, '-12h', x + width / 2, axis + size + 4, size, { anchor: 'middle' })
        + label(style, now, x + width, axis + size + 4, size, { anchor: 'end' })
      : '')
  );
}
