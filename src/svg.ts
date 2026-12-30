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
