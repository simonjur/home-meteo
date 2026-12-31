import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fillHistory, parseHistory, parseValue, startPrometheus } from '../src/prometheus.ts';
import { failWith, reply, stubFetch } from './fetch.ts';

const NOW = Date.parse('2026-12-30T12:00:00Z');

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('reads a Prometheus value and ignores empty or NaN results', () => {
  expect(parseValue({ data: { result: [{ value: [1798497705, '21.4'] }] } })).toBe(21.4);
  expect(parseValue({ data: { result: [] } })).toBe(undefined);
  expect(parseValue({ data: { result: [{ value: [1798497705, 'NaN'] }] } })).toBe(undefined);
});

test('fills missing sensor pressure history from the shifted online history', () => {
  const start = 1798418400;
  const sensor = parseHistory({ data: { result: [{ values: [[start + 7 * 10800, '975'], [start + 8 * 10800, '976']] }] } }, start);
  expect(sensor).toEqual([null, null, null, null, null, null, null, 975, 976]);
  const online = [980, 979, 978, 977, 976, null, 974, 973, 974];
  expect(fillHistory(sensor, 976, online, 974)).toEqual([982, 981, 980, 979, 978, null, 976, 975, 976]);
  expect(parseHistory({ data: { result: [] } }, start)).toEqual(Array(9).fill(null));
});

const OPTIONS = { url: 'http://prometheus/', indoorTemperature: 'in_t', outdoorTemperature: 'out_t', pressure: 'hpa' };
const MINUTE = 60 * 1000;

const value = (content: string) => reply({ data: { result: [{ value: [NOW / 1000, content] }] } });
const history = (time: number, content: string) => reply({ data: { result: [{ values: [[time, content]] }] } });

test('reads every configured value and its history', async () => {
  const urls = stubFetch((url) => (url.pathname.endsWith('query_range')
    ? history(Number(url.searchParams.get('end')), '7')
    : value({ in_t: '21.5', out_t: '3', hpa: '970' }[url.searchParams.get('query')!] ?? '1')));
  const getSensors = startPrometheus(OPTIONS);
  expect(getSensors()).toEqual({});
  await vi.advanceTimersByTimeAsync(0);

  expect(getSensors()).toEqual({
    indoorTemperature: 21.5, outdoorTemperature: 3, outdoorMin: 1, outdoorMax: 1, pressure: 970,
    pressureHistory: [...Array(8).fill(null), 7],
    temperatureHistory: [...Array(48).fill(null), 7],
    humidityHistory: undefined,
  });
  // A slash at the end of the address is not doubled, and values without a query are not asked for.
  expect(urls.every((url) => url.pathname.startsWith('/api/v1/query'))).toBe(true);
  expect(urls.map((url) => url.searchParams.get('query'))).toContain('min_over_time((out_t)[24h:5m])');
  expect(urls).toHaveLength(7);
});

test('one failed query does not affect the others', async () => {
  stubFetch((url) => (url.searchParams.get('query') === 'in_t' ? failWith(400) : value('3')));
  const getSensors = startPrometheus(OPTIONS);
  await vi.advanceTimersByTimeAsync(0);
  expect(getSensors()).toMatchObject({ outdoorTemperature: 3, pressure: 3 });
  expect(getSensors()).not.toHaveProperty('indoorTemperature');
  expect(console.error).toHaveBeenCalledWith('Prometheus indoorTemperature failed:', 'HTTP 400');
});

test.each([
  ['cannot be reached', () => { throw new Error('connection refused'); }],
  ['has no data', () => reply({ data: { result: [] } })],
])('drops values after 10 minutes when Prometheus %s, until it works again', async (_, fail) => {
  let isDown = false;
  stubFetch(() => (isDown ? fail() : value('3')));
  const getSensors = startPrometheus(OPTIONS);
  await vi.advanceTimersByTimeAsync(0);
  isDown = true;
  await vi.advanceTimersByTimeAsync(9 * MINUTE);
  expect(getSensors().outdoorTemperature).toBe(3);
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(getSensors()).toEqual({});
  isDown = false;
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(getSensors().outdoorTemperature).toBe(3);
});
