import { label } from './draw.ts';
import { textWidth } from './fonts.ts';
import type { Style } from './styles.ts';
import type { Battery, Network } from './types/display.ts';

// Bottom line of all boards: battery on the left, dots for the boards in the middle,
// address and Wi-Fi signal on the right.

export const FOOTER_HEIGHT = 32;
const MARGIN = 21;

function batteryStatus(style: Style, { level, charging }: Battery, y: number, size: number): string {
  const text = `${Math.round(level)}%`;
  const boltX = MARGIN + 42 + textWidth(text, size, style.family, style.labelWeight);
  return (
    `<rect x="${MARGIN}" y="${y - 13}" width="28" height="13" rx="3" fill="none" stroke="#000" stroke-width="2"/>`
    + `<rect x="${MARGIN + 29}" y="${y - 9}" width="3" height="5"/>`
    + `<rect x="${MARGIN + 3}" y="${y - 10}" width="${(level * 0.22).toFixed(1)}" height="7"/>`
    + label(style, text, MARGIN + 38, y, size)
    + (charging
      ? `<polygon transform="translate(${boltX.toFixed(1)} ${y - 14}) scale(0.9)" points="9,-1 0,9 5,9 3,17 12,6 7,6"/>`
      : '')
  );
}

function networkStatus(style: Style, { ip, wifi }: Network, right: number, y: number, size: number): string {
  const active = Math.ceil((wifi ?? 0) / 20);
  // Inactive bars are only a short base line, which stays readable on e-ink.
  const barHeight = (index: number) => (index < active ? 5 + index * 2.5 : 2);
  const ipRight = right - (wifi === undefined ? 0 : 42);
  const bars = wifi === undefined ? [] : [0, 1, 2, 3, 4].map(barHeight);
  return (
    bars
      .map((height, index) => `<rect x="${right - 33 + index * 7}" y="${y - height}" width="5" height="${height}"/>`)
      .join('') + (ip ? label(style, ip, ipRight, y, size, { anchor: 'end' }) : '')
  );
}

function boardDots(active: number, count: number, center: number, y: number): string {
  return Array.from({ length: count }, (_, index) => {
    const x = center + (index - (count - 1) / 2) * 22;
    return `<circle cx="${x}" cy="${y}" r="6" fill="${index === active ? '#000' : '#fff'}" stroke="#000" stroke-width="2"/>`;
  }).join('');
}

interface Footer {
  battery?: Battery;
  network?: Network;
  dots?: { active: number; count: number };
}

export function footer(style: Style, { battery, network, dots }: Footer, width: number, height: number): string {
  const y = height - 10;
  const size = style.labelSize * 0.61;
  return (
    (battery ? batteryStatus(style, battery, y, size) : '')
    + (dots ? boardDots(dots.active, dots.count, width / 2, y - 6) : '')
    + (network ? networkStatus(style, network, width - MARGIN, y, size) : '')
  );
}
