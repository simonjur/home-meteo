import { SOURCE_SITES } from './sources.ts';
import type { Texts } from './types.ts';

export const cs: Texts = {
  locale: 'cs-CZ',
  decimalSeparator: ',',
  time: 'ČAS',
  in: 'UVNITŘ',
  out: 'VENKU',
  humidity: 'VLHKOST',
  temperature: 'TEPLOTA',
  temperatureShort: 'TEPLOTA',
  now: 'NYNÍ',
  pressure: 'TLAK',
  history: 'HISTORIE',
  forecast: 'PŘEDPOVĚĎ',
  today: 'DNES',
  localRadar: 'Radar: Okolí',
  countryRadar: 'Radar: Celé Česko',
  inAnHour: 'ZA HODINU',
  rain: ['SLABÝ', 'STŘEDNÍ', 'SILNÝ', 'BOUŘKA'],
  sources: { ...SOURCE_SITES, sensor: 'ČIDLO', none: 'BEZ DAT' },
};
