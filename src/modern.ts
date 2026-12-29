import type { Reading, Style } from './style.ts';
import { box, format, text } from './svg.ts';

// Clean look with heavy Inter digits and small raised units.

const CAP_HEIGHT = 0.727; // height of Inter digits relative to the font size
const UNIT_SCALE = 0.4;
const UNIT_GAP = 0.03;

// Widest digit of Inter ExtraBold is used for all digits, so the size stays stable.
const charWidth = (char: string) => (char === '.' || char === ':' ? 0.353 : char === '-' ? 0.471 : 0.692);
const valueWidth = (value: string) => value.split('').reduce((sum, char) => sum + charWidth(char), 0);

function value(content: string, unit: string, x: number, baseline: number, size: number, anchor: 'start' | 'end' = 'start'): string {
  const unitSize = size * UNIT_SCALE;
  const raise = (size - unitSize) * CAP_HEIGHT;
  const suffix = unit
    && `<tspan font-size="${unitSize.toFixed(1)}" font-weight="700" dx="${(size * UNIT_GAP).toFixed(1)}" dy="${(-raise).toFixed(1)}">${unit}</tspan>`;
  return `<text x="${x}" y="${baseline.toFixed(1)}" font-size="${size.toFixed(1)}" font-weight="800" text-anchor="${anchor}">${content}${suffix}</text>`;
}

const humidity = (reading: Partial<Reading>) => format(reading.humidity);
const temperature = (reading: Partial<Reading>) => format(reading.temperature, 1);

export const modern: Style = {
  fontFamily: 'Inter, Amazon Ember, Helvetica, Arial, sans-serif',
  css: [700, 800].map((weight) =>
    `@font-face { font-family: Inter; font-weight: ${weight}; src: url(fonts/inter-latin-${weight}-normal.woff2) format('woff2'); }`).join('\n'),
  maxStretch: 24,
  label: (content) => content.charAt(0) + content.slice(1).toLowerCase(),

  clock(parts, stretch) {
    const middle = (120 + stretch) / 2;
    return box(8, 0, 584, 120 + stretch)
      + text('Time', 22, 26, 18)
      + value(parts.time, '', 20, middle + 49, 98)
      + text(parts.weekday, 578, middle - 10, 36, 'end')
      + text(parts.date, 578, middle + 36, 34, 'end');
  },

  climate(label, reading, other, stretch) {
    // Largest size at which the humidity and temperature of both rows fit side by side.
    const widest = Math.max(...[reading, other].map((row) =>
      valueWidth(humidity(row)) + valueWidth(temperature(row)))) + 2 * UNIT_GAP + 0.41 + 0.473;
    const size = Math.min((84 + stretch) / CAP_HEIGHT, 464 / widest);
    const baseline = 26 + (84 + stretch + size * CAP_HEIGHT) / 2;
    return box(8, 4, 66, 34)
      + text(this.label(label), 41, 29, 22, 'middle')
      + text('Humidity', 100, 16, 18)
      + value(humidity(reading), '%', 98, baseline, size)
      + text('Temperature', 584, 16, 18, 'end')
      + value(temperature(reading), '°C', 586, baseline, size, 'end');
  },

  pressure: (content, right, y) => value(content, 'hPa', right + 64, y + 52, 62, 'end'),
};
