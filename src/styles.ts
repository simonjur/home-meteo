import type { FontFamily } from './fonts.ts';

// All styles share the boards. A style says what is different between them.
export interface Style {
  family: FontFamily;
  labelWeight: number;
  valueWeight: number;
  capHeight: number; // height of digits relative to the font size
  labelSize: number;
  title: 'tile' | 'bar' | 'line';
  hasTiles: boolean; // each value has its own tile; otherwise lines separate the rows
  lineWidth: number; // of the lines between the rows
  hasSolidIcons: boolean;
  hasSparkline: boolean; // small pressure chart where there is no room for a full one
  hasColumnTitles: boolean; // in the forecast, instead of a unit at each value
  humidityScale: number; // height of the humidity next to the temperature
}

// Gray tiles; the most important one is black.
const tiles: Style = {
  family: 'Inter',
  labelWeight: 700,
  valueWeight: 800,
  capHeight: 0.727,
  labelSize: 26,
  title: 'tile',
  hasTiles: true,
  lineWidth: 0,
  hasSolidIcons: false,
  hasSparkline: true,
  hasColumnTitles: false,
  humidityScale: 0.5,
};

// Black title bar and very large digits between thick lines.
const poster: Style = { ...tiles, title: 'bar', hasTiles: false, lineWidth: 5, humidityScale: 0.65 };

// Narrow letters, which leave room for the tallest digits.
const timetable: Style = {
  family: 'Barlow Condensed',
  labelWeight: 600,
  valueWeight: 700,
  capHeight: 0.7,
  labelSize: 32,
  title: 'line',
  hasTiles: false,
  lineWidth: 3,
  hasSolidIcons: true,
  hasSparkline: false,
  hasColumnTitles: true,
  humidityScale: 1,
};

export const STYLES = { tiles, poster, timetable };

export type StyleName = keyof typeof STYLES;

export const DEFAULT_STYLE: StyleName = 'tiles';

export const isStyleName = (name: string | null): name is StyleName => name !== null && Object.hasOwn(STYLES, name);
