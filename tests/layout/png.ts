import { inflateSync } from 'node:zlib';

interface Image {
  width: number;
  height: number;
  pixels: Uint8Array; // one gray value for each pixel
}

// Reads the images of this server: 8-bit grayscale, every row without a filter.
export function decodePng(file: Buffer): Image {
  let width = 0;
  let height = 0;
  const data: Buffer[] = [];
  for (let offset = 8; offset < file.length;) {
    const length = file.readUInt32BE(offset);
    const type = file.toString('latin1', offset + 4, offset + 8);
    const content = file.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = content.readUInt32BE(0);
      height = content.readUInt32BE(4);
      if (content[8] !== 8 || content[9] !== 0) throw new Error('not an 8-bit grayscale PNG');
    }
    if (type === 'IDAT') data.push(content);
    offset += length + 12;
  }
  const rows = inflateSync(Buffer.concat(data));
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const start = y * (width + 1);
    if (rows[start] !== 0) throw new Error('unexpected PNG filter');
    pixels.set(rows.subarray(start + 1, start + 1 + width), y * width);
  }
  return { width, height, pixels };
}

// Number of pixels whose gray differs clearly. Small differences at the edges of shapes
// are normal between processors.
export function countDifferences(actual: Image, expected: Image): number {
  let count = 0;
  actual.pixels.forEach((value, index) => {
    if (Math.abs(value - expected.pixels[index]!) > 64) count += 1;
  });
  return count;
}
