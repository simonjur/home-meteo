import { expect, test } from 'vitest';
import { weatherIcon } from '../src/icons.ts';
import { format } from '../src/numbers.ts';
import { renderScreen } from '../src/render.ts';
import type { ScreenState } from '../src/types/display.ts';
import type { Condition } from '../src/types/weather.ts';

const NOW = new Date('2026-12-30T12:34:00Z');
const empty: ScreenState = { now: NOW, timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' };
const day = (date: string, condition: Condition | null = 'sun') => ({
  start: Date.parse(date),
  condition,
  min: 1,
  max: 5,
  rain: 0,
  rainChance: 10,
});
const render = (state: ScreenState, board: number, style: 'tiles' | 'poster' | 'timetable' = 'tiles') =>
  renderScreen(state, undefined, { style, rotation: 0, language: 'en', board });

test.each(['tiles', 'poster', 'timetable'] as const)(
  'forecast of the %s style starts today and has five days',
  (style) => {
    const dates = ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'];
    const svg = render({ ...empty, weather: { days: dates.map((date) => day(date)) } }, 3, style);
    expect([...svg.matchAll(/>(\d\d\.\d\d\.)</g)].map((match) => match[1])).toEqual([
      '30.12.',
      '31.12.',
      '01.01.',
      '02.01.',
      '03.01.',
    ]);
    expect([...svg.matchAll(/>(Today|Wed|Thu|Fri|Sat|Sun)</g)].map((match) => match[1])).toEqual([
      'Today',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
  },
);

test.each(['tiles', 'poster', 'timetable'] as const)(
  'forecast of the %s style marks each night with a moon',
  (style) => {
    const moons = (svg: string) => svg.match(/M78 24/g)?.length ?? 0;
    const days = ['2026-12-30', '2026-12-31', '2027-01-01'].map((date) => day(date));
    expect(moons(render({ ...empty, weather: { days } }, 3, style))).toBe(3);
    expect(moons(render(empty, 3, style))).toBe(0);
  },
);

test.each(['tiles', 'poster', 'timetable'] as const)('the %s style shows all temperatures in °C', (style) => {
  const state = {
    ...empty,
    indoor: { temperature: 20, humidity: 50 },
    outdoor: { temperature: 1, humidity: 50 },
    outdoorHistory: { temperature: [1, 5], humidity: [] },
    weather: { days: [day('2026-12-30'), day('2026-12-31')] },
  };
  const count = (board: number) => render(state, board, style).match(/°C/g)?.length;
  expect(count(1)).toBe(2);
  expect(count(2)).toBe(3); // with the highest and the lowest one of the chart
  expect(count(3)).toBe(style === 'timetable' ? 2 : 4); // in the titles of the columns, or at each value
  for (const board of [1, 2, 3]) expect(render(state, board, style)).not.toMatch(/°(?!C)/);
});

test('shows a negative value that rounds to zero without a minus', () => {
  expect(format(-0.04, 1)).toBe('0.0');
  expect(format(-0.06, 1, ',')).toBe('-0,1');
  expect(format(Number.NaN)).toBe('--');
  expect(format(null)).toBe('--');
});

test('every condition has its own icon in both looks', () => {
  const conditions: Condition[] = ['sun', 'moon', 'partly', 'cloud', 'fog', 'rain', 'snow', 'storm'];
  const icons = [true, false].flatMap((isSolid) =>
    conditions.map((condition) => weatherIcon(condition, { ink: '#000', paper: '#fff', isSolid })),
  );
  expect(new Set(icons).size).toBe(15); // the moon is always solid
  for (const icon of icons) expect(icon).toMatch(/^<(path|circle|g).*>$/);
  expect(weatherIcon('snow', { ink: '#000', paper: '#fff', isSolid: true }).match(/<circle/g)).toHaveLength(5);
  expect(weatherIcon('fog', { ink: '#000', paper: '#fff', isSolid: true })).toContain('M22 90 H108');
});

test('a constant value has a flat chart with one label', () => {
  const svg = render({ ...empty, weather: { history: [1005, 1005, 1005] } }, 2);
  expect(svg.match(/>1005</g)).toHaveLength(1);
  const [, first, last] = /d="M[\d.]+ ([\d.]+)h0\.1.*L[\d.]+ ([\d.]+)"/.exec(svg) ?? [];
  expect(first).toBe(last);
});
