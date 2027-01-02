import { cs } from './cs.ts';
import { en } from './en.ts';
import type { ClockParts, Language, Texts } from './types.ts';

export const TEXTS: Record<Language, Texts> = { en, cs };

// Accepts codes and names. Linux may set LANGUAGE to a list such as "cs_CZ:cs", so only
// the beginning counts. Anything else means English.
export function parseLanguage(value: string | undefined): Language {
  return /^(cs|cz)/i.test((value ?? '').trim()) ? 'cs' : 'en';
}

export function clockParts(now: Date, timeZone: string, { locale }: Texts): ClockParts {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
    .formatToParts(now)
    .forEach(({ type, value }) => {
      parts[type] = value;
    });
  const weekday = (length: 'long' | 'short') => {
    const name = new Intl.DateTimeFormat(locale, { timeZone, weekday: length }).format(now);
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
  return {
    time: `${parts.hour}:${parts.minute}`,
    weekday: weekday('long'),
    weekdayShort: weekday('short'),
    date: `${parts.day}.${parts.month}.`,
  };
}
