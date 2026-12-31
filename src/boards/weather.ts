import { clockParts } from '../i18n/index.ts';
import { weatherBox } from '../icons.ts';
import { clamp, format, isNumber, text, translate } from '../svg.ts';
import type { Texts } from '../i18n/types.ts';
import type { Style } from '../styles/types.ts';
import type { ScreenState } from '../types/display.ts';

// Sum of all sections without gaps, in drawing units (landscape: of the left column).
const PORTRAIT_FIXED_HEIGHT = 546;
const LANDSCAPE_FIXED_HEIGHT = 340;
const NO_HISTORY = Array<null>(9).fill(null);

function pressureHistory(history: (number | null)[], pitch: number, left: number, columnPitch: number): string {
  const values = history.filter(isNumber);
  const min = Math.min(...values);
  // At least 1 hPa per block, so tiny changes do not look like a storm.
  const step = Math.max(1, (Math.max(...values) - min) / 7);
  return history.map((value, index) => {
    const x = left + index * columnPitch;
    const isLabelled = columnPitch > 45 || index % 2 === 0; // no room for all labels in narrow columns
    const hours = (history.length - 1 - index) * 3;
    const blocks = isNumber(value) ? 1 + Math.round((value - min) / step) : 0;
    let column = '';
    for (let i = 0; i < blocks; i += 1) {
      column += `<rect x="${x}" y="${((7 - i) * pitch).toFixed(1)}" width="${columnPitch - 4.5}" height="${(pitch * 0.75).toFixed(1)}"/>`;
    }
    return isLabelled
      ? column + text(hours ? `-${hours}h` : '0h', x + (columnPitch - 4.5) / 2, pitch * 8 + 15, 16, 'middle')
      : column;
  }).join('');
}

// Returns a function that places sections below each other, starting at x.
function stack(x: number, gap: number) {
  let top = gap;
  return (height: number, content: string) => {
    const part = translate(x, top, content);
    top += height + gap;
    return part;
  };
}

// One column. Spare height is shared between the gaps and the pressure bars.
function portraitParts(state: ScreenState, height: number, style: Style, texts: Texts): string[] {
  const { now, timeZone, indoor, outdoor, weather } = state;
  // 7 gaps and 8 rows of pressure blocks, a gap being slightly smaller than a row.
  const unit = (height - PORTRAIT_FIXED_HEIGHT) / (7 * 0.45 + 8 * 0.55);
  const gap = unit * 0.45;
  const blockPitch = unit * 0.55;
  const place = stack(0, gap);
  const arrow = (x: number) => `<polygon points="${x},42 ${x + 30},65 ${x},88 ${x + 10},65"/>`;

  return [
    place(120, style.clock(texts, clockParts(now, timeZone, texts), 0)),
    place(110, style.climate(texts, texts.in, indoor, outdoor, 0)),
    place(110, style.climate(texts, texts.out, outdoor, indoor, 0)),
    place(130, weatherBox(weather.now, 8, 0)
      + text(style.label(texts.now), 150, 20, 18)
      + arrow(225) + arrow(285) + arrow(345)
      + text('+12h', 450, 20, 18, 'end')
      + weatherBox(weather.next, 462, 0)),
    place(56, text(style.label(texts.pressure), 12, 20, 18)
      + text(style.label(texts.history), 12, 42, 18)
      + style.pressure(texts, format(weather.pressure, 1), 480, 0)),
    place(blockPitch * 8 + 20, pressureHistory(weather.history || NO_HISTORY, blockPitch, 12, 64.5)),
  ];
}

// Two columns: readings on the left, forecast and pressure on the right. Spare height
// makes the digits taller first and then widens the gaps.
function landscapeParts(state: ScreenState, height: number, style: Style, texts: Texts): string[] {
  const { now, timeZone, indoor, outdoor, weather } = state;
  const spare = height - LANDSCAPE_FIXED_HEIGHT;
  const stretch = clamp((spare - 4 * 12) / 3, 0, style.maxStretch);
  const gap = (spare - 3 * stretch) / 4;
  const blockPitch = (height - 254 - 4 * gap) / 8;
  const placeLeft = stack(0, gap);
  const placeRight = stack(604, gap);

  return [
    placeLeft(120 + stretch, style.clock(texts, clockParts(now, timeZone, texts), stretch)),
    placeLeft(110 + stretch, style.climate(texts, texts.in, indoor, outdoor, stretch)),
    placeLeft(110 + stretch, style.climate(texts, texts.out, outdoor, indoor, stretch)),
    placeRight(154, text(style.label(texts.now), 65, 14, 18, 'middle')
      + text('+12h', 223, 14, 18, 'middle')
      + weatherBox(weather.now, 0, 24)
      + '<polygon points="137,74 152,89 137,104 142,89"/>'
      + weatherBox(weather.next, 158, 24)),
    placeRight(80, text(style.label(texts.pressure), 0, 14, 18)
      + style.pressure(texts, format(weather.pressure, 1), 216, 24)),
    placeRight(blockPitch * 8 + 20, pressureHistory(weather.history || NO_HISTORY, blockPitch, 0, 32)),
  ];
}

export function weatherBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  return width > 600 ? landscapeParts(state, height, style, texts) : portraitParts(state, height, style, texts);
}
