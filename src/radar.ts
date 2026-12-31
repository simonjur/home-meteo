import { inflateSync } from 'node:zlib';

// Precipitation radar of the Czech Hydrometeorological Institute (CHMI), CC BY 4.0.
// Format: https://opendata.chmi.cz/meteorology/weather/radar/radar_popis_cz.pdf

// One SVG path for each intensity, from light rain to storm, in image pixels.
export type RadarImage = string[];

export interface Radar {
  time: number; // end of the measurement in milliseconds
  now: RadarImage;
  inAnHour?: RadarImage | undefined;
}

const BASE_URL = 'https://opendata.chmi.cz/meteorology/weather/radar/composite';
const WIDTH = 680;
const HEIGHT = 460;
const LEVELS = 4;

const STEP_MS = 5 * 60 * 1000;
const PUBLISH_DELAY_MS = 75 * 1000;
const RETRY_MS = 60 * 1000;
const MAX_STEPS_BACK = 3;
const MAX_AGE_MS = 20 * 60 * 1000;

// Edges of the image in degrees. It uses the projection of web maps (EPSG:3857).
const WEST = 11.267;
const EAST = 20.77;
const NORTH = 52.167;
const SOUTH = 48.047;

const mercator = (latitude: number) => Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360));

export function toImagePoint(latitude: number, longitude: number): { x: number; y: number } {
  return {
    x: ((longitude - WEST) / (EAST - WEST)) * WIDTH,
    y: ((mercator(NORTH) - mercator(latitude)) / (mercator(NORTH) - mercator(SOUTH))) * HEIGHT,
  };
}

// Colors 195 down to 181 mean 4, 8, ... 60 dBZ. The paler colors 60 below them mark rain
// that does not reach the ground; it is left out, like all other colors.
export function levelFromColor(color: number): number {
  if (color < 181 || color > 195) return 0;
  const reflectivity = (196 - color) * 4;
  if (reflectivity < 8) return 0;
  if (reflectivity < 24) return 1; // up to about 1 mm/h
  if (reflectivity < 36) return 2; // up to about 5 mm/h
  if (reflectivity < 48) return 3; // up to about 30 mm/h
  return 4;
}

// Color numbers of an 8-bit PNG with a palette, the only kind CHMI publishes.
export function decodePng(file: Buffer): Uint8Array {
  const data: Buffer[] = [];
  for (let offset = 8; offset + 8 <= file.length;) {
    const length = file.readUInt32BE(offset);
    const type = file.toString('latin1', offset + 4, offset + 8);
    const content = file.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      const isExpected = content.readUInt32BE(0) === WIDTH && content.readUInt32BE(4) === HEIGHT
        && content[8] === 8 && content[9] === 3 && content[12] === 0;
      if (!isExpected) throw new Error('unexpected radar image format');
    }
    if (type === 'IDAT') data.push(content);
    offset += length + 12;
  }
  const rowLength = WIDTH + 1; // each row starts with its filter type
  const rows = inflateSync(Buffer.concat(data), { maxOutputLength: rowLength * HEIGHT });
  if (rows.length !== rowLength * HEIGHT) throw new Error('incomplete radar image');

  const pixels = new Uint8Array(WIDTH * HEIGHT);
  for (let y = 0; y < HEIGHT; y += 1) {
    const filter = rows[y * rowLength];
    for (let x = 0; x < WIDTH; x += 1) {
      const index = y * WIDTH + x;
      const left = x ? pixels[index - 1]! : 0;
      const up = y ? pixels[index - WIDTH]! : 0;
      const upLeft = x && y ? pixels[index - WIDTH - 1]! : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const toLeft = Math.abs(up - upLeft);
        const toUp = Math.abs(left - upLeft);
        const toUpLeft = Math.abs(left + up - 2 * upLeft);
        predicted = toLeft <= toUp && toLeft <= toUpLeft ? left : toUp <= toUpLeft ? up : upLeft;
      }
      pixels[index] = rows[y * rowLength + 1 + x]! + predicted;
    }
  }
  return pixels;
}

// Finds a file by the end of its name in an uncompressed TAR archive.
export function readTar(archive: Buffer, nameEnd: string): Buffer | undefined {
  for (let offset = 0; offset + 512 <= archive.length;) {
    const field = (start: number, length: number) =>
      archive.toString('latin1', offset + start, offset + start + length).replace(/\0.*$/s, '').trim();
    const size = parseInt(field(124, 12) || '0', 8);
    if (!(size >= 0)) throw new Error('broken TAR archive');
    if (field(0, 100).endsWith(nameEnd)) return archive.subarray(offset + 512, offset + 512 + size);
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return undefined;
}

// Neighbors of the same level in a row are joined into one rectangle.
export function toRadarImage(levelAt: (x: number, y: number) => number): RadarImage {
  const paths = Array<string>(LEVELS).fill('');
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH;) {
      const level = levelAt(x, y);
      let end = x + 1;
      while (end < WIDTH && levelAt(end, y) === level) end += 1;
      // Slightly higher than a row, so no white lines show between the rows.
      if (level) paths[level - 1] += `M${x} ${y}h${end - x}v1.05h-${end - x}z`;
      x = end;
    }
  }
  return paths;
}

function parseImage(png: Buffer): RadarImage {
  const pixels = decodePng(png);
  return toRadarImage((x, y) => levelFromColor(pixels[y * WIDTH + x]!));
}

async function download(path: string): Promise<Buffer | null> {
  const response = await fetch(`${BASE_URL}/${path}`, { signal: AbortSignal.timeout(15000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// The same radar without a forecast is still useful.
async function downloadForecast(stamp: string): Promise<RadarImage | undefined> {
  try {
    const archive = await download(`fct_maxz/png_masked/pacz2gmaps3.fct_z_max.${stamp}.ft60s10.tar`);
    const png = archive && readTar(archive, '.60.png');
    return png ? parseImage(png) : undefined;
  } catch (error) {
    console.error('Radar forecast failed:', error instanceof Error ? error.message : error);
    return undefined;
  }
}

export function startRadar(): () => Radar | null {
  let latest: Radar | null = null;

  async function refresh(): Promise<void> {
    const newest = Math.floor(Date.now() / STEP_MS) * STEP_MS;
    try {
      for (let time = newest; time >= newest - MAX_STEPS_BACK * STEP_MS && time > (latest?.time ?? 0); time -= STEP_MS) {
        const stamp = new Date(time).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+):(\d+).*$/, '$1$2$3.$4$5'); // UTC
        const png = await download(`maxz/png_masked/pacz2gmaps3.z_max3d.${stamp}.0.png`);
        if (png) {
          latest = { time, now: parseImage(png), inAnHour: await downloadForecast(stamp) };
          break;
        }
      }
    } catch (error) {
      console.error('Radar update failed:', error instanceof Error ? error.message : error);
    }
    const isCurrent = latest?.time === newest;
    setTimeout(refresh, isCurrent ? newest + STEP_MS + PUBLISH_DELAY_MS - Date.now() : RETRY_MS).unref();
  }

  refresh();
  return () => (latest && Date.now() - latest.time < MAX_AGE_MS ? latest : null);
}
