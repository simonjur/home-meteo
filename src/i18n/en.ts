import { SOURCE_SITES } from './sources.ts';
import type { Texts } from './types.ts';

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
  localRadar: 'Radar: Local',
  countryRadar: 'Radar: Czechia',
  inAnHour: 'IN 1 HOUR',
  rain: ['LIGHT', 'MODERATE', 'HEAVY', 'STORM'],
  sources: { ...SOURCE_SITES, sensor: 'SENSOR', none: 'NO DATA' },
};
