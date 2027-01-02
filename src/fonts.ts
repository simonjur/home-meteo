import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The fonts in src/fonts. The web page uses the WOFF2 files and the PNG the TTF files.
const FONTS = [
  { file: 'inter-700', family: 'Inter', weight: 700 },
  { file: 'inter-800', family: 'Inter', weight: 800 },
  { file: 'barlow-600', family: 'Barlow Condensed', weight: 600 },
  { file: 'barlow-700', family: 'Barlow Condensed', weight: 700 },
] as const;

export type FontFamily = (typeof FONTS)[number]['family'];

const pathOf = (name: string) => fileURLToPath(new URL(`./fonts/${name}`, import.meta.url));

export const TTF_FILES = FONTS.map(({ file }) => pathOf(`${file}.ttf`));

// Web fonts by their address on the server.
export const WEB_FONTS = new Map(
  FONTS.map(({ file }) => [`/fonts/${file}.woff2`, readFileSync(pathOf(`${file}.woff2`))]),
);

export const fontCss = (family: FontFamily) =>
  FONTS.filter((font) => font.family === family)
    .map(
      ({ file, weight }) =>
        `@font-face { font-family: '${family}'; font-weight: ${weight}; src: url(fonts/${file}.woff2) format('woff2'); }`,
    )
    .join('\n');

// Widths of all characters relative to the font size, from the tables of a TTF file.
function readWidths(file: Buffer): Map<number, number> {
  const tables = new Map<string, number>();
  for (let i = 0; i < file.readUInt16BE(4); i += 1) {
    tables.set(file.toString('latin1', 12 + i * 16, 16 + i * 16), file.readUInt32BE(12 + i * 16 + 8));
  }
  const unitsPerEm = file.readUInt16BE(tables.get('head')! + 18);
  const metricCount = file.readUInt16BE(tables.get('hhea')! + 34);
  const widthOf = (glyph: number) =>
    file.readUInt16BE(tables.get('hmtx')! + Math.min(glyph, metricCount - 1) * 4) / unitsPerEm;

  // All four files have the characters in a subtable of format 4, which lists ranges.
  const cmap = tables.get('cmap')!;
  const ranges = cmap + file.readUInt32BE(cmap + 8);
  if (file.readUInt16BE(ranges) !== 4) throw new Error('unexpected font format');
  const size = file.readUInt16BE(ranges + 6); // two bytes for each range
  const widths = new Map<number, number>();
  for (let i = 0; i < size; i += 2) {
    const end = file.readUInt16BE(ranges + 14 + i);
    const start = file.readUInt16BE(ranges + 16 + size + i);
    const delta = file.readUInt16BE(ranges + 16 + 2 * size + i);
    const offsetAt = ranges + 16 + 3 * size + i;
    const offset = file.readUInt16BE(offsetAt);
    for (let code = start; code <= end && code !== 0xffff; code += 1) {
      const glyph = offset ? file.readUInt16BE(offsetAt + offset + (code - start) * 2) : code;
      widths.set(code, widthOf((glyph + delta) & 0xffff));
    }
  }
  return widths;
}

const WIDTHS = new Map(
  FONTS.map(({ file, family, weight }) => [`${family} ${weight}`, readWidths(readFileSync(pathOf(`${file}.ttf`)))]),
);

export function textWidth(content: string, size: number, family: FontFamily, weight: number): number {
  const widths = WIDTHS.get(`${family} ${weight}`);
  let width = 0;
  for (const char of content) width += widths?.get(char.codePointAt(0)!) ?? 0.6;
  return width * size;
}
