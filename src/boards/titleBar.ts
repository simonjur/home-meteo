import { clockParts } from '../i18n/index.ts';
import { box, text } from '../svg.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles/types.ts';
import type { ScreenState } from '../types/display.ts';

// Top line of all boards except the weather board, and the sizes they share.

export const TITLE_HEIGHT = 44;
export const GAP = 10;

export function titleBar(title: string, state: ScreenState, width: number, texts: Texts, style: Style): string {
  const { time, weekday } = clockParts(state.now, state.timeZone, texts);
  return box(8, 0, width - 16, TITLE_HEIGHT)
    + text(style.label(title), 22, 30, 24)
    + text(`${style.label(weekday.toUpperCase())} ${time}`, width - 22, 30, 24, 'end');
}
