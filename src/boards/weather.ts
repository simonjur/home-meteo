import { clockParts } from '../i18n/index.ts';
import { weatherBox } from '../icons.ts';
import { clamp, format, text, translate } from '../svg.ts';
import { NEXT_HOURS } from '../weather.ts';
import { lineChart } from './chart.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles/types.ts';
import type { ScreenState } from '../types/display.ts';

// Sum of all sections without gaps, in drawing units (landscape: of the left column).
const PORTRAIT_FIXED_HEIGHT = 546;
const LANDSCAPE_FIXED_HEIGHT = 340;

// Returns a function that places sections below each other, starting at x.
function stack(x: number, gap: number) {
  let top = gap;
  return (height: number, content: string) => {
    const part = translate(x, top, content);
    top += height + gap;
    return part;
  };
}

// One column. Spare height is shared between the gaps and the pressure chart.
function portraitParts(state: ScreenState, height: number, style: Style, texts: Texts): string[] {
  const { now, timeZone, indoor, outdoor, weather } = state;
  const spare = height - PORTRAIT_FIXED_HEIGHT;
  const gap = spare * 0.06;
  const chartHeight = 20 + spare - 7 * gap;
  const place = stack(0, gap);
  const arrow = (x: number) => `<polygon points="${x},42 ${x + 30},65 ${x},88 ${x + 10},65"/>`;

  return [
    place(120, style.clock(texts, clockParts(now, timeZone, texts), 0)),
    place(110, style.climate(texts, texts.in, indoor, outdoor, 0)),
    place(110, style.climate(texts, texts.out, outdoor, indoor, 0)),
    place(130, weatherBox(weather.now, 8, 0)
      + text(style.label(texts.now), 150, 20, 18)
      + arrow(225) + arrow(285) + arrow(345)
      + text(`+${NEXT_HOURS}h`, 450, 20, 18, 'end')
      + weatherBox(weather.next, 462, 0)),
    place(56, text(style.label(texts.pressure), 12, 20, 18)
      + text(style.label(texts.history), 12, 42, 18)
      + style.pressure(texts, format(weather.pressure, 1), 480, 0)),
    place(chartHeight, lineChart('', weather.history ?? [], 12, 0, 576, chartHeight)),
  ];
}

// Two columns: readings on the left, forecast and pressure on the right. Spare height
// makes the digits taller first and then widens the gaps.
function landscapeParts(state: ScreenState, height: number, style: Style, texts: Texts): string[] {
  const { now, timeZone, indoor, outdoor, weather } = state;
  const spare = height - LANDSCAPE_FIXED_HEIGHT;
  const stretch = clamp((spare - 4 * 12) / 3, 0, style.maxStretch);
  const gap = (spare - 3 * stretch) / 4;
  const chartHeight = height - 234 - 4 * gap;
  const placeLeft = stack(0, gap);
  const placeRight = stack(604, gap);

  return [
    placeLeft(120 + stretch, style.clock(texts, clockParts(now, timeZone, texts), stretch)),
    placeLeft(110 + stretch, style.climate(texts, texts.in, indoor, outdoor, stretch)),
    placeLeft(110 + stretch, style.climate(texts, texts.out, outdoor, indoor, stretch)),
    placeRight(154, text(style.label(texts.now), 65, 14, 18, 'middle')
      + text(`+${NEXT_HOURS}h`, 223, 14, 18, 'middle')
      + weatherBox(weather.now, 0, 24)
      + '<polygon points="137,74 152,89 137,104 142,89"/>'
      + weatherBox(weather.next, 158, 24)),
    placeRight(80, text(style.label(texts.pressure), 0, 14, 18)
      + style.pressure(texts, format(weather.pressure, 1), 216, 24)),
    placeRight(chartHeight, lineChart('', weather.history ?? [], 0, 0, 290, chartHeight)),
  ];
}

export function weatherBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  return width > 600 ? landscapeParts(state, height, style, texts) : portraitParts(state, height, style, texts);
}
