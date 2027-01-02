import { clockParts } from '../i18n/index.ts';
import { fitValue, icon, label, rect, split, value, valueWidth } from '../draw.ts';
import { format, isNumber } from '../numbers.ts';
import { clockPage, gapOf, panels } from './panels.ts';
import type { Panel } from './panels.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles.ts';
import type { ScreenState } from '../types/display.ts';
import type { Condition } from '../types/weather.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

interface DayTexts {
  name: string;
  date: string;
  condition: Condition | null;
  max: string;
  min: string;
  rainChance: string;
  rain: string;
}

// Lowest temperature, which is that of the night, with a small moon above or before it.
function nightValue(
  style: Style,
  min: string,
  unit: string,
  right: number,
  baseline: number,
  height: number,
  max: number,
  moon: { size: number; isAbove: boolean },
  isDark = false,
): string {
  const digits = fitValue(style, min, unit, height, max);
  const width = (valueWidth(style, min, unit).total * digits) / style.capHeight;
  const { size, isAbove } = moon; // of the icon; the moon itself fills two thirds of it
  const [x, y] = isAbove
    ? [right - width / 2, baseline - digits - size * 0.45]
    : [right - width - size * 0.45, baseline - digits / 2];
  return (
    icon(style, 'moon', x - size / 2, y - size / 2, size, isDark)
    + value(style, min, unit, right, baseline, digits, max, { ink: isDark ? '#fff' : '#000', anchor: 'end' })
  );
}

// Wide black tile of today.
function todayTile(style: Style, day: DayTexts, { x, y, width, height, back, isDark }: Panel, texts: Texts): string {
  const ink = '#fff';
  const right = x + width;
  const size = Math.min(height * 0.86, width * 0.27);
  const baseline = y + height * 0.6;
  return (
    back
    + label(style, day.name, x, y + height * 0.28, 36, { ink, isStrong: true, max: width * 0.2 })
    + label(style, day.date, x, y + height * 0.28 + 36, 24, { ink })
    + icon(style, day.condition, x + width * 0.345 - size / 2, y + (height - size) / 2, size, isDark)
    + value(style, day.max, '°C', x + width * 0.79, baseline, height * 0.42, width * 0.3, { ink, anchor: 'end' })
    + nightValue(
      style,
      day.min,
      '°C',
      right,
      baseline,
      height * 0.21,
      width * 0.17,
      { size: height * 0.36, isAbove: true },
      isDark,
    )
    + label(style, `${texts.rain} ${day.rainChance}  ${day.rain}`, right, y + height * 0.87, 26, {
      ink,
      anchor: 'end',
      max: width * 0.5,
    })
  );
}

function dayTile(style: Style, day: DayTexts, { x, y, width, height, back }: Panel): string {
  const right = x + width;
  const size = Math.min(height * 0.5, width * 0.48);
  const middle = y + height * 0.53;
  const digits = Math.min(height * 0.23, width * 0.3);
  return (
    back
    + label(style, day.name, x, y + 42, 32, { isStrong: true })
    + label(style, day.date, right, y + 40, 24, { anchor: 'end', max: width * 0.4 })
    + icon(style, day.condition, x - size * 0.1, middle - size / 2, size)
    + value(style, day.max, '°C', right, middle, digits, width * 0.5, { anchor: 'end' })
    + nightValue(style, day.min, '°C', right, middle + digits * 0.95, digits * 0.6, width * 0.4, {
      size: digits * 0.8,
      isAbove: false,
    })
    + label(style, day.rainChance, x, y + height - 20, 26, { isStrong: true, max: width * 0.4 })
    + label(style, day.rain, right, y + height - 20, 24, { anchor: 'end', max: width * 0.55 })
  );
}

// Right edges of the columns relative to the width of the row.
const COLUMNS = { max: 0.65, min: 0.825, rain: 1 };

