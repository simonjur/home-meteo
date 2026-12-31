import { TEXTS } from './i18n.ts';
import type { Language, Source, Texts } from './i18n.ts';
import { STYLES } from './style.ts';
import type { ClockParts, Reading, Style, StyleName } from './style.ts';
import { box, format, isNumber, networkStatus, text } from './svg.ts';
import type { Battery, Maybe, Network } from './svg.ts';
import type { Condition, Weather } from './weather.ts';

// Draws the whole display as one SVG, so it scales to any Kindle screen without
// relying on modern CSS. Everything is pure black on white for e-ink.
export interface ScreenState {
  now: Date;
  timeZone: string;
  indoor: Partial<Reading>;
  outdoor: Partial<Reading>;
  outdoorSource: Source;
  weather: Partial<Weather>;
}

export interface Viewport {
  width: number;
  height: number;
}

// Kindle 11th generation: 1072 x 1448 pixels, less an estimated 222 pixels for the
// browser bars. Used only for the first paint; the page then reports its real size.
const DEFAULT_VIEWPORT: Viewport = { width: 1072, height: 1226 };

// Degrees clockwise, for browsers that stay in portrait when the device is turned.
export type Rotation = 0 | 90 | 270;

// Sizes in drawing units. The fixed height is the sum of all sections without gaps
// (landscape: of the left column).
const PORTRAIT = { width: 600, fixedHeight: 584, minHeight: 650, maxHeight: 900 };
const LANDSCAPE = { width: 900, fixedHeight: 378, minHeight: 430, maxHeight: 850 };
const FOOTER_HEIGHT = 24; // line with the network status of the device
const NO_HISTORY = Array<null>(9).fill(null);

/* ---------- weather icons (130 x 130 units) ---------- */

const CLOUD = 'M35 88 a20 20 0 0 1 -1 -40 a27 27 0 0 1 51 -7 a24 24 0 0 1 12 47 z';

const cloud = (dy = 0) =>
  `<path transform="translate(0 ${dy})" d="${CLOUD}" fill="#fff" stroke="#000" stroke-width="5" stroke-linejoin="round"/>`;

function sun(cx: number, cy: number, radius: number): string {
  let rays = '';
  for (let i = 0; i < 12; i += 1) {
    const angle = (i * Math.PI) / 6;
    const point = (distance: number) =>
      [cx + Math.cos(angle) * distance, cy + Math.sin(angle) * distance].map((n) => n.toFixed(1));
    const [x1, y1] = point(radius + 8);
    const [x2, y2] = point(radius + 20);
    rays += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }
  return `<g fill="#fff" stroke="#000" stroke-width="5"><circle cx="${cx}" cy="${cy}" r="${radius}"/>${rays}</g>`;
}

const strokes = (d: string) =>
  `<path d="${d}" fill="none" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;

const ICONS: Record<Condition, () => string> = {
  sun: () => sun(65, 65, 26),
  moon: () => '<path d="M78 24 a42 42 0 1 0 28 60 a36 36 0 0 1 -28 -60 z"/>',
  partly: () => sun(78, 48, 22) + cloud(18),
  cloud: () => cloud(4),
  fog: () => cloud(-14) + strokes('M22 88 H108 M32 101 H98 M22 114 H108'),
  rain: () => cloud(-12) + strokes('M36 88 l-5 11 M58 88 l-5 11 M80 88 l-5 11 M102 88 l-5 11 M47 106 l-5 11 M69 106 l-5 11 M91 106 l-5 11'),
  snow: () => cloud(-12) + [[36, 92], [65, 92], [94, 92], [50, 110], [80, 110]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5"/>`).join(''),
  storm: () => cloud(-12) + '<polygon points="68,70 46,98 62,98 54,122 84,90 67,90 78,70" stroke="#fff" stroke-width="3"/>',
};

function weatherBox(condition: Maybe<Condition>, x: number, y: number): string {
  const icon = condition ? ICONS[condition]() : text('--', 65, 78, 40, 'middle');
  return `${box(x, y, 130, 130)}<g transform="translate(${x} ${y})">${icon}</g>`;
}

/* ---------- display sections ---------- */

