import type { Texts } from '../i18n/index.ts';
import { garni } from './garni.ts';
import { modern } from './modern.ts';

export interface Reading {
  temperature: number;
  humidity: number;
}

export interface ClockParts {
  time: string;
  weekday: string;
  weekdayShort: string;
  date: string;
}

// A style decides how text and values look; the layout is shared by all styles.
export interface Style {
  fontFamily: string;
  css: string;
  maxStretch: number; // how much taller the large values may get in landscape
  label(text: string): string;
  clock(texts: Texts, parts: ClockParts, stretch: number): string;
  // Both readings are passed so that the indoor and outdoor values can share one size.
  climate(texts: Texts, label: string, reading: Partial<Reading>, other: Partial<Reading>, stretch: number): string;
  // A value whose unit ends at the given right edge; height is that of the digits.
  number(value: string, unit: string, right: number, top: number, height: number): string;
  pressure(texts: Texts, value: string, right: number, y: number): string;
}

export const STYLES = { garni, modern };
export type StyleName = keyof typeof STYLES;
