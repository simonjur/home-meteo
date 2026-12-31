import type { ClockParts } from '../styles/index.ts';
import { cs } from './cs.ts';
import { en } from './en.ts';
import type { Texts } from './texts.ts';

export type { Source, Texts } from './texts.ts';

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
