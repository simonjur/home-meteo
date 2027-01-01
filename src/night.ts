import { clockParts, TEXTS } from './i18n/index.ts';

// In night mode the display loads new data only every few minutes. Times are minutes of the local day.
export interface Night {
  start: number;
  end: number;
  interval: number; // minutes between updates
}

interface NightSettings {
  mode?: string | undefined;
  start?: string | undefined;
  end?: string | undefined;
  interval?: string | undefined;
}

const DAY = 24 * 60;

function parseTime(name: string, value: string): number {
  const [, hours, minutes] = /^(\d{1,2}):(\d{2})$/.exec(value) ?? [];
  if (!hours || Number(hours) > 23 || Number(minutes) > 59) throw new Error(`${name} must be a time such as 22:00, not "${value}"`);
  return Number(hours) * 60 + Number(minutes);
}

// Returns undefined if night mode is off.
export function parseNight({ mode, start, end, interval }: NightSettings): Night | undefined {
  const isOn = /^(on|1|true|yes)$/i.test(mode ?? '');
  if (!isOn) return undefined;
  const minutes = Number(interval || 10);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) throw new Error(`NIGHT_INTERVAL must be 1 to 60 minutes, not "${interval}"`);
  return { start: parseTime('NIGHT_START', start || '22:00'), end: parseTime('NIGHT_END', end || '6:00'), interval: minutes };
}

// Minutes until the next update, at most until the end of the night. Undefined during the day.
export function minutesToUpdate(night: Night | undefined, now: Date, timeZone: string): number | undefined {
  if (!night) return undefined;
  const time = parseTime('time', clockParts(now, timeZone, TEXTS.en).time);
  const length = (night.end - night.start + DAY) % DAY || DAY; // the same start and end: always
  const passed = (time - night.start + DAY) % DAY;
  return passed < length ? Math.min(night.interval, length - passed) : undefined;
}