function dayRow(style: Style, day: DayTexts, { x, y, width, height }: Panel): string {
  const middle = y + height / 2;
  const size = Math.min(height * 0.95, width * 0.2, 130);
  const unit = style.hasColumnTitles ? '' : '°C';
  const textSize = Math.min(style.labelSize, height * 0.28);
  const maxHeight = Math.min(height * (style.hasColumnTitles ? 0.64 : 0.4), 90);
  const baseline = middle + maxHeight / 2;
  const bottom = middle + textSize * 1.15;
  // Narrow digits are taller and leave no room before the number.
  const moon = style.hasColumnTitles
    ? { size: height * 0.4, isAbove: true }
    : { size: maxHeight * 0.6, isAbove: false };
  return (
    label(style, day.name, x, middle - textSize * 0.08, textSize * 1.65, { isStrong: true, max: width * 0.2 })
    + label(style, day.date, x, bottom, textSize)
    + icon(style, day.condition, x + width * 0.315 - size / 2, middle - size / 2, size)
    + value(style, day.max, unit, x + width * COLUMNS.max, baseline, maxHeight, width * 0.2, { anchor: 'end' })
    + nightValue(style, day.min, unit, x + width * COLUMNS.min, baseline, maxHeight * 0.6, width * 0.125, moon)
    + label(style, day.rainChance, x + width, middle - textSize * 0.08, textSize * 1.3, {
      anchor: 'end',
      isStrong: true,
      max: width * 0.145,
    })
    + label(style, day.rain, x + width, bottom, textSize * 0.85, { anchor: 'end', max: width * 0.15 })
  );
}

export function forecastBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  const { header, area } = clockPage(style, texts.forecast, state, texts, width, height);
  const coming = (state.weather.days ?? []).filter(({ start }) => start + DAY_MS > state.now.getTime());
  const days = Array.from({ length: 5 }, (_, index): DayTexts | undefined => {
    const day = coming[index];
    if (!day) return undefined;
    const { weekday, weekdayShort, date } = clockParts(new Date(day.start + DAY_MS / 2), state.timeZone, texts);
    const dayName = width > 600 && !style.hasTiles ? weekday : weekdayShort;
    return {
      name: index ? dayName : texts.today,
      date,
      condition: day.condition,
      // The highest temperature is that of the day, the lowest that of the night.
      max: format(day.max),
      min: format(day.min),
      rainChance: isNumber(day.rainChance) ? `${format(day.rainChance)}%` : '--',
      rain: `${format(day.rain, 1, texts.decimalSeparator)} mm`,
    };
  });

  if (style.hasTiles) {
    const isWide = width > 600;
    const rows = split(area, 'rows', isWide ? [1, 1.25] : [182, 235, 235], gapOf(style));
    const tiles = [
      ...panels(style, rows[0]!, 'rows', [1], 0),
      ...rows.slice(1).flatMap((row) => panels(style, row, 'columns', isWide ? [1, 1, 1, 1] : [1, 1])),
    ];
    return [
      header,
      ...tiles.map((panel, index) => {
        const day = days[index];
        if (!day) return panel.back;
        return index ? dayTile(style, day, panel) : todayTile(style, day, panel, texts);
      }),
    ];
  }

  const titlesHeight = style.hasColumnTitles ? 35 : 0;
  const titles = style.hasColumnTitles
    ? [
        [`${texts.day} °C`, COLUMNS.max],
        [`${texts.night} °C`, COLUMNS.min],
        [texts.rain, COLUMNS.rain],
      ]
        .map(([title, column]) =>
          label(style, String(title), area.x + area.width * Number(column), area.y + 27, 26, { anchor: 'end' }),
        )
        .join('') + rect({ ...area, y: area.y + titlesHeight - style.lineWidth, height: style.lineWidth }, '#000')
    : '';
  const rows = panels(
    style,
    { ...area, y: area.y + titlesHeight, height: area.height - titlesHeight },
    'rows',
    [1, 1, 1, 1, 1],
  );
  return [
    header + titles,
    ...rows.map((panel, index) => panel.back + (days[index] ? dayRow(style, days[index], panel) : '')),
  ];
}
