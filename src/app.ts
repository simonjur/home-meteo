import http from 'node:http';
import { WEB_FONTS } from './fonts.ts';
import { minutesToUpdate } from './night.ts';
import { renderAgePng, renderPng } from './png.ts';
import { renderDevicePage, renderPage, renderScreen } from './render.ts';
import { parseOptions, parseReading, parseViewport } from './request.ts';
import { buildState } from './state.ts';
import type { Language } from './i18n/types.ts';
import type { Night } from './night.ts';
import type { Reading, ScreenState } from './types/display.ts';
import type { PrometheusValues } from './types/prometheus.ts';
import type { Radar } from './types/radar.ts';
import type { Weather } from './types/weather.ts';

type SensorName = 'in' | 'out';
type StoredReading = Reading & { receivedAt: number };

// The providers return the latest values they have, without waiting.
interface AppOptions {
  language: Language;
  timeZone: string;
  night?: Night; // undefined: no night mode
  getWeather: () => Weather | null;
  getSensors: () => Partial<PrometheusValues>;
  getRadar: () => Radar | null | undefined; // undefined: no radar board
}

const READING_MAX_AGE_MS = 60 * 60 * 1000;
const MAX_BODY_BYTES = 10 * 1024;

const SENSORS = new Map<string, SensorName>([
  ['/api/readings/in', 'in'],
  ['/api/readings/out', 'out'],
]);

interface Answer {
  status: number;
  headers: http.OutgoingHttpHeaders;
  body: string | Buffer;
}

const text = (status: number, type: string, body: string): Answer => ({
  status,
  headers: { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' },
  body,
});

const image = (png: Buffer, headers: http.OutgoingHttpHeaders): Answer => ({
  status: 200,
  headers: { 'Content-Type': 'image/png', 'Content-Length': png.length, 'Cache-Control': 'no-store', ...headers },
  body: png,
});

const NOT_FOUND = text(404, 'text/plain', 'Not found');

async function readBody(request: http.IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of request.setEncoding('utf8')) {
    body += chunk;
    if (body.length > MAX_BODY_BYTES) throw new Error('body too large');
  }
  return body;
}

export function createApp({ language, timeZone, night, getWeather, getSensors, getRadar }: AppOptions): http.Server {
  const readings: Partial<Record<SensorName, StoredReading>> = {};

  function getReading(name: SensorName): StoredReading | null {
    const reading = readings[name];
    return reading && Date.now() - reading.receivedAt < READING_MAX_AGE_MS ? reading : null;
  }

  const getState = (now = new Date()): ScreenState =>
    buildState({
      now,
      timeZone,
      nextUpdate: minutesToUpdate(night, now, timeZone),
      weather: getWeather(),
      sensors: getSensors(),
      radar: getRadar(),
      indoor: getReading('in'),
      outdoor: getReading('out'),
    });

  // What a GET request of each path returns.
  const pages = new Map<string, (query: URLSearchParams) => Answer>([
    ['/', (query) => text(200, 'text/html', renderPage(getState(), parseOptions(query, language)))],
    [
      '/screen',
      (query) => text(200, 'text/html', renderScreen(getState(), parseViewport(query), parseOptions(query, language))),
    ],
    [
      '/screen.png',
      (query) => {
        const state = getState();
        // Seconds until the Kindle should load the next image
        const nextUpdate = state.nextUpdate === undefined ? {} : { 'X-Next-Update': state.nextUpdate * 60 };
        return image(renderPng(state, parseViewport(query), parseOptions(query, language)), nextUpdate);
      },
    ],
    // The age of the data alone, to count the minutes in night mode without drawing the whole screen.
    [
      '/age.png',
      (query) => {
        const age = renderAgePng(getState(), parseViewport(query), parseOptions(query, language));
        return age ? image(age.png, { 'X-Position': `${age.area.x} ${age.area.y}` }) : NOT_FOUND;
      },
    ],
    ['/device', () => text(200, 'text/html', renderDevicePage())],
    ['/health', () => text(200, 'text/plain', 'ok')],
  ]);
  for (const [path, font] of WEB_FONTS) {
    pages.set(path, () => ({
      status: 200,
      headers: { 'Content-Type': 'font/woff2', 'Cache-Control': 'public, max-age=31536000' },
      body: font,
    }));
  }

  async function saveReading(name: SensorName, request: http.IncomingMessage): Promise<Answer> {
    try {
      readings[name] = { ...parseReading(await readBody(request)), receivedAt: Date.now() };
      return text(200, 'application/json', '{"ok":true}');
    } catch (error) {
      return text(400, 'application/json', JSON.stringify({ error: (error as Error).message }));
    }
  }

  async function answer(request: http.IncomingMessage): Promise<Answer> {
    const [path = '', search] = (request.url ?? '/').split('?');
    const sensor = SENSORS.get(path);
    if (request.method === 'POST' && sensor) return saveReading(sensor, request);
    const page = request.method === 'GET' ? pages.get(path) : undefined;
    return page ? page(new URLSearchParams(search)) : NOT_FOUND;
  }

  return http.createServer(async (request, response) => {
    let result: Answer;
    try {
      result = await answer(request);
    } catch (error) {
      console.error(error);
      result = text(500, 'text/plain', 'Internal error');
    }
    response.writeHead(result.status, result.headers);
    response.end(result.body);
  });
}
