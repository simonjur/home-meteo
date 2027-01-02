import type { Condition } from './types/weather.ts';

// Weather icons of 130 x 130 units with thick outlines or as solid shapes.
export interface IconColors {
  ink: string;
  paper: string; // color behind the icon
  isSolid: boolean;
}

const CLOUD = 'M35 88 a20 20 0 0 1 -1 -40 a27 27 0 0 1 51 -7 a24 24 0 0 1 12 47 z';
const LINE = 8;
const ALL_RAYS = [0, 1, 2, 3, 4, 5, 6, 7];

export function weatherIcon(condition: Condition, { ink, paper, isSolid }: IconColors): string {
  const fill = isSolid ? ink : paper;
  // The wide line in the color of the paper separates the cloud from the sun behind it.
  const cloud = (dy: number) =>
    `<g transform="translate(0 ${dy})" stroke-linejoin="round">`
    + `<path d="${CLOUD}" fill="${paper}" stroke="${paper}" stroke-width="${LINE + 9}"/>`
    + `<path d="${CLOUD}" fill="${fill}" stroke="${ink}" stroke-width="${isSolid ? 2 : LINE}"/></g>`;
  const strokes = (d: string) =>
    `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${LINE}" stroke-linecap="round"/>`;
  const sun = (cx: number, cy: number, radius: number, rays = ALL_RAYS) =>
    `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${fill}" stroke="${ink}" stroke-width="${LINE}"/>`
    + strokes(
      rays
        .map((ray) => {
          const point = (distance: number) =>
            `${(cx + Math.cos((ray * Math.PI) / 4) * distance).toFixed(1)} ${(cy + Math.sin((ray * Math.PI) / 4) * distance).toFixed(1)}`;
          return `M${point(radius + 13)}L${point(radius + 23)}`;
        })
        .join(''),
    );

  switch (condition) {
    case 'sun':
      return sun(65, 65, 28);
    case 'moon':
      return `<path d="M78 24 a42 42 0 1 0 28 60 a36 36 0 0 1 -28 -60 z" fill="${ink}"/>`;
    case 'partly':
      return sun(84, 46, 20, [0, 5, 6, 7]) + cloud(20); // without the rays behind the cloud
    case 'cloud':
      return cloud(2);
    case 'fog':
      return cloud(-16) + strokes('M22 90 H108 M32 105 H98 M22 120 H108');
    case 'rain':
      return cloud(-14) + strokes('M42 92 l-8 20 M68 92 l-8 20 M94 92 l-8 20');
    case 'snow':
      return (
        cloud(-14)
        + [
          [36, 94],
          [65, 94],
          [94, 94],
          [50, 114],
          [80, 114],
        ]
          .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.5" fill="${ink}"/>`)
          .join('')
      );
    case 'storm':
      return (
        cloud(-14)
        + `<polygon points="70,66 42,100 60,100 50,128 88,88 68,88 80,66" fill="${ink}" stroke="${paper}" stroke-width="5"/>`
      );
  }
}
