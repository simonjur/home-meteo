import { clockParts } from '../i18n/index.ts';
import { weatherIcon } from '../icons.ts';
import { format, isNumber, text, translate } from '../svg.ts';
import { GAP, TITLE_HEIGHT, titleBar } from './titleBar.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles/types.ts';
import type { ScreenState } from '../types/display.ts';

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
  return [translate(0, GAP, titleBar(style.label(texts.forecast), state, width, texts, style)), ...rows];
}
