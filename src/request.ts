import { DEFAULT_STYLE, isStyleName } from './styles.ts';
import type { Language } from './i18n/types.ts';
import type { DisplayOptions, Reading, Rotation, Viewport } from './types/display.ts';

// Reads and checks everything that clients send. Invalid options are ignored.

const isInRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;

export function parseReading(body: string): Reading {
  const { temperature, humidity } = (JSON.parse(body) ?? {}) as Record<string, unknown>;
  if (!isInRange(temperature, -99, 99)) {
    throw new Error('temperature must be a number from -99 to 99');
  }
  if (!isInRange(humidity, 0, 100)) {
    throw new Error('humidity must be a number from 0 to 100');
  }
  return { temperature, humidity };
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

function parseAge(query: URLSearchParams): number | undefined {
  const age = query.get('age') ?? '';
  return /^\d{1,3}$/.test(age) ? Number(age) : undefined;
}

function parseRotation(query: URLSearchParams): Rotation {
  const rotate = query.get('rotate');
  if (rotate === '90') return 90;
  return rotate === '270' ? 270 : 0;
}

export function parseOptions(query: URLSearchParams, language: Language): DisplayOptions {
  const style = query.get('style');
  return {
    style: isStyleName(style) ? style : DEFAULT_STYLE,
    language,
    board: parseBoard(query),
    battery: parseBattery(query),
    network: parseNetwork(query),
    age: parseAge(query),
    rotation: parseRotation(query),
  };
}

// The limit also keeps PNG images at a size the server can render quickly.
export function parseViewport(query: URLSearchParams): Viewport | undefined {
  const width = Math.round(Number(query.get('w')));
  const height = Math.round(Number(query.get('h')));
  return isInRange(width, 100, 4000) && isInRange(height, 100, 4000) ? { width, height } : undefined;
}
