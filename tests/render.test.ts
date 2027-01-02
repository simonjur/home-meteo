import { expect, test } from 'vitest';
import { renderPage, renderScreen } from '../src/render.ts';

test('renders without any data', () => {
  const svg = renderScreen({
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  });
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
});

test.each([
  [1072, 1448, 810], // full Kindle screen
  [1072, 1226, 686], // with browser bars
])('fits a %i x %i viewport', (width, height, units) => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  expect(renderScreen(state, { width, height })).toContain(`viewBox="0 0 600 ${units}"`);
});

test.each([
  [1448, 1072, 0, '0 0 900 666'], // browser turns the page itself
  [1072, 1448, 90, '0 0 666 900'], // browser stays in portrait, page is rotated
  [1072, 1226, 270, '0 0 787 900'],
] as const)('uses the landscape layout for %i x %i rotated by %i', (width, height, rotation, viewBox) => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const svg = renderScreen(state, { width, height }, { style: 'tiles', rotation, language: 'en' });
  expect(svg).toContain(`viewBox="${viewBox}"`);
  expect(svg.includes('rotate(')).toBe(rotation !== 0);
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
});

const STYLE_NAMES = ['tiles', 'poster', 'timetable'] as const;

test.each(STYLE_NAMES)('%s style shows time and values in both languages', (style) => {
  const state = {
    now: new Date('2026-12-30T12:34:00Z'),
    timeZone: 'UTC',
    indoor: { temperature: 21.6, humidity: 73 },
    outdoor: {},
    weather: { pressure: 1004.6 },
    outdoorSource: 'none' as const,
  };
  const render = (language: 'en' | 'cs') => renderScreen(state, undefined, { style, rotation: 0, language });
  const english = render('en');
  for (const expected of [
    '>12:34<',
    '>30.12.<',
    '>21.6<',
    '>73<',
    '>1005<',
    'Inside',
    'Outside',
    'Humidity',
    'Pressure (hPa)',
  ])
    expect(english).toContain(expected);
  expect(english).toMatch(style === 'tiles' ? />Wed</ : />Wednesday</);
  const czech = render('cs');
  for (const expected of ['Uvnitř', 'Venku', 'Vlhkost', '>21<tspan', '>,</tspan>6<']) expect(czech).toContain(expected);
  expect(czech).toMatch(style === 'tiles' ? />St</ : />Středa</);
  expect(czech).not.toMatch(/Humidity|Pressure|Now|Inside/);
});

test('tiles are the default style', () => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  expect(renderScreen(state)).toBe(renderScreen(state, undefined, { style: 'tiles', rotation: 0, language: 'en' }));
});

test.each([
  ['tiles', 'Inter', 'inter-800'],
  ['timetable', 'Barlow Condensed', 'barlow-600'],
] as const)('page of the %s style loads only its fonts', (style, family, file) => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const page = renderPage(state, { style, rotation: 0, language: 'en' });
  expect(page).toContain(`font-family="${family}"`);
  expect(page).toContain(`font-family: '${family}'; font-weight: ${file.slice(-3)}; src: url(fonts/${file}.woff2)`);
  expect(page.match(/@font-face/g)).toHaveLength(2);
});

test.each(STYLE_NAMES)('%s style shows the battery only when it is reported', (style) => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const render = (battery?: { level: number; charging: boolean }) =>
    renderScreen(state, undefined, { style, rotation: 0, language: 'en', battery });
  expect(render({ level: 85, charging: false })).toContain('>85%<');
  expect(render({ level: 85, charging: false })).not.toContain('<polygon');
  expect(render({ level: 85, charging: true })).toContain('<polygon');
  expect(render()).not.toContain('85%');
});

test('shows address and Wi-Fi signal only when it is reported', () => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const options = { style: 'poster', rotation: 0, language: 'en' } as const;
  const render = (network?: { ip?: string; wifi?: number }) => renderScreen(state, undefined, { ...options, network });
  const bars = (svg: string) => [...svg.matchAll(/width="5" height="([\d.]+)"/g)].map((match) => Number(match[1]));
  expect(render({ ip: '192.168.1.20', wifi: 80 })).toContain('>192.168.1.20<');
  expect(bars(render({ ip: '192.168.1.20', wifi: 80 }))).toEqual([5, 7.5, 10, 12.5, 2]);
  expect(bars(render({ wifi: 0 }))).toEqual([2, 2, 2, 2, 2]);
  expect(bars(render({ ip: '192.168.1.20' }))).toEqual([]);
  expect(render()).not.toContain('192.168');
});

test('the active board has a black dot', () => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const dots = (board?: number) =>
    [
      ...renderScreen(state, undefined, { style: 'tiles', rotation: 0, language: 'en', board }).matchAll(
        /r="6" fill="(#\w+)"/g,
      ),
    ].map((match) => match[1]);
  expect(dots(2)).toEqual(['#fff', '#000', '#fff']);
  expect(dots()).toEqual([]);
});

