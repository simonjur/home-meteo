import { format } from '../numbers.ts';
import { clockPage, metric, panels } from './panels.ts';
import type { Metric } from './panels.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles.ts';
import type { ScreenState } from '../types/display.ts';

export function outdoorBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  const { outdoor, weather, outdoorHistory, outdoorSource } = state;
  const { header, area } = clockPage(style, texts.out, state, texts, width, height, texts.sources[outdoorSource]);
  const metrics: Metric[] = [
    {
      name: texts.temperature,
      content: format(outdoor.temperature, 1, texts.decimalSeparator),
      unit: '°C',
      decimals: 1,
      history: outdoorHistory?.temperature ?? [],
    },
    {
      name: texts.humidity,
      content: format(outdoor.humidity),
      unit: '%',
      decimals: 0,
      history: outdoorHistory?.humidity ?? [],
    },
    {
      name: `${texts.pressure} (hPa)`,
      content: format(weather.pressure),
      unit: '',
      decimals: 0,
      history: weather.history ?? [],
    },
  ];
  return [
    header,
    ...panels(style, area, width > 600 ? 'columns' : 'rows', [1, 1, 1]).map(
      (panel, index) => panel.back + metric(style, metrics[index]!, panel, texts),
    ),
  ];
}
