import { expect, test } from 'vitest';
import { minutesToUpdate, parseNight } from '../src/night.ts';

const night = { start: 22 * 60, end: 6 * 60, interval: 10 };
const at = (time: string, settings: typeof night | undefined = night, timeZone = 'UTC') =>
  minutesToUpdate(settings, new Date(`2026-12-30T${time}Z`), timeZone);

test.each([undefined, '', 'off', '0', 'false', 'no', 'onx'])('night mode is off with NIGHT_MODE=%s', (mode) => {
  expect(parseNight({ mode, start: 'x', interval: 'x' })).toBeUndefined();
});

test.each(['on', 'ON', '1', 'true', 'yes'])('night mode is on with NIGHT_MODE=%s', (mode) => {
  expect(parseNight({ mode })).toEqual(night);
  expect(parseNight({ mode, start: '', end: '', interval: '' })).toEqual(night);
});

test('reads the times and the interval', () => {
  expect(parseNight({ mode: 'on', start: '23:59', end: '00:05', interval: '60' })).toEqual({
    start: 1439,
    end: 5,
    interval: 60,
  });
  expect(parseNight({ mode: 'on', interval: '1' })?.interval).toBe(1);
});

test.each(['24:00', '22:60', '22', '122:00', '22:000', 'x'])('rejects the time %s', (time) => {
  expect(() => parseNight({ mode: 'on', start: time })).toThrow(
    `NIGHT_START must be a time such as 22:00, not "${time}"`,
  );
  expect(() => parseNight({ mode: 'on', end: time })).toThrow('NIGHT_END');
});

test.each(['0', '61', '2.5', '-1', 'x'])('rejects the interval %s', (interval) => {
  expect(() => parseNight({ mode: 'on', interval })).toThrow(
    `NIGHT_INTERVAL must be 1 to 60 minutes, not "${interval}"`,
  );
});

test.each([
  ['21:59:59', undefined],
  ['22:00:00', 10],
  ['23:59:00', 10],
  ['00:00:00', 10],
  ['05:50:00', 10],
  ['05:53:00', 7],
  ['05:59:59', 1],
  ['06:00:00', undefined],
  ['12:00:00', undefined],
])('at %s the next update is in %s minutes', (time, minutes) => {
  expect(at(time)).toBe(minutes);
});

test('uses the local time, also for a night within one day, and can last all day', () => {
  expect(at('21:00:00', night, 'Europe/Prague')).toBe(10);
  expect(at('05:00:00', night, 'Europe/Prague')).toBeUndefined();
  expect(at('02:00:00', { start: 60, end: 300, interval: 10 })).toBe(10);
  expect(at('00:59:00', { start: 60, end: 300, interval: 10 })).toBeUndefined();
  expect(at('12:00:00', { start: 60, end: 60, interval: 10 })).toBe(10);
  expect(minutesToUpdate(undefined, new Date(), 'UTC')).toBeUndefined();
});
