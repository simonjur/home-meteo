import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { startWeather } from '../src/weather.ts';
import { reply, stubFetch } from './fetch.ts';
import { weather } from './providers.ts';
import type { WeatherProvider } from '../src/types/weather.ts';

// The provider is replaced, so only the search for the city uses the network.
const load = vi.fn<WeatherProvider['load']>();
const CITY = { provider: { load }, city: 'Litomyšl', country: 'CZ', timeZone: 'Europe/Prague' };
const FOUND = { results: [{ name: 'Litomyšl', latitude: 49.87, longitude: 16.31 }] };
const MINUTE = 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-30T12:00:00Z') });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  load.mockReset().mockResolvedValue({ ...weather, temperature: 5 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('finds the city once and updates the weather every 10 minutes', async () => {
  const urls = stubFetch(() => reply(FOUND));
  const getWeather = startWeather(CITY);
  expect(getWeather()).toBeNull();
  await vi.advanceTimersByTimeAsync(0);
  const location = { latitude: 49.87, longitude: 16.31 };
  expect(getWeather()).toEqual({ ...weather, temperature: 5, location });
  expect(load).toHaveBeenCalledWith(location, 'Europe/Prague');

  load.mockResolvedValue({ ...weather, temperature: 6 });
  await vi.advanceTimersByTimeAsync(10 * MINUTE - 1);
  expect(load).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(getWeather()?.temperature).toBe(6);
  expect(urls).toHaveLength(1);
  expect(urls[0]!.hostname).toBe('geocoding-api.open-meteo.com');
  expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({ name: 'Litomyšl', count: '1', countryCode: 'CZ' });
});

test('a city name from outside cannot add lines to the log', async () => {
  stubFetch(() => reply({ results: [{ name: 'City\r\nfake entry', latitude: 1, longitude: 2 }] }));
  startWeather(CITY);
  await vi.advanceTimersByTimeAsync(0);
  expect(console.log).toHaveBeenCalledWith('Weather location: City fake entry, CZ (1, 2)');
});

test('uses coordinates instead of the city', async () => {
  const urls = stubFetch(() => reply(FOUND));
  const getWeather = startWeather({ ...CITY, latitude: '50.1', longitude: '14.4' });
  await vi.advanceTimersByTimeAsync(0);
  expect(urls).toHaveLength(0);
  expect(getWeather()?.location).toEqual({ latitude: 50.1, longitude: 14.4 });
});

test('looks for the city when only one coordinate is given', async () => {
  const urls = stubFetch(() => reply(FOUND));
  startWeather({ ...CITY, latitude: '50.1' });
  await vi.advanceTimersByTimeAsync(0);
  expect(urls).toHaveLength(1);
});

test('looks for an unknown city again after a minute', async () => {
  let isKnown = false;
  stubFetch(() => reply(isKnown ? FOUND : {}));
  const getWeather = startWeather(CITY);
  await vi.advanceTimersByTimeAsync(0);
  expect(getWeather()).toBeNull();
  expect(console.error).toHaveBeenCalledWith('Weather update failed:', 'city "Litomyšl" not found in country "CZ"');

  isKnown = true;
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(getWeather()?.temperature).toBe(5);
});

test('keeps the last weather for two hours when updates fail', async () => {
  const getWeather = startWeather({ ...CITY, latitude: '50.1', longitude: '14.4' });
  await vi.advanceTimersByTimeAsync(0);
  load.mockRejectedValue(new Error('HTTP 500'));
  await vi.advanceTimersByTimeAsync(119 * MINUTE);
  expect(getWeather()?.temperature).toBe(5);
  expect(console.error).toHaveBeenCalledWith('Weather update failed:', 'HTTP 500');
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(getWeather()).toBeNull();
  load.mockResolvedValue({ ...weather, temperature: 5 });
  await vi.advanceTimersByTimeAsync(MINUTE);
  expect(getWeather()?.temperature).toBe(5);
});
