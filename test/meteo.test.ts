import { expect, test } from 'vitest';
import { parseValue } from '../src/prometheus.ts';
import { renderScreen } from '../src/render.ts';
import { parseForecast } from '../src/weather.ts';

test('renders without any data', () => {
  const svg = renderScreen({
    now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'NO DATA',
  });
  expect(svg).toMatch(/NO DATA/);
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
});

test('picks history, min/max and forecast around the current hour', () => {
  const start = 1767225600;
  const hours = Array.from({ length: 72 }, (_, i) => i);
  const result = parseForecast({
    current: {
      time: start + 30 * 3600 + 900, temperature_2m: 30.5, relative_humidity_2m: 50,
      surface_pressure: 1030.5, weather_code: 0, is_day: 0,
    },
    hourly: {
      time: hours.map((h) => start + h * 3600),
      temperature_2m: hours,
      surface_pressure: hours.map((h) => 1000 + h),
      weather_code: hours.map((h) => (h === 42 ? 61 : 3)),
    },
  });
  expect(result.history).toEqual([1006, 1009, 1012, 1015, 1018, 1021, 1024, 1027, 1030.5]);
  expect(result.min).toBe(6);
  expect(result.max).toBe(30.5);
  expect(result.now).toBe('moon');
  expect(result.next).toBe('rain');
});

test('reads a Prometheus value and ignores empty or NaN results', () => {
  expect(parseValue({ data: { result: [{ value: [1798497705, '21.4'] }] } })).toBe(21.4);
  expect(parseValue({ data: { result: [] } })).toBe(undefined);
  expect(parseValue({ data: { result: [{ value: [1798497705, 'NaN'] }] } })).toBe(undefined);
});

test.each([
  [1072, 1448, 810], // full Kindle screen
  [1072, 1226, 686], // with browser bars
])('fits a %i x %i viewport', (width, height, units) => {
  const state = { now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'NO DATA' };
  expect(renderScreen(state, { width, height })).toContain(`viewBox="0 0 600 ${units}"`);
});

test.each([
  [1448, 1072, 0, '0 0 900 666'], // browser turns the page itself
  [1072, 1448, 90, '0 0 666 900'], // browser stays in portrait, page is rotated
  [1072, 1226, 270, '0 0 787 900'],
] as const)('uses the landscape layout for %i x %i rotated by %i', (width, height, rotation, viewBox) => {
  const state = { now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'NO DATA' };
  const svg = renderScreen(state, { width, height }, { style: 'garni', rotation });
  expect(svg).toContain(`viewBox="${viewBox}"`);
  expect(svg.includes('rotate(')).toBe(rotation !== 0);
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
});

test('modern style uses text instead of seven-segment digits', () => {
  const state = {
    now: new Date('2026-12-30T12:34:00Z'), timeZone: 'UTC', indoor: { temperature: 21.6, humidity: 73 },
    outdoor: {}, weather: {}, outdoorSource: 'NO DATA',
  };
  const garni = renderScreen(state);
  const modern = renderScreen(state, undefined, { style: 'modern', rotation: 0 });
  expect(garni).not.toContain('12:34');
  expect(modern).toContain('12:34');
  expect(modern).toContain('Wednesday');
  expect(modern).toContain('>21.6<');
  expect(modern).not.toMatch(/NaN|undefined|Infinity/);
});
