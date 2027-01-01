import type { Maybe } from './types/display.ts';

// Small helpers for numbers.

export const isNumber = (value: Maybe<number>): value is number => typeof value === 'number' && Number.isFinite(value);

export function format(value: Maybe<number>, decimals = 0, separator = '.'): string {
  if (!isNumber(value)) return '--';
  const result = value.toFixed(decimals);
  return (Number(result) === 0 ? (0).toFixed(decimals) : result) // no "-0.0"
    .replace('.', separator);
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
