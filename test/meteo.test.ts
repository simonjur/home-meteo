import { expect, test } from 'vitest';
import { parseLanguage } from '../src/i18n.ts';
import { renderPng } from '../src/png.ts';
import { fillHistory, parseHistory, parseValue } from '../src/prometheus.ts';
import { renderPage, renderScreen } from '../src/render.ts';
import { parseForecast } from '../src/weather.ts';

test('renders without any data', () => {
  const svg = renderScreen({
    now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const,
  });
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
      relative_humidity_2m: hours,
    },
    daily: {
      time: [start, start + 86400], weather_code: [0, 71], temperature_2m_min: [-3, -5], temperature_2m_max: [4, 1],
      precipitation_sum: [0, 2.4], precipitation_probability_max: [0, null],
    },
  });
  expect(result.history).toEqual([1006, 1009, 1012, 1015, 1018, 1021, 1024, 1027, 1030.5]);
  expect(result.min).toBe(6);
  expect(result.max).toBe(30.5);
  expect(result.now).toBe('moon');
  expect(result.next).toBe('rain');
  expect(result.temperatureHistory).toEqual(hours.slice(6, 31));
  expect(result.days[1]).toEqual({ start: (start + 86400) * 1000, condition: 'snow', min: -5, max: 1, rain: 2.4, rainChance: null });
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
  const state = { now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const };
  expect(renderScreen(state, { width, height })).toContain(`viewBox="0 0 600 ${units}"`);
});

test.each([
  [1448, 1072, 0, '0 0 900 666'], // browser turns the page itself
  [1072, 1448, 90, '0 0 666 900'], // browser stays in portrait, page is rotated
  [1072, 1226, 270, '0 0 787 900'],
] as const)('uses the landscape layout for %i x %i rotated by %i', (width, height, rotation, viewBox) => {
  const state = { now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const };
  const svg = renderScreen(state, { width, height }, { style: 'garni', rotation, language: 'en' });
  expect(svg).toContain(`viewBox="${viewBox}"`);
  expect(svg.includes('rotate(')).toBe(rotation !== 0);
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
});

test('modern style uses text instead of seven-segment digits', () => {
  const state = {
    now: new Date('2026-12-30T12:34:00Z'), timeZone: 'UTC', indoor: { temperature: 21.6, humidity: 73 },
    outdoor: {}, weather: {}, outdoorSource: 'none' as const,
  };
  const garni = renderScreen(state);
  const modern = renderScreen(state, undefined, { style: 'modern', rotation: 0, language: 'en' });
  expect(garni).not.toContain('12:34');
  expect(modern).toContain('12:34');
  expect(modern).toContain('Wednesday');
  expect(modern).toContain('>21.6<');
  expect(modern).not.toMatch(/NaN|undefined|Infinity/);
});

test.each([
  [undefined, 1072, 1448],
  [{ width: 758, height: 1024 }, 758, 1024],
])('exports an 8-bit grayscale PNG of the exact size', (viewport, width, height) => {
  const state = { now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const };
  const png = renderPng(state, viewport, { style: 'modern', rotation: 90, language: 'en' });
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
  expect([png[24], png[25]]).toEqual([8, 0]); // bit depth, grayscale
});

test('fills missing sensor pressure history from the shifted online history', () => {
  const start = 1798418400;
  const sensor = parseHistory({ data: { result: [{ values: [[start + 7 * 10800, '975'], [start + 8 * 10800, '976']] }] } }, start);
  expect(sensor).toEqual([null, null, null, null, null, null, null, 975, 976]);
  const online = [980, 979, 978, 977, 976, null, 974, 973, 974];
  expect(fillHistory(sensor, 976, online, 974)).toEqual([982, 981, 980, 979, 978, null, 976, 975, 976]);
  expect(parseHistory({ data: { result: [] } }, start)).toEqual(Array(9).fill(null));
});

