import { expect, test } from 'vitest';
import { renderPage, renderScreen } from '../src/render.ts';

test('renders without any data', () => {
  const svg = renderScreen({
    now: new Date(), timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const,
  });
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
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
  const withPressure = { ...full, weather: { ...full.weather, history: [1001, null, 1004, 1005] } };
  expect(render(withPressure, 2)).toMatch(/Pressure \(hPa\)|PRESSURE \(hPa\)/);
  expect(render(withPressure, 2)).toContain('>1003</text>');
  expect(render(withPressure, 1)).toContain('>1003</text>');
  expect(render(withPressure, 1)).toMatch(/<path d="M[\d.]+ [\d.]+h0\.1M/); // a value without neighbours is a dot
  expect(render({ ...full, outdoorSource: 'prometheus' }, 2)).toContain('agdatasmart.com');
  expect(render({ ...full, outdoorSource: 'online' }, 2)).toContain('open-meteo.com');
  // Boards repeat in both directions, so the device does not need to know their number.
  expect(render(full, 4)).toBe(render(full, 1));
  expect(render(full, 0)).toBe(render(full, 3));
  expect(render(full, -1)).toBe(render(full, 2));
});
