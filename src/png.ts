import { Resvg } from '@resvg/resvg-js';
import { crc32, deflateSync } from 'node:zlib';
import { TTF_FILES } from './fonts.ts';
import { findAgeArea, renderScreen } from './render.ts';
import type { Area } from './draw.ts';
import type { DisplayOptions, ScreenState, Viewport } from './types/display.ts';

// Full screen of the Kindle 11th generation.
const KINDLE_SCREEN: Viewport = { width: 1072, height: 1448 };

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const result = Buffer.alloc(body.length + 8);
  result.writeUInt32BE(data.length, 0);
  body.copy(result, 4);
  result.writeUInt32BE(crc32(body), body.length + 4);
  return result;
}

// Kindle image tools expect 8-bit grayscale without transparency. The drawing has no
// colors, so the red channel is already the gray value.
// Only the given area of the image is kept.
function encodeGrayscale(rgba: Buffer, imageWidth: number, { x: left, y: top, width, height }: Area): Buffer {
  const rows = Buffer.alloc((width + 1) * height); // each row starts with filter type 0
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      rows[y * (width + 1) + 1 + x] = rgba[((top + y) * imageWidth + left + x) * 4] ?? 255;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth; the remaining zero bytes mean grayscale, not interlaced
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function draw(screen: string, { width, height }: Viewport, area: Area): Buffer {
  const svg = screen.replace('width="100%" height="100%"', `width="${width}" height="${height}"`);
  const image = new Resvg(svg, {
    background: '#fff',
    font: { loadSystemFonts: false, fontFiles: TTF_FILES, defaultFontFamily: 'Inter' },
  }).render();
  return encodeGrayscale(image.pixels, image.width, area);
}

export function renderPng(state: ScreenState, viewport = KINDLE_SCREEN, options?: DisplayOptions): Buffer {
  return draw(renderScreen(state, viewport, options), viewport, { x: 0, y: 0, ...viewport });
}

// Only the age of the data in the same image, and its place there. Undefined during the day.
export function renderAgePng(
  state: ScreenState,
  viewport = KINDLE_SCREEN,
  options: DisplayOptions,
): { png: Buffer; area: Area } | undefined {
  const svg = renderScreen(state, viewport, options);
  const area = findAgeArea(svg, viewport, options.rotation);
  return area && { png: draw(svg, viewport, area), area };
}
