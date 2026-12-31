import { readFileSync } from 'node:fs';
import http from 'node:http';
import { renderPng } from './png.ts';
import { renderDevicePage, renderPage, renderScreen } from './render.ts';
import { parseOptions, parseReading, parseViewport } from './request.ts';
import { buildState } from './state.ts';
import type { Language } from './i18n/types.ts';
import type { Reading } from './styles/types.ts';
import type { ScreenState } from './types/display.ts';
import type { PrometheusValues } from './types/prometheus.ts';
import type { Radar } from './types/radar.ts';
import type { Weather } from './types/weather.ts';

type SensorName = 'in' | 'out';
type StoredReading = Reading & { receivedAt: number };

// The providers return the latest values they have, without waiting.
interface AppOptions {
  language: Language;
  timeZone: string;
  getWeather: () => Weather | null;
  getSensors: () => Partial<PrometheusValues>;
  getRadar: () => Radar | null | undefined; // undefined: no radar board
}

const READING_MAX_AGE_MS = 60 * 60 * 1000;
const MAX_BODY_BYTES = 10 * 1024;

const FONTS = new Map([700, 800].map((weight) => {
  const name = `inter-${weight}.woff2`;
  return [`/fonts/${name}`, readFileSync(new URL(`./fonts/${name}`, import.meta.url))];
}));

async function readBody(request: http.IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of request.setEncoding('utf8')) {
    body += chunk;
    if (body.length > MAX_BODY_BYTES) throw new Error('body too large');
  }
  return body;
}

export function createApp({ language, timeZone, getWeather, getSensors, getRadar }: AppOptions): http.Server {
  const readings: Partial<Record<SensorName, StoredReading>> = {};

  function getReading(name: SensorName): StoredReading | null {
    const reading = readings[name];
    return reading && Date.now() - reading.receivedAt < READING_MAX_AGE_MS ? reading : null;
  }

  const getState = (): ScreenState => buildState({
    now: new Date(),
    timeZone,
    weather: getWeather(),
    sensors: getSensors(),
    radar: getRadar(),
    indoor: getReading('in'),
    outdoor: getReading('out'),
  });

  return http.createServer(async (request, response) => {
    const send = (status: number, type: string, body: string) => {
      response.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' });
      response.end(body);
    };
    const [path, search] = (request.url ?? '/').split('?');
    const query = new URLSearchParams(search);
    const sensor = path === '/api/readings/in' ? 'in' : path === '/api/readings/out' ? 'out' : null;

    try {
      if (request.method === 'POST' && sensor) {
        try {
          readings[sensor] = { ...parseReading(await readBody(request)), receivedAt: Date.now() };
        } catch (error) {
          return send(400, 'application/json', JSON.stringify({ error: (error as Error).message }));
        }
        return send(200, 'application/json', '{"ok":true}');
      }
      if (request.method === 'GET' && path === '/') return send(200, 'text/html', renderPage(getState(), parseOptions(query, language)));
      if (request.method === 'GET' && path === '/screen') return send(200, 'text/html', renderScreen(getState(), parseViewport(query), parseOptions(query, language)));
      if (request.method === 'GET' && path === '/screen.png') {
        const png = renderPng(getState(), parseViewport(query), parseOptions(query, language));
        response.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': png.length, 'Cache-Control': 'no-store' });
        return response.end(png);
      }
      const font = FONTS.get(path ?? '');
      if (request.method === 'GET' && font) {
        response.writeHead(200, { 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=31536000' });
        return response.end(font);
      }
      if (request.method === 'GET' && path === '/device') return send(200, 'text/html', renderDevicePage());
      if (request.method === 'GET' && path === '/health') return send(200, 'text/plain', 'ok');
      return send(404, 'text/plain', 'Not found');
    } catch (error) {
      console.error(error);
      return send(500, 'text/plain', 'Internal error');
    }
  });
}
