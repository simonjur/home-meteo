import { deflateSync } from 'node:zlib';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { decodePng, levelFromColor, readTar, startRadar, toImagePoint, toRadarImage } from '../src/radar.ts';
import { renderScreen } from '../src/render.ts';
import { failWith, reply, stubFetch } from './fetch.ts';

const NOW = Date.parse('2026-12-30T12:33:00Z');

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('reads radar images', () => {
  // Each row uses another PNG filter; all of them describe the same pixels.
  const pixel = (x: number, y: number) => (x * x * 7 + y * y * 13 + x * y * 5) % 256; // irregular, so that every neighbor gets its turn
  const at = (x: number, y: number) => (x < 0 || y < 0 ? 0 : pixel(x, y));
  const paeth = (a: number, b: number, c: number) => {
    const p = a + b - c;
    const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
    if (pa <= pb && pa <= pc) return a;
    return pb <= pc ? b : c;
  };
  const rows = Buffer.alloc(681 * 460);
  for (let y = 0; y < 460; y += 1) {
    rows[y * 681] = y % 5;
    for (let x = 0; x < 680; x += 1) {
      const [a, b, c] = [at(x - 1, y), at(x, y - 1), at(x - 1, y - 1)];
      rows[y * 681 + 1 + x] = pixel(x, y) - [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][y % 5]!;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, Buffer.from(type), data, Buffer.alloc(4)]);
  };
  const header = Buffer.from([0, 0, 680 >> 8, 680 & 255, 0, 0, 460 >> 8, 460 & 255, 8, 3, 0, 0, 0]);
  const png = Buffer.concat([
    Buffer.alloc(8),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  const pixels = decodePng(png);
  expect(pixels.every((value, index) => value === pixel(index % 680, Math.floor(index / 680)))).toBe(true);
  const broken = Buffer.from(rows);
  broken[681] = 5;
  expect(() =>
    decodePng(Buffer.concat([Buffer.alloc(8), chunk('IHDR', header), chunk('IDAT', deflateSync(broken))])),
  ).toThrow('unknown PNG filter');
  header[9] = 2;
  expect(() => decodePng(Buffer.concat([Buffer.alloc(8), chunk('IHDR', header)]))).toThrow('format');

  const file = (name: string, content: string) => {
    const block = Buffer.alloc(1024);
    block.write(name, 0);
    block.write(content.length.toString(8).padStart(11, '0'), 124);
    block.write(content, 512);
    return block;
  };
  const archive = Buffer.concat([file('a/x.10.png', 'ten'), file('a/x.60.png', 'sixty'), Buffer.alloc(1024)]);
  expect(readTar(archive, '.60.png')?.toString()).toBe('sixty');
  expect(readTar(archive, '.70.png')).toBeUndefined();
});

test('turns radar colors into a map', () => {
  // 4, 8, 24, 36, 48 and 60 dBZ, then rain above the ground, text and no data
  expect([195, 194, 190, 187, 184, 181, 130, 145, 0, 242].map(levelFromColor)).toEqual([0, 1, 2, 3, 4, 4, 0, 0, 0, 0]);
  expect(toRadarImage((x, y) => (y === 5 && x >= 10 && x < 13 ? 2 : 0))).toEqual(['', 'M10 5h3v1.05h-3z', '', '']);
  // The radar Brdy-Praha
  const { x, y } = toImagePoint(49.658, 13.818);
  expect([Math.round(x), Math.round(y)]).toEqual([183, 285]);

  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const image = ['M1 1h1v1h-1z', '', '', ''];
  const options = { style: 'poster', rotation: 0, language: 'en' } as const;
  for (const viewport of [undefined, { width: 1448, height: 1072 }])
    for (const [board, title, city] of [
      [4, 'Radar: Local', 'Svitavy'],
      [5, 'Radar: Czechia', 'Ostrava'],
    ] as const) {
      const svg = renderScreen(
        { ...state, radar: { time: Date.parse('2026-12-31T10:05Z'), now: image, inAnHour: image } },
        viewport,
        { ...options, board },
      );
      expect(svg).toContain(title);
      expect(svg).toContain(city);
      expect(svg).toContain('ČHMÚ, CC BY 4.0'); // required by the license
      expect(svg).toContain('10:05');
      expect(svg).toContain('11:05');
      expect(svg).not.toMatch(/NaN|undefined|No data/);
      expect(renderScreen({ ...state, radar: null }, viewport, { ...options, board })).toContain('No data');
    }
  // Without radar there are only three boards.
  expect(renderScreen(state, undefined, { ...options, board: 4 })).toBe(
    renderScreen(state, undefined, { ...options, board: 1 }),
  );
});

const MINUTE = 60 * 1000;

// Radar image of one color, or a forecast archive that contains it.
function radarPng(color: number): Buffer {
  const rows = Buffer.alloc(681 * 460, color);
  for (let y = 0; y < 460; y += 1) rows[y * 681] = 0;
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, Buffer.from(type), data, Buffer.alloc(4)]);
  };
  const header = Buffer.from([0, 0, 680 >> 8, 680 & 255, 0, 0, 460 >> 8, 460 & 255, 8, 3, 0, 0, 0]);
  return Buffer.concat([Buffer.alloc(8), chunk('IHDR', header), chunk('IDAT', deflateSync(rows))]);
}

