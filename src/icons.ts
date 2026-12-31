import { box, text } from './svg.ts';
import type { Maybe } from './types/display.ts';
import type { Condition } from './types/weather.ts';

// Weather icons, 130 x 130 units.

const CLOUD = 'M35 88 a20 20 0 0 1 -1 -40 a27 27 0 0 1 51 -7 a24 24 0 0 1 12 47 z';

const cloud = (dy = 0) =>
  `<path transform="translate(0 ${dy})" d="${CLOUD}" fill="#fff" stroke="#000" stroke-width="5" stroke-linejoin="round"/>`;

function sun(cx: number, cy: number, radius: number): string {
  let rays = '';
  for (let i = 0; i < 12; i += 1) {
    const angle = (i * Math.PI) / 6;
    const point = (distance: number) =>
      [cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance].map((n) => n.toFixed(1));
    const [x1, y1] = point(radius + 8);
    const [x2, y2] = point(radius + 20);
    rays += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  return `<g fill="#fff" stroke="#000" stroke-width="5"><circle cx="${cx}" cy="${cy}" r="${radius}"/>${rays}</g>`;
}

const strokes = (d: string) =>
  `<path d="${d}" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;

const ICONS: Record<Condition, () => string> = {
  sun: () => sun(65, 65, 26),
  moon: () => '<path d="M78 24 a42 42 0 1 0 28 60 a36 36 0 0 1 -28 -60 z"/>',
  partly: () => sun(78, 48, 22) + cloud(18),
  cloud: () => cloud(4),
  fog: () => cloud(-14) + strokes('M22 88 H108 M32 101 H98 M22 114 H108'),
  rain: () => cloud(-12) + strokes('M36 88 l-5 11 M58 88 l-5 11 M80 88 l-5 11 M102 88 l-5 11 M47 106 l-5 11 M69 106 l-5 11 M91 106 l-5 11'),
  snow: () => cloud(-12) + [[36, 92], [65, 92], [94, 92], [50, 110], [80, 110]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join(''),
  storm: () => cloud(-12) + '<polygon points="68,70 46,98 62,98 54,122 84,90 67,90 78,70" stroke="#fff" stroke-width="3"/>',
};

export function weatherIcon(condition: Maybe<Condition>): string {
  return condition ? ICONS[condition]() : text('--', 65, 78, 40, 'middle');
}

export function weatherBox(condition: Maybe<Condition>, x: number, y: number): string {
  return `${box(x, y, 130, 130)}<g transform="translate(${x} ${y})">${weatherIcon(condition)}</g>`;
}
