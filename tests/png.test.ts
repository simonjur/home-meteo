import { expect, test } from 'vitest';
import { renderAgePng, renderPng } from '../src/png.ts';
import { decodePng } from './layout/png.ts';

test.each([
  [undefined, 1072, 1448],
  [{ width: 758, height: 1024 }, 758, 1024],
])('exports an 8-bit grayscale PNG of the exact size', (viewport, width, height) => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  const png = renderPng(state, viewport, { style: 'poster', rotation: 90, language: 'en' });
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width, height]);
  expect([png[24], png[25]]).toEqual([8, 0]); // bit depth, grayscale
});

test.each(
  [
    [1072, 1448, 0],
    [1072, 1448, 90],
    [1072, 1448, 270],
    [1448, 1072, 0],
    [600, 1400, 0],
    [1400, 600, 90],
    [1400, 600, 270], // with free space around the drawing
  ].flatMap(([width, height, rotation]) =>
    [1, 2].map((board) => [width, height, rotation, board] as [number, number, 0 | 90 | 270, number]),
  ),
)(
  'the age in %i x %i rotated by %i on board %i is the only change in the whole image',
  (width, height, rotation, board) => {
    const state = {
      now: new Date(),
      timeZone: 'UTC',
      nextUpdate: 10,
      indoor: {},
      outdoor: {},
      weather: {},
      outdoorSource: 'none' as const,
    };
    const options = {
      style: 'tiles',
      rotation,
      language: 'en',
      board,
      battery: { level: 50, charging: true },
      age: 7,
    } as const;
    const viewport = { width, height };
    const { png, area } = renderAgePng(state, viewport, options)!;
    const note = decodePng(png);
    const before = decodePng(renderPng(state, viewport, { ...options, age: 0 }));
    const after = decodePng(renderPng(state, viewport, options));
    expect([note.width, note.height]).toEqual([area.width, area.height]);
    expect(area.width * area.height).toBeLessThan(width * height * 0.03);
    const isInside = (x: number, y: number) =>
      x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height;
    let wrong = 0;
    let changed = 0;
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const index = y * width + x;
        if (isInside(x, y)) {
          if (note.pixels[(y - area.y) * area.width + x - area.x] !== after.pixels[index]) wrong += 1;
          if (before.pixels[index] !== after.pixels[index]) changed += 1;
        } else if (before.pixels[index] !== after.pixels[index]) wrong += 1;
      }
    }
    expect(wrong).toBe(0);
    expect(changed).toBeGreaterThan(0);
  },
);

test('there is no age during the day', () => {
  const state = {
    now: new Date(),
    timeZone: 'UTC',
    indoor: {},
    outdoor: {},
    weather: {},
    outdoorSource: 'none' as const,
  };
  expect(renderAgePng(state, undefined, { style: 'tiles', rotation: 0, language: 'en' })).toBeUndefined();
});
