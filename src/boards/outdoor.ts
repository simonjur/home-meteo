import { box, format, text, translate } from '../svg.ts';
import { lineChart } from './chart.ts';
import { GAP, TITLE_HEIGHT, titleBar } from './titleBar.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles/types.ts';
import type { ScreenState } from '../types/display.ts';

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

  // The unit of pressure is in the title, next to the values it would not fit.
  const charts: [title: string, unit: string, values: (number | null)[]][] = [
    [style.label(texts.temperature), '°', outdoorHistory?.temperature ?? []],
    [style.label(texts.humidity), '%', outdoorHistory?.humidity ?? []],
    [`${style.label(texts.pressure)} (hPa)`, '', weather.history ?? []],
  ];
  const chartWidth = isWide ? (width - 24 - 20 * (charts.length - 1)) / charts.length : width - 24;
  const chartHeight = isWide ? available : (available - GAP * (charts.length - 1)) / charts.length;
  return [
    translate(0, GAP, titleBar(style.label(`${texts.out}: ${texts.sources[outdoorSource]}`), state, width, texts, style)),
    translate(0, climateTop, style.climate(texts, texts.out, outdoor, outdoor, 0)),
    extremes,
    ...charts.map(([title, unit, values], index) => {
      const x = isWide ? 12 + index * (chartWidth + 20) : 12;
      const y = isWide ? chartsTop : chartsTop + index * (chartHeight + GAP);
      return text(title, x, y + 16, 18) + lineChart(unit, values, x, y + 28, chartWidth, chartHeight - 28);
    }),
  ];
}
