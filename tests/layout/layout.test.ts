import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { createApp } from '../../src/app.ts';
import type { Language } from '../../src/i18n/types.ts';
import type { Night } from '../../src/night.ts';
import { listen } from '../listen.ts';
import { NOW, radar, sensors, weather } from '../providers.ts';
import { countDifferences, decodePng } from './png.ts';

// Starts the server with sample data and compares every board with an approved image.
// After an intended change of the layout run "npm run test:update-layout" and look at the
// changed images before committing them.
const EXPECTED = join(import.meta.dirname, 'expected');
const ACTUAL = join(import.meta.dirname, 'actual'); // images of failed tests, not in git
const UPDATE = process.env.UPDATE_LAYOUT === '1';
const MAX_DIFFERENT_PIXELS = 50; // of about 1.5 million

const BOARDS = ['weather', 'outdoor', 'forecast', 'radar', 'radar-country', 'air'];
const STATUS = 'battery=82&charging=1&ip=192.168.1.20&wifi=80';

interface LayoutCase {
  name: string;
  language: Language;
  query: string;
  boards: string[];
  night?: Night;
}

describe.each<LayoutCase>([
  { name: 'portrait-en', language: 'en', query: STATUS, boards: BOARDS },
  { name: 'landscape-cs', language: 'cs', query: 'w=1448&h=1072', boards: BOARDS },
  {
    name: 'night-portrait-cs',
    language: 'cs',
    query: 'age=10',
    boards: ['weather', 'air'],
    night: { start: 0, end: 0, interval: 15 },
  },
  {
    name: 'night-landscape-en',
    language: 'en',
    query: 'w=1448&h=1072&age=10',
    boards: ['weather', 'air'],
    night: { start: 0, end: 0, interval: 15 },
  },
] satisfies LayoutCase[])('$name', ({ name, language, query, boards, night }) => {
  let server: Server;
  let address: string;

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    server = createApp({
      language,
      timeZone: 'Europe/Prague',
      night,
      getWeather: () => weather,
      getSensors: () => sensors,
      getRadar: () => radar,
    });
    address = await listen(server);
  });

  afterAll(() => {
    server.close();
    server.closeAllConnections();
    vi.useRealTimers();
  });

  test.each(
    ['tiles', 'poster', 'timetable'].flatMap((style) =>
      boards.map((board) => ({ style, board, number: BOARDS.indexOf(board) + 1 })),
    ),
  )('$style $board', async ({ style, board, number }) => {
    const response = await fetch(`${address}/screen.png?style=${style}&board=${number}&${query}`);
    expect(response.status).toBe(200);
    const png = Buffer.from(await response.arrayBuffer());

    const file = `${name}-${style}-${board}.png`;
    const expectedFile = join(EXPECTED, file);
    if (UPDATE) {
      writeFileSync(expectedFile, png);
      return;
    }
    expect(existsSync(expectedFile), `missing ${expectedFile}, run "npm run test:update-layout"`).toBe(true);

    const actual = decodePng(png);
    const expected = decodePng(readFileSync(expectedFile));
    const isSameSize = actual.width === expected.width && actual.height === expected.height;
    const differences = isSameSize ? countDifferences(actual, expected) : Infinity;
    if (differences > MAX_DIFFERENT_PIXELS) {
      mkdirSync(ACTUAL, { recursive: true });
      writeFileSync(join(ACTUAL, file), png);
    }
    expect(
      differences,
      `different pixels, compare tests/layout/actual/${file} with expected/${file}`,
    ).toBeLessThanOrEqual(MAX_DIFFERENT_PIXELS);
  });
});
