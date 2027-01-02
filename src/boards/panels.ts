import { clockParts } from '../i18n/index.ts';
import { chart, fitValue, icon, label, rect, split, tile, value } from '../draw.ts';
import { textWidth } from '../fonts.ts';
import type { Area } from '../draw.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles.ts';
import type { ScreenState } from '../types/display.ts';

// Parts that several boards share: the title, the areas below it and a value with its chart.

export interface Page {
  header: string;
  area: Area; // free space below the header
}

export const gapOf = (style: Style) => (style.hasTiles ? 12 : 24);

interface AgePlace {
  x: number; // left, middle or right side, depending on the anchor
  middle: number;
  size: number;
  anchor: 'start' | 'middle' | 'end';
  max?: number; // longer texts get smaller
  hasName?: boolean; // also says that this is the night mode
  isDark?: boolean;
}

// Moon and the minutes since the last update. The page counts them in the element with the class
// "age" by itself, and the Kindle script replaces only the data-area.
export function ageNote(
  style: Style,
  age: number,
  texts: Texts,
  { x, middle, anchor, max = Infinity, hasName = false, isDark = false, ...place }: AgePlace,
): string {
  const before = (hasName ? `${texts.nightMode}, ` : '') + texts.updated[0];
  const after = texts.updated[1];
  const moon = 1.3; // width in multiples of the font size
  const widest = moon + textWidth(`${before}00${after}`, 1, style.family, style.valueWeight);
  const size = Math.min(place.size, max / widest);
  const width = widest * size;
  const left = x - { start: 0, middle: width / 2, end: width }[anchor];
  const isEnd = anchor === 'end';
  const area = [left - 2, middle - size * 0.65, width + 4, size * 1.3].map((number) => number.toFixed(1)).join(' ');
  return (
    `<g data-area="${area}">${icon(style, 'moon', left - size * 0.25, middle - size * 0.75, size * 1.5, isDark)}`
    + `${label(
      style,
      `${before}<tspan class="age">${age}</tspan>${after}`,
      isEnd ? x : left + moon * size,
      middle + (size * style.capHeight) / 2,
      size,
      { isStrong: true, ink: isDark ? '#fff' : '#000', anchor: isEnd ? 'end' : 'start' },
    )}</g>`
  );
}

// A note is a small text after the title. In night mode the age of the data is below the text on the right.
export function page(
  style: Style,
  title: string,
  right: string,
  width: number,
  height: number,
  note = '',
  night?: { age: number; texts: Texts },
): Page {
  const { top, baseline, size, back, ink, side } = {
    tile: {
      top: 82,
      baseline: 52,
      size: 30,
      back: tile({ x: 12, y: 12, width: width - 24, height: 58 }),
      ink: '#000',
      side: 30,
    },
    bar: {
      top: 64,
      baseline: 44,
      size: 34,
      back: rect({ x: 0, y: 0, width, height: 64 }, '#000'),
      ink: '#fff',
      side: 20,
    },
    line: {
      top: 67,
      baseline: 46,
      size: 46,
      back: rect({ x: 20, y: 60, width: width - 40, height: 7 }, '#000'),
      ink: '#000',
      side: 20,
    },
  }[style.title];
  const margin = style.hasTiles ? 12 : 20;
  const nightClock = ({ age, texts }: { age: number; texts: Texts }) => {
    const [clockSize, ageSize, gap] = [size * 0.72, style.labelSize * 0.62, 8];
    const [clockHeight, ageHeight] = [clockSize * style.capHeight, ageSize * style.capHeight];
    const start = baseline - (size * style.capHeight + clockHeight + gap + ageHeight) / 2; // centered like the title
    return (
      label(style, right, width - side, start + clockHeight, clockSize, { ink, isStrong: true, anchor: 'end' })
      + ageNote(style, age, texts, {
        x: width - side,
        middle: start + clockHeight + gap + ageHeight / 2,
        size: ageSize,
        anchor: 'end',
        isDark: ink === '#fff',
      })
    );
  };
  return {
    header:
      back
      + label(style, title, side, baseline, size, { ink, isStrong: true, note })
      + (night
        ? nightClock(night)
        : label(style, right, width - side, baseline, size, { ink, isStrong: true, anchor: 'end' })),
    area: { x: margin, y: top, width: width - 2 * margin, height: height - top },
  };
}

export interface Panel extends Area {
  back: string; // the tile, or the line that separates the panel from the previous one
  isDark: boolean;
}

// Splits an area into tiles or into parts with lines between them.
export function panels(
  style: Style,
  area: Area,
  direction: 'rows' | 'columns',
  shares: number[],
  darkIndex = -1,
): Panel[] {
  const isRows = direction === 'rows';
  const gap = style.hasTiles || !isRows ? gapOf(style) : style.lineWidth;
  return split(area, direction, shares, gap).map((part, index) => {
    if (style.hasTiles) {
      const isDark = index === darkIndex;
      return {
        x: part.x + 18,
        y: part.y,
        width: part.width - 36,
        height: part.height,
        back: tile(part, isDark),
        isDark,
      };
    }
    const line = isRows
      ? { ...part, y: part.y - gap, height: style.lineWidth }
      : { ...part, x: part.x - (gap + style.lineWidth) / 2, width: style.lineWidth };
    return { ...part, back: index ? rect(line, '#000') : '', isDark: false };
  });
}

// Baseline of the label at the top of a panel.
export const labelBaseline = (style: Style, { y }: Area) => y + 14 + style.labelSize * style.capHeight;

export interface Metric {
  name: string;
  content: string;
  unit: string;
  decimals: number;
  history: (number | null)[];
}

// Value with its chart on the right, or below in a narrow area.
export function metric(
  style: Style,
  { name, content, unit, decimals, history }: Metric,
  area: Area,
  texts: Texts,
): string {
  const { x, y, width, height } = area;
  const isNarrow = width < height * 1.5;
  const top = labelBaseline(style, area);
  const valueWidth = isNarrow ? width : width * 0.37;
  const space = isNarrow ? height * 0.35 : y + height - top;
  const digits = fitValue(style, content, unit, space * (isNarrow ? 0.72 : 0.62), valueWidth);
  const baseline = top + (space + digits) / 2 - (isNarrow ? 0 : space * 0.06);
  const chartArea = isNarrow
    ? { x, y: top + space + 8, width, height: y + height - top - space - 20 }
    : { x: x + width * 0.42, y: y + 8, width: width * 0.58, height: height - 18 };
  return (
    label(style, name, x, top, style.labelSize, { max: valueWidth })
    + value(style, content, unit, x, baseline, digits, valueWidth)
    + chart(style, history, chartArea, {
      unit,
      decimals,
      separator: texts.decimalSeparator,
      now: texts.now.toLowerCase(),
    })
  );
}

// Page with the clock on the right side of the title.
export function clockPage(
  style: Style,
  title: string,
  { now, timeZone, age }: ScreenState,
  texts: Texts,
  width: number,
  height: number,
  note = '',
): Page {
  const { time, weekdayShort } = clockParts(now, timeZone, texts);
  return page(
    style,
    title,
    style.hasTiles ? `${weekdayShort} ${time}` : time,
    width,
    height,
    note,
    age === undefined ? undefined : { age, texts },
  );
}
