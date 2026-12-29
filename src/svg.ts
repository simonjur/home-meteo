// Small helpers shared by all styles.
export type Maybe<T> = T | null | undefined;

export function text(content: string, x: number, y: number, size: number, anchor: 'start' | 'middle' | 'end' = 'start'): string {
  return `<text x="${x}" y="${y}" font-size="${size}" font-weight="bold" text-anchor="${anchor}">${content}</text>`;
}

export function box(x: number, y: number, width: number, height: number, radius = 10): string {
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="none" stroke="#000" stroke-width="3"/>`;
}

export const isNumber = (value: Maybe<number>): value is number => typeof value === 'number' && Number.isFinite(value);

export function format(value: Maybe<number>, decimals = 0): string {
  if (!isNumber(value)) return '--';
  const result = value.toFixed(decimals);
  return Number(result) === 0 ? (0).toFixed(decimals) : result; // no "-0.0"
}