function clockParts(now: Date, timeZone: string, { locale }: Texts): ClockParts {
  const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
  new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', day: '2-digit', month: '2-digit',
    year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).formatToParts(now).forEach(({ type, value }) => { parts[type] = value; });
  const weekday = (length: 'long' | 'short') =>
    new Intl.DateTimeFormat(locale, { timeZone, weekday: length }).format(now);
  return {
    time: `${parts.hour}:${parts.minute}`,
    weekday: weekday('long'),
    weekdayShort: weekday('short'),
    date: `${parts.day}.${parts.month}.${parts.year}`,
  };
}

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

const translate = (x: number, y: number, content: string) =>
  `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${content}</g>`;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function sourceBar({ outdoorSource, weather }: ScreenState, { label }: Style, texts: Texts): string {
  const degrees = (value: Maybe<number>) => `${format(value, 1, texts.decimalSeparator)}°`;
  return box(8, 0, 584, 38)
    + text(label(`${texts.out}: ${texts.sources[outdoorSource]}`), 22, 26, 20)
    + text(`24h  ${label('MIN')} ${degrees(weather.min)}  ${label('MAX')} ${degrees(weather.max)}`, 578, 26, 20, 'end');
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
function portraitParts(state: ScreenState, height: number, style: Style, texts: Texts, battery?: Battery): string[] {
  const { now, timeZone, indoor, outdoor, weather } = state;
  const spare = (height - PORTRAIT.fixedHeight) / 8;
  const gap = spare * 0.45;
  const blockPitch = spare - gap;
  const place = stack(0, gap);
  const arrow = (x: number) => `<polygon points="${x},42 ${x + 30},65 ${x},88 ${x + 10},65"/>`;

  return [
    place(120, style.clock(texts, { ...clockParts(now, timeZone, texts), battery }, 0)),
    place(110, style.climate(texts, texts.in, indoor, outdoor, 0)),
    place(38, sourceBar(state, style, texts)),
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
function landscapeParts(state: ScreenState, height: number, style: Style, texts: Texts, battery?: Battery): string[] {
  const { now, timeZone, indoor, outdoor, weather } = state;
  const spare = height - LANDSCAPE.fixedHeight;
  const stretch = clamp((spare - 5 * 12) / 3, 0, style.maxStretch);
  const gap = (spare - 3 * stretch) / 5;
  const blockPitch = (height - 254 - 4 * gap) / 8;
  const placeLeft = stack(0, gap);
  const placeRight = stack(604, gap);

  return [
    placeLeft(120 + stretch, style.clock(texts, { ...clockParts(now, timeZone, texts), battery }, stretch)),
    placeLeft(110 + stretch, style.climate(texts, texts.in, indoor, outdoor, stretch)),
    placeLeft(38, sourceBar(state, style, texts)),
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

export interface DisplayOptions {
  style: StyleName;
  rotation: Rotation;
  language: Language;
  battery?: Battery | undefined;
  network?: Network | undefined;
}

const DEFAULT_OPTIONS: DisplayOptions = { style: 'garni', rotation: 0, language: 'en' };

export function renderScreen(state: ScreenState, viewport = DEFAULT_VIEWPORT, options = DEFAULT_OPTIONS): string {
  const { rotation } = options;
  const style = STYLES[options.style];
  const texts = TEXTS[options.language];
  const [across, down] = rotation ? [viewport.height, viewport.width] : [viewport.width, viewport.height];
  const layout = across > down ? LANDSCAPE : PORTRAIT;
  const width = layout.width;
  const footer = options.network ? FOOTER_HEIGHT : 0;
  const height = Math.round(clamp((width * down) / across, layout.minHeight + footer, layout.maxHeight));
  const mainHeight = height - footer;
  const parts = layout === LANDSCAPE ? landscapeParts(state, mainHeight, style, texts, options.battery) : portraitParts(state, mainHeight, style, texts, options.battery);
  if (options.network) parts.push(translate(0, mainHeight, networkStatus(options.network, 12, width - 12)));

  let content = parts.map((part) => `<g class="part">${part}</g>`).join('');
  if (rotation === 90) content = `<g transform="translate(${height} 0) rotate(90)">${content}</g>`;
  if (rotation === 270) content = `<g transform="translate(0 ${width}) rotate(270)">${content}</g>`;
  const viewBox = rotation ? `0 0 ${height} ${width}` : `0 0 ${width} ${height}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" font-family="${style.fontFamily}" fill="#000">${content}</svg>`;
}

// The Kindle browser is an old Chromium, so this sticks to ES5. Only the parts that
// changed are replaced: e-ink then refreshes just the clock on most updates, and the
// last reading stays on screen if the server is unreachable.
const CLIENT_SCRIPT = `
var screenElement = document.getElementById('screen');
function show(html) {
  var next = document.createElement('div');
  next.innerHTML = html;
  var oldSvg = screenElement.querySelector('svg');
  var newSvg = next.querySelector('svg');
  if (!newSvg) return;
  if (oldSvg.getAttribute('viewBox') !== newSvg.getAttribute('viewBox')) {
    screenElement.innerHTML = html;
    return;
  }
  var oldParts = oldSvg.querySelectorAll('.part');
  var newParts = newSvg.querySelectorAll('.part');
  for (var i = 0; i < newParts.length; i += 1) {
    if (oldParts[i].innerHTML !== newParts[i].innerHTML) oldParts[i].innerHTML = newParts[i].innerHTML;
  }
}
function update() {
  var request = new XMLHttpRequest();
  request.onload = function () {
    if (request.status === 200) show(request.responseText);
  };
  request.open('GET', 'screen?' + screenElement.getAttribute('data-options') + '&w=' + window.innerWidth + '&h=' + window.innerHeight + '&t=' + Date.now());
  request.timeout = 20000;
  request.send();
}
// Once an hour flash the screen black to clear e-ink ghosting.
function clearGhosting() {
  document.body.className = 'flash';
  setTimeout(function () { document.body.className = ''; }, 700);
}
function schedule() {
  setTimeout(function () {
    update();
    if (new Date().getMinutes() === 0) clearGhosting();
    schedule();
  }, 60500 - Date.now() % 60000);
}
var resizeTimer;
window.onresize = function () {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(update, 300);
};
update();
schedule();`;

// The options as a query string, which the page repeats in every update request.
function toQuery({ style, rotation, battery, network }: DisplayOptions): string {
  const query = new URLSearchParams({ style, rotate: String(rotation) });
  if (battery) {
    query.set('battery', String(battery.level));
    query.set('charging', battery.charging ? '1' : '0');
  }
  if (network?.ip) query.set('ip', network.ip);
  if (network?.wifi !== undefined) query.set('wifi', String(network.wifi));
  return query.toString();
}

export function renderPage(state: ScreenState, options = DEFAULT_OPTIONS): string {
  return `<!DOCTYPE html>
<html lang="${options.language}">
<head>
<meta charset="utf-8">
<title>Home kindle meteostation</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<noscript><meta http-equiv="refresh" content="60"></noscript>
<style>
${STYLES[options.style].css}
html, body, #screen { width: 100%; height: 100%; margin: 0; padding: 0; overflow: hidden; }
body { background: #fff; }
svg { display: block; }
.flash { background: #000; }
.flash #screen { visibility: hidden; }
</style>
</head>
<body>
<div id="screen" data-options="${toQuery(options).replaceAll('&', '&amp;')}">${renderScreen(state, DEFAULT_VIEWPORT, options)}</div>
<script>${CLIENT_SCRIPT}</script>
</body>
</html>
`;
}

// Shows what the browser reports, to check the layout against the real device.
export function renderDevicePage(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Device info</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body { font: bold 20px/1.5 sans-serif; margin: 16px; color: #000; background: #fff; word-wrap: break-word; }</style>
</head>
<body>
<div id="info"></div>
<script>
function show() {
  document.getElementById('info').innerText = 'Viewport: ' + window.innerWidth + ' x ' + window.innerHeight +
    '\\nScreen: ' + screen.width + ' x ' + screen.height +
    '\\nPixel ratio: ' + window.devicePixelRatio +
    '\\nBrowser: ' + navigator.userAgent;
}
window.onresize = show;
show();
</script>
</body>
</html>
`;
}
