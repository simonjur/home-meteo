import type { Language, Source } from '../i18n/types.ts';
import type { StyleName } from '../styles.ts';
import type { Air } from './prometheus.ts';
import type { Radar } from './radar.ts';
import type { Weather } from './weather.ts';

export type Maybe<T> = T | null | undefined;

export interface Reading {
  temperature: number;
  humidity: number;
}

export interface Battery {
  level: number; // percent
  charging: boolean;
}

export interface Network {
  ip?: string;
  wifi?: number; // signal in percent
}

export interface ScreenState {
  now: Date;
  timeZone: string;
  nextUpdate?: number; // in minutes, only in night mode
  age?: number; // minutes since the last update, only in night mode
  indoor: Partial<Reading>;
  outdoor: Partial<Reading>;
  outdoorSource: Source;
  weather: Partial<Weather>;
  radar?: Radar | null; // null: no current data, undefined: no radar board
  air?: Air; // undefined: no air quality board
  outdoorHistory?: { temperature: (number | null)[]; humidity: (number | null)[] }; // last 24 hours
}

export interface Viewport {
  width: number;
  height: number;
}

// Degrees clockwise, for browsers that stay in portrait when the device is turned.
export type Rotation = 0 | 90 | 270;

export interface DisplayOptions {
  style: StyleName;
  rotation: Rotation;
  language: Language;
  board?: number; // 1 is the weather; the boards repeat after the last one
  battery?: Battery;
  network?: Network;
  age?: number; // minutes since the last update, shown in night mode
}