function forecastTar(png: Buffer): Buffer {
  const header = Buffer.alloc(512);
  header.write('folder/image.60.png', 0);
  header.write(png.length.toString(8).padStart(11, '0'), 124);
  return Buffer.concat([header, png, Buffer.alloc(512 - (png.length % 512))]);
}

const LIGHT = radarPng(194);
const STORM = forecastTar(radarPng(182));
const isForecast = (url: URL) => url.pathname.endsWith('.tar');
const levels = (image: string[] | undefined) => image?.map((path) => path !== '');

test('loads the newest image with its forecast and then each new one', async () => {
  const urls = stubFetch((url) => reply(isForecast(url) ? STORM : LIGHT));
  const getRadar = startRadar();
  expect(getRadar()).toBeNull();
  await vi.advanceTimersByTimeAsync(0);
  const radar = getRadar();
  expect(radar?.time).toBe(NOW - 3 * MINUTE);
  expect(levels(radar?.now)).toEqual([true, false, false, false]);
  expect(levels(radar?.inAnHour)).toEqual([false, false, false, true]);
  expect(urls.map((url) => url.pathname.split('/').at(-1))).toEqual([
    'pacz2gmaps3.z_max3d.20261230.1230.0.png',
    'pacz2gmaps3.fct_z_max.20261230.1230.ft60s10.tar',
  ]);

  // Not before the image is expected to be published, 75 seconds after its time
  await vi.advanceTimersByTimeAsync(3 * MINUTE);
  expect(urls).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(15 * 1000);
  expect(getRadar()?.time).toBe(NOW + 2 * MINUTE);
});

test('uses an older image until the newest is published', async () => {
  let isPublished = false;
  stubFetch((url) =>
    url.pathname.includes('.1230.') && !isPublished ? failWith(404) : reply(isForecast(url) ? STORM : LIGHT),
  );
  const getRadar = startRadar();
  await vi.advanceTimersByTimeAsync(0);
  expect(getRadar()?.time).toBe(NOW - 8 * MINUTE);
  isPublished = true;
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(getRadar()?.time).toBe(NOW - 3 * MINUTE);
});

test.each([
  ['missing', () => failWith(404)],
  ['broken', () => reply(Buffer.alloc(600, 'x'))],
])('shows the radar when the forecast is %s', async (_, answer) => {
  stubFetch((url) => (isForecast(url) ? answer() : reply(LIGHT)));
  const getRadar = startRadar();
  await vi.advanceTimersByTimeAsync(0);
  expect(getRadar()?.time).toBe(NOW - 3 * MINUTE);
  expect(getRadar()?.inAnHour).toBeUndefined();
});

test('drops an image 20 minutes old when updates fail', async () => {
  let isDown = false;
  stubFetch((url) => (isDown ? failWith(503) : reply(isForecast(url) ? STORM : LIGHT)));
  const getRadar = startRadar();
  await vi.advanceTimersByTimeAsync(0);
  isDown = true;
  await vi.advanceTimersByTimeAsync(16 * MINUTE);
  expect(getRadar()).not.toBeNull();
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(getRadar()).toBeNull();
  expect(console.error).toHaveBeenCalledWith('Radar update failed:', 'HTTP 503');
});
