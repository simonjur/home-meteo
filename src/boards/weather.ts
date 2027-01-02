import { clockParts } from '../i18n/index.ts';
import { chart, fitValue, icon, label, split, value } from '../draw.ts';
import { format } from '../numbers.ts';
import { NEXT_HOURS } from '../weather.ts';
import { gapOf, labelBaseline, metric, nightNote, page, panels } from './panels.ts';
import type { Area } from '../draw.ts';
import type { Panel } from './panels.ts';
import type { ClockParts, Texts } from '../i18n/types.ts';
import type { Style } from '../styles.ts';
import type { Maybe, Reading, ScreenState } from '../types/display.ts';
import type { Condition } from '../types/weather.ts';

// The time, in night mode smaller and with the time of the update below it. The share is that of the height.
function bigClock(
  style: Style,
  time: string,
  { x, y, width, height }: Area,
  share: number,
  isNight: boolean,
  texts: Texts,
): string {
  const isCentered = !style.hasTiles;
  const digits = fitValue(style, time, '', height * share * (isNight ? 0.75 : 1), width);
  const size = style.labelSize * 0.85;
  const noteHeight = isNight ? size * style.capHeight + height * 0.11 : 0;
  const baseline = y + (height + digits - noteHeight) / 2;
  const left = isCentered ? x + width / 2 : x;
  return (
    value(style, time, '', isCentered ? left : left - 4, baseline, digits, width, {
      anchor: isCentered ? 'middle' : 'start',
    })
    + (isNight
      ? nightNote(style, `${texts.nightMode}, ${texts.updated} ${time}`, {
          x: left,
          middle: baseline + noteHeight - (size * style.capHeight) / 2,
          size,
          max: width,
          anchor: isCentered ? 'middle' : 'start',
        })
      : '')
  );
}

function clockTile(
  style: Style,
  { time, weekdayShort, date }: ClockParts,
  { x, y, width, height, back }: Panel,
  isNight: boolean,
  texts: Texts,
): string {
  const right = x + width;
  const middle = y + height / 2;
  return (
    back
    + bigClock(style, time, { x, y, width: width * 0.68, height }, 0.62, isNight, texts)
    + label(style, weekdayShort, right, middle - 6, height * 0.3, { anchor: 'end', isStrong: true, max: width * 0.27 })
    + label(style, date, right, middle + height * 0.28, height * 0.23, { anchor: 'end', max: width * 0.27 })
  );
}

// The other reading is needed so that the indoor and outdoor values share one size.
function climate(
  style: Style,
  name: string,
  reading: Partial<Reading>,
  other: Partial<Reading>,
  panel: Panel,
  texts: Texts,
): string {
  const { x, y, width, height, back, isDark } = panel;
  const ink = isDark ? '#fff' : '#000';
  const right = x + width;
  const top = labelBaseline(style, panel);
  const show = ({ temperature }: Partial<Reading>) => format(temperature, 1, texts.decimalSeparator);
  const temperature = show(reading);
  const humidity = format(reading.humidity);
  const fit = (space: number, max: number) =>
    Math.min(...[reading, other].map((item) => fitValue(style, show(item), '°C', space, max)));

  if (style.hasTiles) {
    const bottom = y + height - 20;
    const humidityHeight = Math.min(48, height * 0.18);
    const space = bottom - humidityHeight - top;
    const digits = fit(space * 0.64, width);
    return (
      back
      + label(style, name, x, top, style.labelSize, { ink })
      + value(style, temperature, '°C', x - 3, top + (space + digits) / 2 - 3, digits, width, { ink })
      + label(style, texts.humidity, x, bottom, style.labelSize * 0.85, { ink, max: width * 0.5 })
      + value(style, humidity, '%', right, bottom, humidityHeight, width * 0.45, { ink, anchor: 'end' })
    );
  }
  const space = y + height - top;
  const digits = fit(space * 0.78, width * 0.58);
  const baseline = top + (space + digits) / 2 - 3; // a comma reaches below it
  return (
    back
    + label(style, name, x, top, style.labelSize)
    + label(style, texts.humidity, right, top, style.labelSize, { anchor: 'end' })
    + value(style, temperature, '°C', x - 3, baseline, digits, width * 0.58)
    + value(style, humidity, '%', right, baseline, digits * style.humidityScale, width * 0.38, { anchor: 'end' })
  );
}

