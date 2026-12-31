import { readFileSync } from 'node:fs';
import http from 'node:http';
import { parseLanguage } from './i18n/index.ts';
import { renderPng } from './png.ts';
import { fillHistory, startPrometheus } from './prometheus.ts';
import { startRadar, toRadarImage } from './radar.ts';
import { renderDevicePage, renderPage, renderScreen } from './render.ts';
import { startWeather } from './weather.ts';
import type { Reading } from './styles/types.ts';
import type { DisplayOptions, ScreenState, Viewport } from './types/display.ts';
import type { PrometheusValues } from './types/prometheus.ts';
import type { Radar } from './types/radar.ts';
import type { Weather } from './types/weather.ts';

type SensorName = 'in' | 'out';
type StoredReading = Reading & { receivedAt: number };

// Real environment variables take precedence over the .env file.
try {
  process.loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const { env } = process;
const PORT = env.PORT || 3000;
const DEMO = env.DEMO === '1';
const language = parseLanguage(env.LANGUAGE);
const timeZone = env.TZ || 'Europe/Prague';
const READING_MAX_AGE_MS = 60 * 60 * 1000;
const MAX_BODY_BYTES = 10 * 1024;

const DEMO_WEATHER: Weather = {
  temperature: 23, humidity: 68, pressure: 1010.8, min: 14.2, max: 24.6, now: 'rain', next: 'partly',
  history: [1007, 1007, 1006, 1008, 1009, 1008, 1009, 1008, 1010.8],
  temperatureHistory: [16, 15.5, 15, 14.6, 14.2, 14.5, 15.8, 17.5, 19, 20.6, 22, 23.4, 24.3, 24.6, 24.2, 23],
  humidityHistory: [80, 82, 84, 86, 88, 86, 80, 74, 68, 62, 58, 55, 54, 56, 61, 68],
  location: { latitude: 49.868, longitude: 16.313 },
  days: [
    { condition: 'rain', min: 14, max: 23, rain: 4.2, rainChance: 80 },
    { condition: 'partly', min: 12, max: 22, rain: 0.3, rainChance: 25 },
    { condition: 'sun', min: 11, max: 25, rain: 0, rainChance: 5 },
    { condition: 'storm', min: 15, max: 27, rain: 12.5, rainChance: 90 },
    { condition: 'cloud', min: 13, max: 19, rain: 0.8, rainChance: 40 },
  ].map((day, index) => ({ ...day, start: new Date().setHours(0, 0, 0, 0) + index * 86400000 }) as Weather['days'][number]),
};

const getWeather = DEMO ? () => DEMO_WEATHER : startWeather({
  city: env.CITY || 'Litomyšl',
  country: env.COUNTRY || 'CZ',
  timeZone,
  latitude: env.LATITUDE,
  longitude: env.LONGITUDE,
});

// Two round showers that move to the east.
function demoRadar(): Radar {
  const image = (shift: number) => toRadarImage((x, y) => {
    const distance = Math.min(Math.hypot(x - 180 - shift, (y - 230) * 1.4), Math.hypot(x - 330 - shift, (y - 320) * 2) * 1.5);
    return distance < 12 ? 4 : distance < 28 ? 3 : distance < 50 ? 2 : distance < 85 ? 1 : 0;
  });
  return { time: Math.floor(Date.now() / 300000) * 300000, now: image(0), inAnHour: image(60) };
}

// The radar covers only Czechia.
const getRadar: () => Radar | null | undefined = (env.COUNTRY || 'CZ').toUpperCase() !== 'CZ' ? () => undefined : DEMO ? demoRadar : startRadar();

const getSensors: () => Partial<PrometheusValues> = DEMO || !env.PROMETHEUS_URL ? () => ({}) : startPrometheus({
  url: env.PROMETHEUS_URL,
  indoorTemperature: env.PROM_IN_TEMPERATURE,
  indoorHumidity: env.PROM_IN_HUMIDITY,
  outdoorTemperature: env.PROM_OUT_TEMPERATURE,
  outdoorHumidity: env.PROM_OUT_HUMIDITY,
  pressure: env.PROM_PRESSURE,
});

const FONTS = new Map([700, 800].map((weight) => {
  const name = `inter-${weight}.woff2`;
  return [`/fonts/${name}`, readFileSync(new URL(`./fonts/${name}`, import.meta.url))];
}));

const readings: Partial<Record<SensorName, StoredReading>> = {};

function getReading(name: SensorName): StoredReading | null {
  const reading = readings[name];
  return reading && Date.now() - reading.receivedAt < READING_MAX_AGE_MS ? reading : null;
}

// Each value uses the best available source: posted reading, Prometheus, online weather.
function getState(): ScreenState {
  const weather: Partial<Weather> = getWeather() ?? {};
  const sensors = getSensors();
  const indoor = getReading('in');
  const outdoor = getReading('out');
  let { pressure, history } = weather;
  if (sensors.pressure !== undefined) {
    history = fillHistory(sensors.pressureHistory ?? Array<null>(9).fill(null), sensors.pressure, history ?? [], pressure ?? sensors.pressure);
    pressure = sensors.pressure;
    history[history.length - 1] = pressure;
  }
  return {
    now: new Date(),
    timeZone,
    indoor: indoor ?? (DEMO ? { temperature: 19.8, humidity: 65 } : {
      temperature: sensors.indoorTemperature,
      humidity: sensors.indoorHumidity,
    }),
    outdoor: outdoor ?? {
      temperature: sensors.outdoorTemperature ?? weather.temperature,
      humidity: sensors.outdoorHumidity ?? weather.humidity,
    },
    outdoorSource: outdoor ? 'sensor' : sensors.outdoorTemperature !== undefined ? 'prometheus' : DEMO ? 'demo' : weather.temperature !== undefined ? 'online' : 'none',
    weather: {
      ...weather,
      min: sensors.outdoorMin ?? weather.min,
      max: sensors.outdoorMax ?? weather.max,
      pressure,
      history,
    },
    radar: getRadar(),
    outdoorHistory: {
      temperature: sensors.temperatureHistory ?? weather.temperatureHistory ?? [],
      humidity: sensors.humidityHistory ?? weather.humidityHistory ?? [],
    },
  };
}

const isInRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;

function parseReading(body: string): StoredReading {
  const { temperature, humidity } = (JSON.parse(body) ?? {}) as Record<string, unknown>;
  if (!isInRange(temperature, -99, 99)) {
    throw new Error('temperature must be a number from -99 to 99');
  }
  if (!isInRange(humidity, 0, 100)) {
    throw new Error('humidity must be a number from 0 to 100');
  }
  return { temperature, humidity, receivedAt: Date.now() };
}

function parseBoard(query: URLSearchParams): number | undefined {
  const board = query.get('board');
  return board && /^-?\d{1,6}$/.test(board) ? Number(board) : undefined;
}

function parseBattery(query: URLSearchParams): DisplayOptions['battery'] {
  const value = query.get('battery');
  const level = Number(value);
  return value && isInRange(level, 0, 100) ? { level, charging: query.get('charging') === '1' } : undefined;
}

// The address is drawn on the display, so only digits and dots are accepted.
function parseNetwork(query: URLSearchParams): DisplayOptions['network'] {
  const ip = /^\d{1,3}(\.\d{1,3}){3}$/.exec(query.get('ip') ?? '')?.[0];
  const signal = query.get('wifi');
  const wifi = signal && isInRange(Number(signal), 0, 100) ? Number(signal) : undefined;
  return ip || wifi !== undefined ? { ip, wifi } : undefined;
}

function parseOptions(query: URLSearchParams): DisplayOptions {
  const rotate = query.get('rotate');
  return {
    style: query.get('style') === 'modern' ? 'modern' : 'garni',
    language,
    board: parseBoard(query),
    battery: parseBattery(query),
    network: parseNetwork(query),
    rotation: rotate === '90' ? 90 : rotate === '270' ? 270 : 0,
  };
}

// The limit also keeps PNG images at a size the server can render quickly.
function parseViewport(query: URLSearchParams): Viewport | undefined {
  const width = Math.round(Number(query.get('w')));
  const height = Math.round(Number(query.get('h')));
  return isInRange(width, 100, 4000) && isInRange(height, 100, 4000) ? { width, height } : undefined;
}

async function readBody(request: http.IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of request.setEncoding('utf8')) {
    body += chunk;
    if (body.length > MAX_BODY_BYTES) throw new Error('body too large');
  }
  return body;
}

const server = http.createServer(async (request, response) => {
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
        readings[sensor] = parseReading(await readBody(request));
      } catch (error) {
        return send(400, 'application/json', JSON.stringify({ error: (error as Error).message }));
      }
      return send(200, 'application/json', '{"ok":true}');
    }
    if (request.method === 'GET' && path === '/') return send(200, 'text/html', renderPage(getState(), parseOptions(query)));
    if (request.method === 'GET' && path === '/screen') return send(200, 'text/html', renderScreen(getState(), parseViewport(query), parseOptions(query)));
    if (request.method === 'GET' && path === '/screen.png') {
      const png = renderPng(getState(), parseViewport(query), parseOptions(query));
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

server.listen(PORT, () => console.log(`Meteostation listening on port ${PORT}`));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
