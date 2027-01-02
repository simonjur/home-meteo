import { getBoards } from './boards/index.ts';
import { fontCss } from './fonts.ts';
import { FOOTER_HEIGHT, footer } from './footer.ts';
import { TEXTS } from './i18n/index.ts';
import { clamp } from './numbers.ts';
import { DEFAULT_STYLE, STYLES } from './styles.ts';
import type { Area } from './draw.ts';
import type { DisplayOptions, Rotation, ScreenState, Viewport } from './types/display.ts';

// Draws the whole display as one SVG, so it scales to any Kindle screen without
// relying on modern CSS. Everything is black on white for e-ink,
// except for the gray tiles and the grays of the radar.

// Kindle 11th generation: 1072 x 1448 pixels, less an estimated 222 pixels for the
// browser bars. Used only for the first paint; the page then reports its real size.
const DEFAULT_VIEWPORT: Viewport = { width: 1072, height: 1226 };

// Sizes in drawing units.
const PORTRAIT = { width: 600, minHeight: 610, maxHeight: 900 };
const LANDSCAPE = { width: 900, minHeight: 390, maxHeight: 850 };

const DEFAULT_OPTIONS: DisplayOptions = { style: DEFAULT_STYLE, rotation: 0, language: 'en' };

function boardIndex(count: number, board = 1): number {
  return (((board - 1) % count) + count) % count;
}

// Place of the age of the data in pixels of an image with the size of the viewport. Undefined during the day.
export function findAgeArea(svg: string, viewport: Viewport, rotation: Rotation): Area | undefined {
  const numbers = (pattern: RegExp) =>
    pattern.exec(svg)?.[1]?.split(' ').map(Number) as [number, number, number, number] | undefined;
  const area = numbers(/data-area="([^"]+)"/);
  const viewBox = numbers(/viewBox="([^"]+)"/);
  if (!area || !viewBox) return undefined;
  const [x, y, width, height] = area;
  const [, , across, down] = viewBox; // after the rotation
  const [left, top, right, bottom] = {
    0: [x, y, x + width, y + height] as const,
    90: [across - y - height, x, across - y, x + width] as const,
    270: [y, down - x - width, y + height, down - x] as const,
  }[rotation];
  const scale = Math.min(viewport.width / across, viewport.height / down);
  const toX = (units: number) => (viewport.width - across * scale) / 2 + units * scale;
  const toY = (units: number) => (viewport.height - down * scale) / 2 + units * scale;
  const pixels = { x: Math.floor(toX(left)), y: Math.floor(toY(top)) };
  return { ...pixels, width: Math.ceil(toX(right)) - pixels.x, height: Math.ceil(toY(bottom)) - pixels.y };
}