test('the bottom line is there only with something to show', () => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const options = { style: 'tiles', rotation: 0, language: 'en' } as const;
  const parts = (more: object) => renderScreen(state, undefined, { ...options, ...more }).split('class="part"').length;
  expect(parts({ board: 1 })).toBe(parts({}) + 1);
  const battery = { level: 50, charging: false };
  expect(parts({ battery })).toBe(parts({}) + 1);
  expect(renderScreen(state, undefined, { ...options, battery })).not.toContain('r="6"'); // no dots
});

test('page keeps the device status in its update requests', () => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const options = { style: 'poster', rotation: 90, language: 'en' } as const;
  expect(
    renderPage(state, {
      ...options,
      battery: { level: 10, charging: false },
      network: { ip: '192.168.1.20', wifi: 80 },
    }),
  ).toContain(
    'data-options="style=poster&amp;rotate=90&amp;board=1&amp;battery=10&amp;charging=0&amp;ip=192.168.1.20&amp;wifi=80"',
  );
  expect(renderPage(state, { ...options, battery: { level: 10, charging: true } })).toContain(
    '&amp;battery=10&amp;charging=1"',
  );
  expect(renderPage(state, options)).toContain('data-options="style=poster&amp;rotate=90&amp;board=1"');
});

test.each(STYLE_NAMES)('%s style draws all boards with and without data', (style) => {
  const now = new Date('2026-12-30T12:34:00Z');
  const empty = { now, timeZone: 'UTC', indoor: {}, outdoor: {}, weather: {}, outdoorSource: 'none' as const };
  const full = {
    ...empty,
    weather: {
      min: -3,
      max: 4,
      days: [
        { start: Date.parse('2026-12-30'), condition: 'snow' as const, min: -5, max: 1, rain: 2.4, rainChance: null },
      ],
    },
    outdoorHistory: { temperature: [1, null, 2, 3], humidity: [80, 80] },
  };
  const render = (
    state: Parameters<typeof renderScreen>[0],
    board?: number,
    viewport?: { width: number; height: number },
  ) => renderScreen(state, viewport, { style, rotation: 0, language: 'en', board });
  for (const state of [empty, full]) {
    for (const board of [1, 2, 3]) {
      for (const viewport of [undefined, { width: 1448, height: 1072 }]) {
        expect(render(state, board, viewport)).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  }
  expect(render(full, 3)).toContain('2.4 mm');
  const withPressure = { ...full, weather: { ...full.weather, history: [1001, null, 1004, 1005] } };
  // The chart names its highest and lowest value.
  expect(render(withPressure, 2)).toContain('>1005</text>');
  expect(render(withPressure, 2)).toContain('>1001</text>');
  expect(render(withPressure, 2)).toMatch(/<path d="M[\d.]+ [\d.]+h0\.1M/); // a value without neighbours is a dot
  expect(render({ ...full, outdoorSource: 'prometheus' }, 2)).toContain('>prometheus<');
  expect(render({ ...full, outdoorSource: 'online' }, 2)).toContain('open-meteo.com');
  // Boards repeat in both directions, so the device does not need to know their number.
  expect(render(full, 4)).toBe(render(full, 1));
  expect(render(full, 0)).toBe(render(full, 3));
  expect(render(full, -1)).toBe(render(full, 2));
});

test.each(STYLE_NAMES)('%s style shows night mode and the time of the update', (style) => {
  const state = {
    now: new Date('2026-12-30T01:05:40Z'),
    timeZone: 'Europe/Prague',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const night = { ...state, nextUpdate: 10 };
  const options = { style, rotation: 0, language: 'en', board: 1, battery: { level: 100, charging: true } } as const;
  const landscape = { width: 1448, height: 1072 };
  expect(renderScreen(night, undefined, options)).toContain('>Night mode, updated at 02:05<');
  expect(renderScreen(night, landscape, { ...options, language: 'cs' })).toContain('>Noční režim, obnoveno v 02:05<');
  expect(renderScreen(night, undefined, { ...options, board: 2 })).toContain('>updated at 02:05<'); // in the title
  expect(renderScreen(night, undefined, { style, rotation: 0, language: 'en' })).toContain('updated at'); // also without other status
  for (const board of [1, 2]) expect(renderScreen(state, landscape, { ...options, board })).not.toContain('updated at');
  expect(renderScreen(night, undefined, options)).toContain('data-next-update="10"');
  expect(renderScreen(state, undefined, options)).not.toContain('data-next-update');
  expect(renderPage(night, options)).toContain('http-equiv="refresh" content="600"');
  expect(renderPage(state, options)).toContain('http-equiv="refresh" content="60"');
});
