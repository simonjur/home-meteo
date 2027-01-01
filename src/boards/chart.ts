import { isNumber, text } from '../svg.ts';

// Line chart of the last 24 hours. The values are spread evenly from left to right.
export function lineChart(unit: string, values: (number | null)[], x: number, y: number, width: number, height: number): string {
  const known = values.filter(isNumber);
  const left = x + 46;
  const right = x + width - 14;
  const top = y + 6;
  const bottom = y + height - 26;
  if (!known.length) return text('--', (left + right) / 2, (top + bottom) / 2, 40, 'middle');

  let content = '';
  const low = Math.floor(Math.min(...known));
  let high = Math.max(low + 2, Math.ceil(Math.max(...known)));
  if ((high - low) % 2) high += 1; // so that the middle line is a whole number
  const toY = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - top);

  for (const value of [low, (low + high) / 2, high]) {
    const lineY = toY(value).toFixed(1);
    content += `<line x1="${left}" y1="${lineY}" x2="${right}" y2="${lineY}" stroke="#000" stroke-width="1.5" stroke-dasharray="${value === low ? 'none' : '3 6'}"/>`
      + text(`${value}${unit}`, left - 6, toY(value) + 5.5, 16, 'end');
  }
  const hourStep = right - left < 250 ? 12 : 6; // so that the labels of a narrow chart do not overlap
  for (let hours = 24; hours >= 0; hours -= hourStep) {
    content += text(hours ? `-${hours}h` : '0h', right - (hours / 24) * (right - left), bottom + 21, 16, hours === 24 ? 'start' : 'middle');
  }

  let path = '';
  let isDrawing = false;
  values.forEach((value, index) => {
    if (isNumber(value)) {
      const pointX = left + (index / (values.length - 1)) * (right - left);
      const point = `${pointX.toFixed(1)} ${toY(value).toFixed(1)}`;
      path += isDrawing ? `L${point}` : `M${point}h0.1`; // the short line shows a value without neighbours as a dot
    }
    isDrawing = isNumber(value);
  });
  return `${content}<path d="${path}" fill="none" stroke="#000" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`;
}
