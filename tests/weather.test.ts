import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { parseForecast, startWeather } from '../src/weather.ts';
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

test('picks history, min/max and forecast around the current hour', () => {
  const start = 1767225600;
  const hours = Array.from({ length: 72 }, (_, i) => i);
  const result = parseForecast({
    current: {
      time: start + 30 * 3600 + 900, temperature_2m: 30.5, relative_humidity_2m: 50,
      surface_pressure: 1030.5, weather_code: 0, is_day: 0,
    },
    hourly: {
      time: hours.map((h) => start + h * 3600),
      temperature_2m: hours,
      surface_pressure: hours.map((h) => 1000 + h),
      weather_code: hours.map((h) => (h === 32 ? 61 : 3)),
      relative_humidity_2m: hours,
      is_day: hours.map(() => 1),
    },
    daily: {
      time: [start, start + 86400], weather_code: [0, 71], temperature_2m_min: [-3, -5], temperature_2m_max: [4, 1],
      precipitation_sum: [0, 2.4], precipitation_probability_max: [35, null],
    },
  });
  expect(result.history).toEqual([1006, 1009, 1012, 1015, 1018, 1021, 1024, 1027, 1030.5]);
  expect(result.min).toBe(6);
  expect(result.max).toBe(30.5);
  expect(result.now).toBe('moon');
  expect(result.next).toBe('rain');
  expect(result.temperatureHistory).toEqual(hours.slice(6, 31));
  expect(result.days[0]).toMatchObject({ condition: 'sun', rain: 0, rainChance: 35 });
  expect(result.days[1]).toEqual({ start: (start + 86400) * 1000, condition: 'snow', min: -5, max: 1, rain: 2.4, rainChance: null });
});

const HOUR = 3600;
const START = NOW / 1000 - 24 * HOUR;

// Answer of Open-Meteo with the given current temperature and weather code.
function forecast(temperature: number, code = 3, isDay = 1) {
  const hours = Array.from({ length: 72 }, (_, i) => i);
  return {
    current: { time: NOW / 1000, temperature_2m: temperature, relative_humidity_2m: 50, surface_pressure: 1000, weather_code: code, is_day: isDay },
    hourly: {
      time: hours.map((hour) => START + hour * HOUR),
      temperature_2m: hours.map(() => 5),
      relative_humidity_2m: hours.map(() => 50),
      surface_pressure: hours.map(() => 1000),
      weather_code: hours.map(() => 3),
      is_day: hours.map(() => 1),
    },
    daily: { time: [], weather_code: [], temperature_2m_min: [], temperature_2m_max: [], precipitation_sum: [], precipitation_probability_max: [] },
  };
}

const CITY = { city: 'Litomyšl', country: 'CZ', timeZone: 'Europe/Prague' };
const FOUND = { results: [{ name: 'Litomyšl', latitude: 49.87, longitude: 16.31 }] };

test.each([
  [0, 1, 'sun'], [1, 0, 'moon'], [2, 1, 'partly'], [2, 0, 'cloud'], [3, 1, 'cloud'], [45, 1, 'fog'], [48, 1, 'fog'],
  [51, 1, 'rain'], [61, 1, 'rain'], [80, 1, 'rain'], [71, 1, 'snow'], [77, 1, 'snow'], [85, 1, 'snow'], [86, 1, 'snow'], [95, 1, 'storm'], [99, 0, 'storm'],
])('shows weather code %i with is_day=%i as %s', (code, isDay, condition) => {
  expect(parseForecast(forecast(5, code, isDay)).now).toBe(condition);
});

test.each([[1, 0, 'moon'], [0, 1, 'sun']])('with is_day=%i now and %i in 2 hours the forecast shows the %s', (isDay, isDayLater, condition) => {
  const data = forecast(5, 0, isDay);
  const later = data.hourly.time.indexOf(NOW / 1000 + 2 * HOUR);
  data.hourly.weather_code[later] = 0;
  data.hourly.is_day = data.hourly.is_day.map((_, index) => (index === later ? isDayLater : isDay));
  expect(parseForecast(data).next).toBe(condition);
});

test('finds the city once and updates the weather every 10 minutes', async () => {
  let temperature = 5;
  const urls = stubFetch((url) => reply(url.hostname.startsWith('geocoding') ? FOUND : forecast(temperature)));
  const getWeather = startWeather(CITY);
  expect(getWeather()).toBeNull();
  await vi.advanceTimersByTimeAsync(0);
  expect(getWeather()).toMatchObject({ temperature: 5, location: { latitude: 49.87, longitude: 16.31 } });

  temperature = 6;
  await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
  expect(getWeather()?.temperature).toBe(6);
  expect(urls.map((url) => url.hostname)).toEqual(['geocoding-api.open-meteo.com', 'api.open-meteo.com', 'api.open-meteo.com']);
  expect(urls[0]!.searchParams.get('name')).toBe('Litomyšl');
  expect(urls[1]!.searchParams.get('latitude')).toBe('49.87');
  // Times are read as seconds, and the charts need the day before.
  expect(Object.fromEntries(urls[1]!.searchParams)).toMatchObject({ timeformat: 'unixtime', past_days: '1', forecast_days: '6' });
});

test('a city name from outside cannot add lines to the log', async () => {
  const found = { results: [{ name: 'City\r\nfake entry', latitude: 1, longitude: 2 }] };
  stubFetch((url) => reply(url.hostname.startsWith('geocoding') ? found : forecast(5)));
  startWeather(CITY);
  await vi.advanceTimersByTimeAsync(0);
  expect(console.log).toHaveBeenCalledWith('Weather location: City fake entry, CZ (1, 2)');
});

test('uses coordinates instead of the city', async () => {
  const urls = stubFetch(() => reply(forecast(5)));
  const getWeather = startWeather({ ...CITY, latitude: '50.1', longitude: '14.4' });
  await vi.advanceTimersByTimeAsync(0);
  expect(urls).toHaveLength(1);
  expect(getWeather()?.location).toEqual({ latitude: 50.1, longitude: 14.4 });
});

test('looks for an unknown city again after a minute', async () => {
  let isKnown = false;
  stubFetch((url) => reply(url.hostname.startsWith('geocoding') ? (isKnown ? FOUND : {}) : forecast(5)));
  const getWeather = startWeather(CITY);
  await vi.advanceTimersByTimeAsync(0);
  expect(getWeather()).toBeNull();
  expect(console.error).toHaveBeenCalledWith('Weather update failed:', 'city "Litomyšl" not found in country "CZ"');

  isKnown = true;
  await vi.advanceTimersByTimeAsync(60 * 1000);
  expect(getWeather()?.temperature).toBe(5);
});

test('keeps the last weather for two hours when updates fail', async () => {
  let isDown = false;
  stubFetch(() => (isDown ? failWith(500) : reply(forecast(5))));
  const getWeather = startWeather({ ...CITY, latitude: '50.1', longitude: '14.4' });
  await vi.advanceTimersByTimeAsync(0);
  isDown = true;
  await vi.advanceTimersByTimeAsync(119 * 60 * 1000);
  expect(getWeather()?.temperature).toBe(5);
  await vi.advanceTimersByTimeAsync(60 * 1000);
  expect(getWeather()).toBeNull();
  isDown = false;
  await vi.advanceTimersByTimeAsync(60 * 1000);
  expect(getWeather()?.temperature).toBe(5);
});
