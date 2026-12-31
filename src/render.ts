import { getBoards } from './boards/index.ts';
import { TEXTS } from './i18n/index.ts';
import { STYLES } from './styles/index.ts';
import { clamp, deviceStatus, translate } from './svg.ts';
import type { DisplayOptions, ScreenState, Viewport } from './types/display.ts';

// Draws the whole display as one SVG, so it scales to any Kindle screen without
// relying on modern CSS. Everything is pure black on white for e-ink,
// except for the grays of the radar.

// Kindle 11th generation: 1072 x 1448 pixels, less an estimated 222 pixels for the
// browser bars. Used only for the first paint; the page then reports its real size.
const DEFAULT_VIEWPORT: Viewport = { width: 1072, height: 1226 };

// Sizes in drawing units.
const PORTRAIT = { width: 600, minHeight: 610, maxHeight: 900 };
const LANDSCAPE = { width: 900, minHeight: 390, maxHeight: 850 };
const HEADER_HEIGHT = 24; // line with the status of the device, if it is reported
const DOTS_HEIGHT = 16; // line that shows which board is active

const DEFAULT_OPTIONS: DisplayOptions = { style: 'garni', rotation: 0, language: 'en' };

function boardIndex(count: number, board = 1): number {
  return (((board - 1) % count) + count) % count;
}

function boardDots(active: number, count: number, center: number, y: number): string {
  return Array.from({ length: count }, (_, index) => {
    const x = center + (index - (count - 1) / 2) * 20;
    return `<circle cx="${x}" cy="${y}" r="5" fill="${index === active ? '#000' : '#fff'}" stroke="#000" stroke-width="2"/>`;
  }).join('');
}

export function renderScreen(state: ScreenState, viewport = DEFAULT_VIEWPORT, options = DEFAULT_OPTIONS): string {
  const { rotation } = options;
  const style = STYLES[options.style];
  const texts = TEXTS[options.language];
  const [across, down] = rotation ? [viewport.height, viewport.width] : [viewport.width, viewport.height];
  const layout = across > down ? LANDSCAPE : PORTRAIT;
  const width = layout.width;
  const header = options.battery || options.network ? HEADER_HEIGHT : 0;
  const height = Math.round(clamp((width * down) / across, layout.minHeight + header + (options.board === undefined ? 0 : DOTS_HEIGHT), layout.maxHeight));
  const footer = options.board === undefined ? 0 : DOTS_HEIGHT;
  const mainHeight = height - header - footer;
  const boards = getBoards(state);
  const board = boardIndex(boards.length, options.board);
  let parts = boards[board]!(state, width, mainHeight, style, texts);
  if (header) {
    parts = [
      translate(0, 8, deviceStatus(options.battery, options.network, width)),
      ...parts.map((part) => translate(0, header, part)),
    ];
  }

  if (footer) parts.push(boardDots(board, boards.length, width / 2, height - 9));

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
var lastRequest;
function update() {
  var request = new XMLHttpRequest();
  lastRequest = request;
  request.onload = function () {
    // A slow answer for the previous board must not replace the current one.
    if (request === lastRequest && request.status === 200) show(request.responseText);
  };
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
