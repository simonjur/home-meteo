import { SOURCE_SITES } from './texts.ts';
import type { Texts } from './texts.ts';

export const en: Texts = {
  locale: 'en-GB',
  decimalSeparator: '.',
  time: 'TIME',
  in: 'IN',
  out: 'OUT',
  humidity: 'HUMIDITY',
  temperature: 'TEMPERATURE',
  temperatureShort: 'TEMP',
  now: 'NOW',
  pressure: 'PRESSURE',
  history: 'HISTORY',
  forecast: 'FORECAST',
  today: 'TODAY',
  radar: 'RADAR',
  inAnHour: 'IN 1 HOUR',
  rain: ['LIGHT', 'MODERATE', 'HEAVY', 'STORM'],
  sources: { ...SOURCE_SITES, sensor: 'SENSOR', demo: 'DEMO', none: 'NO DATA' },
};
