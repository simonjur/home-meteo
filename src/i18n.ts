import type { ClockParts } from './style.ts';

// Texts shown on the display. They are in capitals; each style adjusts the case.
export interface Texts {
  locale: string; // for the name of the weekday
  decimalSeparator: string;
  time: string;
  in: string;
  out: string;
  humidity: string;
  temperature: string;
  temperatureShort: string;
  now: string;
  pressure: string;
  history: string;
  forecast: string;
  today: string;
  radar: string;
  inAnHour: string;
  rain: [string, string, string, string]; // light to storm
  sources: Record<Source, string>;
}

// Prometheus holds the values of the agdata weather station.
const SOURCE_SITES = { prometheus: 'agdatasmart.com', online: 'open-meteo.com' };

export type Source = 'prometheus' | 'sensor' | 'online' | 'demo' | 'none';

const en: Texts = {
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

const cs: Texts = {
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
  radar: 'RADAR',
  inAnHour: 'ZA HODINU',
  rain: ['SLABÝ', 'STŘEDNÍ', 'SILNÝ', 'BOUŘKA'],
  sources: { ...SOURCE_SITES, sensor: 'ČIDLO', demo: 'DEMO', none: 'BEZ DAT' },
};

export const TEXTS = { en, cs };
export type Language = keyof typeof TEXTS;

// Accepts codes and names. Linux may set LANGUAGE to a list such as "cs_CZ:cs", so only
// the beginning counts. Anything else means English.
export function parseLanguage(value: string | undefined): Language {
  return /^(cs|cz)/i.test((value ?? '').trim()) ? 'cs' : 'en';
}

export function clockParts(now: Date, timeZone: string, { locale }: Texts): ClockParts {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', day: '2-digit', month: '2-digit',
    year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).formatToParts(now).forEach(({ type, value }) => { parts[type] = value; });
  const weekday = (length: 'long' | 'short') =>
    new Intl.DateTimeFormat(locale, { timeZone, weekday: length }).format(now);
  return {
    time: `${parts.hour}:${parts.minute}`,
    weekday: weekday('long'),
    weekdayShort: weekday('short'),
    date: `${parts.day}.${parts.month}.${parts.year}`,
  };
}
