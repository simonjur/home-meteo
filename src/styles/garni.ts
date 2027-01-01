import { box, format, pill, text } from '../svg.ts';
import type { Style } from './types.ts';

// LCD look of the original Garni weather station.

// Seven-segment digits, each 50 x 100 units.
const SEGMENTS: Record<string, string> = {
  a: '5,0 45,0 34,11 16,11',
  b: '48,3 48,48 43,48 37,42 37,14',
  c: '48,52 48,97 37,86 37,58 43,52',
  d: '16,89 34,89 45,100 5,100',
  e: '2,52 7,52 13,58 13,86 2,97',
  f: '2,3 13,14 13,42 7,48 2,48',
  g: '10,50 16,44.5 34,44.5 40,50 34,55.5 16,55.5',
};
const GLYPHS: Record<string, string> = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc',
  5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g',
};
const DIGIT_ADVANCE = 63;
const DOT_ADVANCE = 24;

const advance = (char: string) => (char === '.' || char === ':' ? DOT_ADVANCE : DIGIT_ADVANCE);

function digits(value: string, x: number, y: number, height: number, align: 'left' | 'right' = 'left', stretch = 0): string {
  const scale = height / 100;
  const chars = value.split('');
  const width = chars.reduce((sum, char) => sum + advance(char), 0) * scale;
  let offset = 0;
  let shapes = '';
  for (const char of chars) {
    if (char === '.') {
      shapes += `<rect x="${offset}" y="88" width="12" height="12"/>`;
    } else if (char === ':') {
      shapes += `<rect x="${offset}" y="25" width="12" height="12"/><rect x="${offset}" y="63" width="12" height="12"/>`;
    } else {
      for (const segment of GLYPHS[char] || '') {
        shapes += `<polygon transform="translate(${offset} 0)" points="${SEGMENTS[segment]}"/>`;
      }
    }
    offset += advance(char);
  }
  const left = align === 'right' ? x - width : x;
  return `<g transform="translate(${left} ${y}) scale(${scale} ${(height + stretch) / 100})" shape-rendering="crispEdges">${shapes}</g>`;
}

export const garni: Style = {
  fontFamily: 'Amazon Ember, Helvetica, Arial, sans-serif',
  css: '',
  maxStretch: 70,
  label: (content) => content,
  title: (content) => content.toUpperCase(),

  clock(texts, parts, stretch) {
    return box(8, 0, 584, 120 + stretch)
      + text(texts.time, 22, 26, 18)
      + digits(parts.time, 90, 20, 84, 'left', stretch)
      + text(parts.weekdayShort.toUpperCase(), 578, 50, 40, 'end')
      + digits(parts.date, 580, 68 + stretch, 36, 'right');
  },

  climate(texts, label, reading, _other, stretch) {
    return pill(label, 14)
      + text(texts.humidity, 100, 16, 16)
      + digits(format(reading.humidity), 100, 26, 84, 'left', stretch)
      + text('%', 266, 48, 26)
      + text('RH', 266, 109 + stretch, 18)
      + text(texts.temperatureShort, 540, 16, 16, 'end')
      + digits(format(reading.temperature, 1), 550, 26, 84, 'right', stretch)
      + text('°C', 554, 48, 26);
  },

  // The LCD has no comma.
  number: (value, unit, right, top, height) =>
    digits(value.replace(',', '.'), right - height * 0.28, top, height, 'right')
    + text(unit, right, top + height * 0.4, height * 0.6, 'end'),

  pressure: (_texts, value, right, y) => digits(value, right, y, 56, 'right') + text('hPa', right + 10, y + 56, 22),
};
