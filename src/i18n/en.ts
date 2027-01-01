import { SOURCE_SITES } from './sources.ts';
import type { Texts } from './types.ts';

export const en: Texts = {
  locale: 'en-GB',
  decimalSeparator: '.',
  in: 'Inside',
  out: 'Outside',
  humidity: 'Humidity',
  temperature: 'Temperature',
  now: 'Now',
  pressure: 'Pressure',
  forecast: 'Forecast',
  today: 'Today',
  localRadar: 'Radar: Local',
  countryRadar: 'Radar: Czechia',
  inAnHour: 'In 1 hour',
  airQuality: 'Air quality',
  nightMode: 'Night mode',
  updated: ['updated ', ' min ago'],
  rainLevels: ['Light', 'Moderate', 'Heavy', 'Storm'],
  day: 'Day',
  night: 'Night',
  rain: 'Rain',
  sources: { ...SOURCE_SITES, sensor: 'sensor', none: 'No data' },
};
