import { Resvg } from '@resvg/resvg-js';
import { expect, test } from 'vitest';
import { TTF_FILES, textWidth } from '../src/fonts.ts';

// The layout relies on these widths, so they are compared with what the renderer draws.
// Bars on both sides make the space around the letters count.
test.each([
  ['Inter', 700],
  ['Inter', 800],
  ['Barlow Condensed', 600],
  ['Barlow Condensed', 700],
] as const)('measures text in %s %i', (family, weight) => {
  const drawnWidth = (content: string) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="200"><text x="50" y="100" font-size="100" font-family="${family}" font-weight="${weight}">|${content}|</text></svg>`;
    return new Resvg(svg, { font: { loadSystemFonts: false, fontFiles: TTF_FILES } }).getBBox()!.width;
  };
  for (const content of ['0123456789', 'Humidity', 'Předpověď', '68%', '-12.5°']) {
    const expected = drawnWidth(content) - drawnWidth('');
    expect(Math.abs(textWidth(content, 100, family, weight) - expected), content).toBeLessThan(expected * 0.04); // kerning is ignored
  }
});

test('estimates characters that are not in the font', () => {
  expect(textWidth('\u4e2d\u4e2d', 10, 'Inter', 700)).toBe(12);
});
