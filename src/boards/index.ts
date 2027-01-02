import { airBoard } from './air.ts';
import { forecastBoard } from './forecast.ts';
import { outdoorBoard } from './outdoor.ts';
import { countryRadarBoard, localRadarBoard } from './radar.ts';
import { weatherBoard } from './weather.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles.ts';
import type { ScreenState } from '../types/display.ts';

// Every board works in both orientations. It returns the parts of the display, which the
// web page updates one by one.
type Board = (state: ScreenState, width: number, height: number, style: Style, texts: Texts) => string[];

// The boards in the order in which taps show them.
export function getBoards(state: ScreenState): Board[] {
  return [
    weatherBoard,
    outdoorBoard,
    forecastBoard,
    ...(state.radar === undefined ? [] : [localRadarBoard, countryRadarBoard]),
    ...(state.air ? [airBoard] : []),
  ];
}
