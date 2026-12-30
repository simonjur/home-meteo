// Small helpers shared by all styles.
export type Maybe<T> = T | null | undefined;

export function text(content: string, x: number, y: number, size: number, anchor: 'start' | 'middle' | 'end' = 'start'): string {
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="bold" text-anchor="${anchor}">${content}</text>`;
}

export function box(x: number, y: number, width: number, height: number, radius = 10): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="none" stroke="#000" stroke-width="3"/>`;
}

// Small framed label. Longer words use the given smaller size to fit.
export function pill(content: string, longSize: number): string {
  return box(8, 4, 66, 34)
    + (content.length > 3 ? text(content, 41, 21 + Math.round(longSize * 0.36), longSize, 'middle') : text(content, 41, 29, 22, 'middle'));
}

export const isNumber = (value: Maybe<number>): value is number => typeof value === 'number' && Number.isFinite(value);

export function format(value: Maybe<number>, decimals = 0, separator = '.'): string {
  if (!isNumber(value)) return '--';
  const result = value.toFixed(decimals);
  return (Number(result) === 0 ? (0).toFixed(decimals) : result) // no "-0.0"
    .replace('.', separator);
}

export interface Battery {
  level: number; // percent
  charging: boolean;
}

// Battery icon with the level and, while charging, a bolt. It is 16 units high.
export function batteryStatus(battery: Battery | undefined, x: number, y: number): string {
  if (!battery) return '';
  const level = Math.round(battery.level);
  const bolt = battery.charging ? '<polygon points="9,-1 0,9 5,9 3,17 12,6 7,6"/>' : '';
  return `<g transform="translate(${x} ${y})">`
    + '<rect x="1" y="1" width="30" height="14" rx="3" fill="none" stroke="#000" stroke-width="2"/>'
    + '<rect x="32" y="5" width="3" height="6"/>'
    + `<rect x="4" y="4" width="${(level * 0.24).toFixed(1)}" height="8"/>`
    + text(`${level}%`, 41, 14.5, 18)
    + (bolt && `<g transform="translate(${level > 99 ? 97 : 87} 0)">${bolt}</g>`)
    + '</g>';
}

export interface Network {
  ip?: string | undefined;
  wifi?: number | undefined; // signal in percent
}

// One line with the address on the left and the Wi-Fi signal on the right, 16 units high.
export function networkStatus({ ip, wifi }: Network, left: number, right: number): string {
  let content = ip ? text(`IP ${ip}`, left, 14, 16) : '';
  if (wifi !== undefined) {
    const active = Math.ceil(wifi / 20);
    content += text(`Wi-Fi ${Math.round(wifi)}%`, right - 42, 14, 16, 'end');
    for (let i = 0; i < 5; i += 1) {
      const height = 4 + i * 2.5;
      // Inactive bars are only a short base line, which stays readable on e-ink.
      const visible = i < active ? height : 2;
      content += `<rect x="${right - 34 + i * 7}" y="${14 - visible}" width="5" height="${visible}"/>`;
    }
  }
  return content;
}
