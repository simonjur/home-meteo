import type { Server } from 'node:http';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { listen } from './listen.ts';
import { NOW, radar, sensors, weather } from './providers.ts';

let server: Server;
let address: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  server = createApp({ language: 'en', timeZone: 'UTC', getWeather: () => weather, getSensors: () => sensors, getRadar: () => radar });
  address = await listen(server);
});

afterEach(() => {
  server.close();
  server.closeAllConnections();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const post = (path: string, body: string) => fetch(address + path, { method: 'POST', body });
const outdoorBoard = async () => (await fetch(`${address}/screen?style=modern&board=2`)).text();

test.each([
  ['/', 'text/html; charset=utf-8', '<!DOCTYPE html>'],
  ['/screen?style=modern', 'text/html; charset=utf-8', '<svg'],
  ['/screen.png?w=200&h=300', 'image/png', '\x89PNG'],
  ['/device', 'text/html; charset=utf-8', '<!DOCTYPE html>'],
  ['/health', 'text/plain; charset=utf-8', 'ok'],
  ['/fonts/inter-700.woff2', 'font/woff2', 'wOF2'],
])('serves %s', async (path, type, start) => {
  const response = await fetch(address + path);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toBe(type);
  expect(Buffer.from(await response.arrayBuffer()).toString('latin1').startsWith(start)).toBe(true);
});

test('answers 404 to everything else', async () => {
  expect((await fetch(`${address}/fonts/../server.ts`)).status).toBe(404);
  expect((await fetch(`${address}/api/readings/in`)).status).toBe(404);
  expect((await post('/screen', '{}')).status).toBe(404);
});

test('shows posted readings for one hour', async () => {
  expect(await outdoorBoard()).toContain('agdatasmart.com');
  expect((await post('/api/readings/out', '{"temperature":-7,"humidity":91}')).status).toBe(200);
  const board = await outdoorBoard();
  expect(board).toContain('Out: sensor');
  expect(board).toContain('>91<');

  vi.setSystemTime(NOW + 60 * 60 * 1000);
  expect(await outdoorBoard()).toContain('agdatasmart.com');
});

test('rejects invalid readings and keeps the last good one', async () => {
  await post('/api/readings/out', '{"temperature":-7,"humidity":91}');
  const response = await post('/api/readings/out', '{"temperature":500,"humidity":91}');
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: 'temperature must be a number from -99 to 99' });
  expect(await outdoorBoard()).toContain('>91<');
});

test('rejects too large readings', async () => {
  const response = await post('/api/readings/in', `{"text":"${'x'.repeat(200 * 1024)}"}`);
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: 'body too large' });
});