function sky(style: Style, name: string, condition: Maybe<Condition>, panel: Panel): string {
  const { x, y, width, height, back } = panel;
  const top = labelBaseline(style, panel);
  if (style.hasTiles) {
    const size = Math.min(height * 0.95, width * 0.7);
    return (
      back
      + label(style, name, x, top, style.labelSize)
      + icon(style, condition, x + width - size + size * 0.06, y + (height - size) / 2, size)
    );
  }
  const size = Math.min(width, y + height - top + 4);
  return (
    label(style, name, x, top, style.labelSize)
    + icon(style, condition, x - size * 0.08, top + (y + height - top - size) / 2, size)
  );
}

// Value above a chart without texts, or only the value.
function smallPressure(
  style: Style,
  name: string,
  content: string,
  history: (number | null)[],
  area: Area,
  texts: Texts,
): string {
  const { x, y, width, height } = area;
  const right = x + width;
  const top = labelBaseline(style, area);
  const space = y + height - top;
  const digits = fitValue(style, content, '', space * (style.hasSparkline ? 0.36 : 0.8), width);
  const baseline = style.hasSparkline ? top + 10 + digits : top + (space + digits) / 2;
  return (
    label(style, name, right, top, style.labelSize, { anchor: 'end', max: width })
    + value(style, content, '', right, baseline, digits, width, { anchor: 'end' })
    + (style.hasSparkline
      ? chart(
          style,
          history,
          { x, y: baseline + 2, width, height: y + height - baseline - 6 },
          { unit: '', decimals: 0, separator: texts.decimalSeparator, now: '', hasTexts: false },
        )
      : '')
  );
}

export function weatherBoard(state: ScreenState, width: number, height: number, style: Style, texts: Texts): string[] {
  const { now, timeZone, indoor, outdoor, weather } = state;
  const isWide = width > 600;
  const clock = clockParts(now, timeZone, texts);
  const pressure = {
    name: `${texts.pressure} (hPa)`,
    content: format(weather.pressure),
    unit: '',
    decimals: 0,
    history: weather.history ?? [],
  };
  const next = `+${NEXT_HOURS}h`;
  const isNight = state.nextUpdate !== undefined;

  if (style.hasTiles) {
    const area = { x: 12, y: 12, width: width - 24, height: height - 12 };
    const rows = split(area, 'rows', isWide ? [165, 245, 200] : [150, 214, 168, 188], gapOf(style));
    const [outside, inside] = panels(style, rows[1]!, 'columns', [1, 1], 0);
    // In landscape the weather icons are next to the clock.
    const [clockPanel] = panels(style, rows[0]!, 'columns', isWide ? [2, 1, 1] : [1]);
    const [nowPanel, nextPanel] = isWide
      ? panels(style, rows[0]!, 'columns', [2, 1, 1]).slice(1)
      : panels(style, rows[2]!, 'columns', [1, 1]);
    const [pressurePanel] = panels(style, rows.at(-1)!, 'rows', [1]);
    return [
      clockTile(style, clock, clockPanel!, isNight, texts),
      climate(style, texts.out, outdoor, indoor, outside!, texts),
      climate(style, texts.in, indoor, outdoor, inside!, texts),
      sky(style, texts.now, weather.now, nowPanel!),
      sky(style, next, weather.next, nextPanel!),
      pressurePanel!.back + metric(style, pressure, pressurePanel!, texts),
    ];
  }

  const { header, area } = page(style, clock.weekday, clock.date, width, height);
  const [left, right] = isWide ? panels(style, area, 'columns', [1.75, 1]) : [area, undefined];
  const rows = panels(style, left!, 'rows', right ? [1, 1, 1] : [165, 165, 165, 190]);
  const [skies, pressureArea] = right
    ? panels(style, right, 'rows', [1, 1.7])
    : split(rows[3]!, 'columns', [1.4, 1], 16);
  const [nowArea, nextArea] = panels({ ...style, lineWidth: 0 }, skies!, 'columns', [1, 1]);
  return [
    header + (right?.back ?? ''),
    bigClock(style, clock.time, { ...rows[0]!, x: left!.x, width: left!.width }, 0.8, isNight, texts),
    climate(style, texts.out, outdoor, indoor, rows[1]!, texts),
    climate(style, texts.in, indoor, outdoor, rows[2]!, texts),
    (rows[3]?.back ?? '') + sky(style, texts.now, weather.now, nowArea!),
    sky(style, next, weather.next, nextArea!),
    right
      ? (pressureArea as Panel).back + metric(style, pressure, pressureArea!, texts)
      : smallPressure(style, pressure.name, pressure.content, pressure.history, pressureArea!, texts),
  ];
}
