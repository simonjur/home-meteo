import { SOURCE_SITES } from './sources.ts';
import type { Texts } from './types.ts';

export const cs: Texts = {
  locale: 'cs-CZ',
  decimalSeparator: ',',
  in: 'Uvnitř',
  out: 'Venku',
  humidity: 'Vlhkost',
  temperature: 'Teplota',
  now: 'Nyní',
  pressure: 'Tlak',
  forecast: 'Předpověď',
  today: 'Dnes',
  localRadar: 'Radar: Okolí',
  countryRadar: 'Radar: Celé Česko',
  inAnHour: 'Za hodinu',
  airQuality: 'Kvalita ovzduší',
  nightMode: 'Noční režim',
  updated: ['obnoveno před ', ' min'],
  rainLevels: ['Slabý', 'Střední', 'Silný', 'Bouřka'],
  day: 'Den',
  night: 'Noc',
  rain: 'Déšť',
  sources: { ...SOURCE_SITES, sensor: 'čidlo', none: 'Bez dat' },
};
