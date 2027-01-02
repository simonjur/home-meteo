import { expect, test } from 'vitest';
import { renderPng } from '../src/png.ts';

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
