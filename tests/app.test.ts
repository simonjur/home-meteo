import type { Server } from 'node:http';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { listen } from './listen.ts';
import { NOW, radar, sensors, weather } from './providers.ts';

let server: Server;
let address: string;
const getWeather = vi.fn(() => weather);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  getWeather.mockImplementation(() => weather);
  server = createApp({ language: 'en', timeZone: 'UTC', getWeather, getSensors: () => sensors, getRadar: () => radar });
  address = await listen(server);
});

afterEach(() => {
  server.close();
  server.closeAllConnections();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const post = (path: string, body: string) => fetch(address + path, { method: 'POST', body });
const weatherBoard = async () => (await fetch(`${address}/screen?style=poster&board=1`)).text();
const outdoorBoard = async () => (await fetch(`${address}/screen?style=poster&board=2`)).text();

test.each([
  ['/', 'text/html; charset=utf-8', '<!DOCTYPE html>', 'no-store'],
  ['/screen?style=poster', 'text/html; charset=utf-8', '<svg', 'no-store'],
  ['/screen.png?w=200&h=300', 'image/png', '\x89PNG', 'no-store'],
  ['/device', 'text/html; charset=utf-8', '<!DOCTYPE html>', 'no-store'],
  ['/health', 'text/plain; charset=utf-8', 'ok', 'no-store'],
  ['/fonts/inter-700.woff2', 'font/woff2', 'wOF2', 'public, max-age=31536000'],
  ['/fonts/barlow-700.woff2', 'font/woff2', 'wOF2', 'public, max-age=31536000'],
])('serves %s', async (path, type, start, cache) => {
  const response = await fetch(address + path);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe(type);
  expect(response.headers.get('cache-control')).toBe(cache);
  expect(
    Buffer.from(await response.arrayBuffer())
      .toString('latin1')
      .startsWith(start),
  ).toBe(true);
});

test('answers 404 to everything else', async () => {
  expect((await fetch(`${address}/fonts/../server.ts`)).status).toBe(404);
  expect((await fetch(`${address}/api/readings/in`)).status).toBe(404);
  const response = await fetch(`${address}/missing`);
  expect(response.status).toBe(404);
  expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
  expect(await response.text()).toBe('Not found');
});

test.each(['/', '/screen', '/screen.png', '/device', '/health', '/fonts/inter-700.woff2'])(
  'does not accept a POST to %s',
  async (path) => {
    expect((await post(path, '{}')).status).toBe(404);
  },
);

test('answers 500 when a board cannot be drawn', async () => {
  const error = new Error('broken');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  getWeather.mockImplementation(() => {
    throw error;
  });
  const response = await fetch(`${address}/screen`);
  expect(response.status).toBe(500);
  expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
  expect(await response.text()).toBe('Internal error');
  expect(log).toHaveBeenCalledWith(error);
});

test('shows posted readings for one hour', async () => {
  expect(await outdoorBoard()).toContain('>prometheus<');
  const response = await post('/api/readings/out', '{"temperature":-7,"humidity":91}');
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
  expect(await response.json()).toEqual({ ok: true });
  const board = await outdoorBoard();
  expect(board).toContain('>sensor<');
  expect(board).toContain('>91<');

  vi.setSystemTime(NOW + 60 * 60 * 1000 - 1);
  expect(await outdoorBoard()).toContain('>sensor<');
  vi.setSystemTime(NOW + 60 * 60 * 1000);
  expect(await outdoorBoard()).toContain('>prometheus<');
});

test('shows posted indoor readings as indoor values only', async () => {
  expect(await weatherBoard()).not.toContain('>42<');
  expect((await post('/api/readings/in', '{"temperature":21,"humidity":42}')).status).toBe(200);
  expect(await weatherBoard()).toContain('>42<');
  expect(await outdoorBoard()).not.toContain('>42<');
});

test('rejects invalid readings and keeps the last good one', async () => {
  await post('/api/readings/out', '{"temperature":-7,"humidity":91}');
  const response = await post('/api/readings/out', '{"temperature":500,"humidity":91}');
  expect(response.status).toBe(400);
  expect(response.headers.get('content-type')).toBe('application/json; charset=utf-8');
  expect(await response.json()).toEqual({ error: 'temperature must be a number from -99 to 99' });
  expect(await outdoorBoard()).toContain('>91<');
});

test('rejects too large readings', async () => {
  const response = await post('/api/readings/in', `{"text":"${'x'.repeat(200 * 1024)}"}`);
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: 'body too large' });
});

test('tells the Kindle when to load the next image in night mode', async () => {
  const load = async (path: string) => fetch(address + path);
  expect((await load('/screen.png?w=300&h=400')).headers.get('x-next-update')).toBeNull();
  expect((await load('/age.png')).status).toBe(404);
  server.close();
  server = createApp({
    language: 'en',
    timeZone: 'UTC',
    night: { start: 720, end: 780, interval: 10 },
    getWeather,
    getSensors: () => sensors,
    getRadar: () => radar,
  });
  address = await listen(server);
  const response = await load('/screen.png?w=300&h=400');
  expect(response.headers.get('x-next-update')).toBe('600');
  expect(response.headers.get('content-type')).toBe('image/png');
  expect(await (await load('/screen')).text()).toContain('class="age">0<');

  const age = await load('/age.png?w=600&h=800&board=1&age=3');
  expect(age.status).toBe(200);
  expect(age.headers.get('content-type')).toBe('image/png');
  expect(age.headers.get('x-position')).toMatch(/^\d+ \d+$/);
  expect(Buffer.from(await age.arrayBuffer()).readUInt32BE(20)).toBeLessThan(40);
});