test('shows Czech texts, weekday and decimal comma', () => {
  const state = {
    now: new Date('2026-12-30T12:34:00Z'), timeZone: 'UTC', indoor: { temperature: 21.6, humidity: 73 },
    outdoor: {}, weather: {}, outdoorSource: 'none' as const,
  };
  const modern = renderScreen(state, undefined, { style: 'modern', rotation: 0, language: 'cs' });
  for (const expected of ['Středa', 'Uvnitř', 'Venku', 'Vlhkost', '>,</tspan>6']) expect(modern).toContain(expected);
  expect(modern).not.toMatch(/Humidity|Pressure|Now|Time/);
  expect(renderScreen(state, undefined, { style: 'garni', rotation: 0, language: 'cs' })).toContain('>ST<');
});

test.each([
  [undefined, 'en'], ['', 'en'], ['english', 'en'], ['en_US:en', 'en'],
  ['cs', 'cs'], ['czech', 'cs'], ['CS', 'cs'], ['cs_CZ:cs', 'cs'],
])('reads LANGUAGE=%s as %s', (value, language) => {
  expect(parseLanguage(value)).toBe(language);
});

test.each(['garni', 'modern'] as const)('%s style shows the battery only when it is reported', (style) => {
  const state = { now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const };
  const render = (battery?: { level: number; charging: boolean }) =>
    renderScreen(state, undefined, { style, rotation: 0, language: 'en', battery });
  expect(render({ level: 85, charging: false })).toContain('>85%<');
  expect(render({ level: 85, charging: true }).length).toBeGreaterThan(render({ level: 85, charging: false }).length);
  expect(render()).not.toContain('85%');
});

test('shows address and Wi-Fi signal only when it is reported', () => {
  const state = { now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const };
  const options = { style: 'modern', rotation: 0, language: 'en' } as const;
  const svg = renderScreen(state, undefined, { ...options, network: { ip: '192.168.1.20', wifi: 80 } });
  expect(svg).toContain('>192.168.1.20<');
  expect(svg).toContain('>80%<');
  expect(renderScreen(state, undefined, { ...options, network: { wifi: 40 } })).toContain('>40%<');
  expect(renderScreen(state, undefined, options)).not.toMatch(/192\.168|80%/);
});

test('page keeps the device status in its update requests', () => {
  const state = { now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const };
  const options = { style: 'modern', rotation: 90, language: 'en' } as const;
  expect(renderPage(state, { ...options, battery: { level: 10, charging: false }, network: { ip: '192.168.1.20', wifi: 80 } }))
    .toContain('data-options="style=modern&amp;rotate=90&amp;board=1&amp;battery=10&amp;charging=0&amp;ip=192.168.1.20&amp;wifi=80"');
  expect(renderPage(state, options)).toContain('data-options="style=modern&amp;rotate=90&amp;board=1"');
});

test.each(['garni', 'modern'] as const)('%s style draws all boards with and without data', (style) => {
  const now = new Date('2026-12-30T12:34:00Z');
  const empty = { now, timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const };
  const full = {
    ...empty,
    weather: { min: -3, max: 4, days: [{ start: Date.parse('2026-12-30'), condition: 'snow' as const, min: -5, max: 1, rain: 2.4, rainChance: null }] },
    outdoorHistory: { temperature: [1, null, 2, 3], humidity: [80, 80] },
  };
  const render = (state: Parameters<typeof renderScreen>[0], board?: number, viewport?: { width: number; height: number }) =>
    renderScreen(state, viewport, { style, rotation: 0, language: 'en', board });
  for (const state of [empty, full]) {
    for (const board of [1, 2, 3]) {
      for (const viewport of [undefined, { width: 1448, height: 1072 }]) {
        expect(render(state, board, viewport)).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  }
  expect(render(full, 3)).toContain('2.4 mm');
  expect(render({ ...full, outdoorSource: 'prometheus' }, 2)).toContain('agdatasmart.com');
  expect(render({ ...full, outdoorSource: 'online' }, 2)).toContain('open-meteo.com');
  // Boards repeat in both directions, so the device does not need to know their number.
  expect(render(full, 4)).toBe(render(full, 1));
  expect(render(full, 0)).toBe(render(full, 3));
  expect(render(full, -1)).toBe(render(full, 2));
});
