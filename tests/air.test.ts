import { expect, test } from 'vitest';
import { airLevel } from '../src/boards/air.ts';
import { renderScreen } from '../src/render.ts';
import { buildState } from '../src/state.ts';
import type { StyleName } from '../src/styles.ts';
import type { Dust } from '../src/types/prometheus.ts';

// 13:34 in Prague. The charts end at 15:00 UTC, which is 16:00 in Prague.
const NOW = new Date('2026-12-30T12:34:00Z');
const none: Dust = { value: undefined, history: [] };
const bars = (...values: (number | null)[]) => [...new Array<null>(56 - values.length).fill(null), ...values];

interface Options {
  pm1?: Dust;
  pm25?: Dust;
  pm10?: Dust;
  style?: StyleName;
  now?: Date;
  viewport?: { width: number; height: number };
}

function render({ pm1 = none, pm25 = none, pm10 = none, style = 'tiles', now = NOW, viewport }: Options): string {
  const state = buildState({
    now,
    timeZone: 'Europe/Prague',
    weather: null,
    sensors: { air: { pm1, pm25, pm10 } },
    radar: undefined,
    indoor: null,
    outdoor: null,
  });
  return renderScreen(state, viewport, { style, rotation: 0, language: 'en', board: 4 });
}

const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]+)</g)].map((match) => match[1]!);
const heights = (svg: string) =>
  [...svg.matchAll(/<rect x="[\d.]+" y="[\d.]+" width="[5-7]\.\d" height="([\d.]+)"/g)].map((match) =>
    Number(match[1]),
  );

test.each([
  [0, 0],
  [15, 0],
  [15.04, 0],
  [15.1, 1],
  [25, 1],
  [25.04, 1],
  [25.1, 2],
  [300, 2],
])('PM2.5 of %d has the level %i', (value, level) => {
  expect(airLevel(value)).toBe(level);
});

const faces = (svg: string) => ({
  smiling: svg.includes('M-25 12Q0 42 25 12'),
  neutral: svg.includes('M-22 20H22'),
  sad: svg.includes('M-22 30Q0 6 22 30'),
  tear: svg.includes('M-27 0C'),
});
const noFace = { smiling: false, neutral: false, sad: false, tear: false };

test.each(['tiles', 'poster', 'timetable'] as const)('the %s style shows the values and a face for PM2.5', (style) => {
  const svg = render({
    style,
    pm1: { value: 60, history: [] },
    pm25: { value: 15.1, history: [] },
    pm10: { value: 70, history: [] },
  });
  expect(texts(svg)).toEqual(
    expect.arrayContaining(['Air quality', 'µg/m³', 'PM1', '60', 'PM2.5', '15.1', 'PM10', '70']),
  );
  expect(faces(svg)).toEqual({ ...noFace, neutral: true });
  expect(faces(render({ style, pm25: { value: 5, history: [] } }))).toEqual({ ...noFace, smiling: true });
  expect(faces(render({ style, pm25: { value: 26, history: [] } }))).toEqual({ ...noFace, sad: true, tear: true });
});

test('shows no face without a value', () => {
  const svg = render({});
  expect(texts(svg).filter((text) => text === '--')).toHaveLength(6); // three values and three charts
  expect(faces(svg)).toEqual(noFace);
});

test('draws all charts with the same scale', () => {
  const svg = render({
    pm1: { value: 1, history: bars(10, null, 20) },
    pm25: { value: 1, history: bars(40) },
    pm10: { value: 1, history: bars(0) },
  });
  const [ten, twenty, forty, zero] = heights(svg);
  expect(heights(svg)).toHaveLength(4);
  expect(twenty! / ten!).toBeCloseTo(2, 1);
  expect(forty! / ten!).toBeCloseTo(4, 1);
  expect(zero).toBe(1.5); // a value of zero is not the same as no value
  expect(texts(svg)).toEqual(expect.arrayContaining(['max 20', 'max 40', 'max 0']));
});

test('marks the limits that are in the range of the charts', () => {
  const limits = (highest: number) => {
    const svg = render({ pm25: { value: 1, history: bars(highest) } });
    return {
      lines: svg.match(/stroke-dasharray/g)?.length,
      numbers: texts(svg).filter((text) => text === '15' || text === '25'),
    };
  };
  expect(limits(3)).toEqual({ lines: 1, numbers: ['15'] }); // low values do not fill the chart
  expect(limits(24)).toEqual({ lines: 1, numbers: ['15'] });
  expect(limits(25)).toEqual({ lines: 2, numbers: ['15', '25'] });
  expect(limits(400)).toEqual({ lines: 2, numbers: ['25'] }); // no room for both
});

test('names the days below their bars', () => {
  const days = (now: string) => {
    const svg = render({ pm25: { value: 1, history: bars(1) }, now: new Date(now) });
    return [...svg.matchAll(/<text x="([\d.]+)"[^>]*>(Mon|Tue|Wed|Thu|Fri|Sat|Sun)</g)]
      .map((match) => [match[2], Number(match[1])] as const)
      .sort((a, b) => a[1] - b[1]);
  };
  // The period ends at 16:00 in Prague, so most of the last day is there but less than half of the first one.
  const winter = days('2026-12-30T12:34:00Z');
  expect(winter.map(([name]) => name)).toEqual(['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed']);
  const distance = winter[1]![1] - winter[0]![1];
  expect(winter[5]![1] - winter[0]![1]).toBeCloseTo(5 * distance, 0);
  expect(winter[6]![1] - winter[5]![1]).toBeLessThan(distance); // the middle of a shorter day
  // At 04:00 the day has just begun.
  expect(days('2026-12-30T02:34:00Z').map(([name]) => name)).toEqual(['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue']);
  // The clocks change on Sunday.
  expect(days('2026-10-27T12:34:00Z').map(([name]) => name)).toEqual(['Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue']);
});

test('names each kind of dust once in landscape, where the chart is next to the value', () => {
  const count = (viewport: { width: number; height: number }) =>
    texts(render({ viewport })).filter((text) => text === 'PM10').length;
  expect(count({ width: 1072, height: 1448 })).toBe(2);
  expect(count({ width: 1448, height: 1072 })).toBe(1);
});

test('has no air quality board without a sensor for it', () => {
  const state = buildState({
    now: NOW,
    timeZone: 'UTC',
    weather: null,
    sensors: {},
    radar: undefined,
    indoor: null,
    outdoor: null,
  });
  expect(
    texts(renderScreen(state, undefined, { style: 'tiles', rotation: 0, language: 'en', board: 4 })),
  ).not.toContain('Air quality');
});