export function renderScreen(screen: ScreenState, viewport = DEFAULT_VIEWPORT, options = DEFAULT_OPTIONS): string {
  const state = { ...screen, age: screen.nextUpdate === undefined ? undefined : (options.age ?? 0) };
  const { rotation } = options;
  const style = STYLES[options.style];
  const texts = TEXTS[options.language];
  const [across, down] = rotation ? [viewport.height, viewport.width] : [viewport.width, viewport.height];
  const layout = across > down ? LANDSCAPE : PORTRAIT;
  const width = layout.width;
  const hasFooter = Boolean(options.battery || options.network) || options.board !== undefined;
  const footerHeight = hasFooter ? FOOTER_HEIGHT : 0;
  const height = Math.round(clamp((width * down) / across, layout.minHeight + footerHeight, layout.maxHeight));
  const boards = getBoards(state);
  const active = boardIndex(boards.length, options.board);
  const parts = boards[active]!(state, width, height - footerHeight, style, texts);
  if (hasFooter) {
    const dots = options.board === undefined ? undefined : { active, count: boards.length };
    parts.push(footer(style, { battery: options.battery, network: options.network, dots }, width, height));
  }

  let content = parts.map((part) => `<g class="part">${part}</g>`).join('');
  if (rotation === 90) content = `<g transform="translate(${height} 0) rotate(90)">${content}</g>`;
  if (rotation === 270) content = `<g transform="translate(0 ${width}) rotate(270)">${content}</g>`;
  const viewBox = rotation ? `0 0 ${height} ${width}` : `0 0 ${width} ${height}`;

  const nextUpdate = state.nextUpdate === undefined ? '' : ` data-next-update="${state.nextUpdate}"`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"${nextUpdate} viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" font-family="${style.family}" fill="#000">${content}</svg>`;
}

// The Kindle browser is an old Chromium, so this sticks to ES5. Only the parts that
// changed are replaced: e-ink then refreshes just the clock on most updates, and the
// last reading stays on screen if the server is unreachable.
const CLIENT_SCRIPT = `
var screenElement = document.getElementById('screen');
var lastUpdate = Date.now();
var nextUpdate = 0; // minutes between updates in night mode, otherwise 0
function show(html) {
  var next = document.createElement('div');
  next.innerHTML = html;
  var oldSvg = screenElement.querySelector('svg');
  var newSvg = next.querySelector('svg');
  if (!newSvg) return;
  lastUpdate = Date.now();
  nextUpdate = Number(newSvg.getAttribute('data-next-update'));
  var oldParts = oldSvg.querySelectorAll('.part');
  var newParts = newSvg.querySelectorAll('.part');
  if (oldSvg.getAttribute('viewBox') !== newSvg.getAttribute('viewBox') || oldParts.length !== newParts.length) {
    screenElement.innerHTML = html;
    return;
  }
  for (var i = 0; i < newParts.length; i += 1) {
    if (oldParts[i].innerHTML !== newParts[i].innerHTML) oldParts[i].innerHTML = newParts[i].innerHTML;
  }
}
function getAge() {
  return Math.round((Date.now() - lastUpdate) / 60000);
}
// Only night mode shows the age.
function showAge() {
  var element = screenElement.querySelector('.age');
  if (element) element.textContent = getAge();
}
var lastRequest;
function update() {
  var request = new XMLHttpRequest();
  lastRequest = request;
  request.onload = function () {
    // A slow answer for the previous board must not replace the current one.
    if (request !== lastRequest) return;
    if (request.status === 200) show(request.responseText);
    else showAge();
  };
  request.onerror = request.ontimeout = showAge;
  request.open('GET', 'screen?' + screenElement.getAttribute('data-options') + '&w=' + window.innerWidth + '&h=' + window.innerHeight + '&t=' + Date.now());
  request.timeout = 20000;
  request.send();
}
// A click on the right half of the display shows the next board, on the left half the previous one.
document.body.onclick = function (event) {
  var options = screenElement.getAttribute('data-options');
  var rotation = /rotate=(\\d+)/.exec(options)[1];
  var isNext = rotation === '90' ? event.clientY > window.innerHeight / 2
    : rotation === '270' ? event.clientY < window.innerHeight / 2
    : event.clientX > window.innerWidth / 2;
  options = options.replace(/board=(-?\\d+)/, function (match, board) {
    return 'board=' + (Number(board) + (isNext ? 1 : -1));
  });
  screenElement.setAttribute('data-options', options);
  // Keep the board after a reload.
  if (window.history && history.replaceState) history.replaceState(null, '', '?' + options);
  update();
};
// Once an hour flash the screen black to clear e-ink ghosting.
function clearGhosting() {
  document.body.className = 'flash';
  setTimeout(function () { document.body.className = ''; }, 700);
}
function schedule() {
  setTimeout(function () {
    if (getAge() >= nextUpdate) update();
    else showAge();
    if (new Date().getMinutes() === 0 && !nextUpdate) clearGhosting(); // no flashes at night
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
function toQuery({ style, rotation, board, battery, network }: DisplayOptions): string {
  const query = new URLSearchParams({ style, rotate: String(rotation) });
  if (board !== undefined) query.set('board', String(board));
  if (battery) {
    query.set('battery', String(battery.level));
    query.set('charging', battery.charging ? '1' : '0');
  }
  if (network?.ip) query.set('ip', network.ip);
  if (network?.wifi !== undefined) query.set('wifi', String(network.wifi));
  return query.toString();
}

export function renderPage(state: ScreenState, displayOptions = DEFAULT_OPTIONS): string {
  const options = { ...displayOptions, board: displayOptions.board ?? 1 };
  return `<!DOCTYPE html>
<html lang="${options.language}">
<head>
<meta charset="utf-8">
<title>Home kindle meteostation</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<noscript><meta http-equiv="refresh" content="${(state.nextUpdate ?? 1) * 60}"></noscript>
<style>
${fontCss(STYLES[options.style].family)}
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
