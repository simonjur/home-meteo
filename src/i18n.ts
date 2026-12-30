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
  sources: Record<Source, string>;
}

export type Source = 'sensor' | 'online' | 'demo' | 'none';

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
  sources: { sensor: 'SENSOR', online: 'ONLINE', demo: 'DEMO', none: 'NO DATA' },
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
  sources: { sensor: 'ČIDLO', online: 'ONLINE', demo: 'DEMO', none: 'BEZ DAT' },
};

export const TEXTS = { en, cs };
export type Language = keyof typeof TEXTS;

// Accepts codes and names. Linux may set LANGUAGE to a list such as "cs_CZ:cs", so only
// the beginning counts. Anything else means English.
export function parseLanguage(value: string | undefined): Language {
  return /^(cs|cz)/i.test((value ?? '').trim()) ? 'cs' : 'en';
}
