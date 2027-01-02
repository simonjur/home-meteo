import { afterEach, expect, test, vi } from 'vitest';
import { openMeteo, parseForecast } from '../../src/weather/open-meteo.ts';
import { failWith, reply, stubFetch } from '../fetch.ts';

const NOW = Date.parse('2026-12-30T12:00:00Z');

afterEach(() => vi.unstubAllGlobals());

test('picks history, min/max and forecast around the current hour', () => {
  const start = 1767225600;
  const hours = Array.from({ length: 72 }, (_, i) => i);
  const result = parseForecast({
    current: {
      time: start + 30 * 3600 + 900,
      temperature_2m: 30.5,
      relative_humidity_2m: 50,
      surface_pressure: 1030.5,
      weather_code: 0,
      is_day: 0,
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
      time: [start, start + 86400],
      weather_code: [0, 71],
      temperature_2m_min: [-3, -5],
      temperature_2m_max: [4, 1],
      precipitation_sum: [0, 2.4],
      precipitation_probability_max: [35, null],
    },
  });
  expect(result.history).toEqual([1006, 1009, 1012, 1015, 1018, 1021, 1024, 1027, 1030.5]);
  expect(result.min).toBe(6);
  expect(result.max).toBe(30.5);
  expect(result.now).toBe('moon');
  expect(result.next).toBe('rain');
  expect(result.temperatureHistory).toEqual(hours.slice(6, 31));
  expect(result.days[0]).toMatchObject({ condition: 'sun', rain: 0, rainChance: 35 });
  expect(result.days[1]).toEqual({
    start: (start + 86400) * 1000,
    condition: 'snow',
    min: -5,
    max: 1,
    rain: 2.4,
    rainChance: null,
  });
});

const HOUR = 3600;
const START = NOW / 1000 - 24 * HOUR;

// Answer of Open-Meteo with the given current temperature and weather code.
function forecast(temperature: number, code = 3, isDay = 1) {
  const hours = Array.from({ length: 72 }, (_, i) => i);
  return {
    current: {
      time: NOW / 1000,
      temperature_2m: temperature,
      relative_humidity_2m: 50,
      surface_pressure: 1000,
      weather_code: code,
      is_day: isDay,
    },
    hourly: {
      time: hours.map((hour) => START + hour * HOUR),
      temperature_2m: hours.map(() => 5),
      relative_humidity_2m: hours.map(() => 50),
      surface_pressure: hours.map(() => 1000),
      weather_code: hours.map(() => 3),
      is_day: hours.map(() => 1),
    },
    daily: {
      time: [],
      weather_code: [],
      temperature_2m_min: [],
      temperature_2m_max: [],
      precipitation_sum: [],
      precipitation_probability_max: [],
    },
  };
}

test.each([
  [0, 1, 'sun'],
  [1, 0, 'moon'],
  [2, 1, 'partly'],
  [2, 0, 'cloud'],
  [3, 1, 'cloud'],
  [45, 1, 'fog'],
  [48, 1, 'fog'],
  [51, 1, 'rain'],
  [61, 1, 'rain'],
  [80, 1, 'rain'],
  [71, 1, 'snow'],
  [77, 1, 'snow'],
  [85, 1, 'snow'],
  [86, 1, 'snow'],
  [95, 1, 'storm'],
  [99, 0, 'storm'],
])('shows weather code %i with is_day=%i as %s', (code, isDay, condition) => {
  expect(parseForecast(forecast(5, code, isDay)).now).toBe(condition);
});

test.each([
  [1, 0, 'moon'],
  [0, 1, 'sun'],
])('with is_day=%i now and %i in 2 hours the forecast shows the %s', (isDay, isDayLater, condition) => {
  const data = forecast(5, 0, isDay);
  const later = data.hourly.time.indexOf(NOW / 1000 + 2 * HOUR);
  data.hourly.weather_code[later] = 0;
  data.hourly.is_day = data.hourly.is_day.map((_, index) => (index === later ? isDayLater : isDay));
  expect(parseForecast(data).next).toBe(condition);
});

test('missing values are not shown as sun or zero', () => {
  const data = forecast(5);
  const result = parseForecast({
    ...data,
    hourly: {
      ...data.hourly,
      temperature_2m: data.hourly.time.map((_, index) => (index === 20 ? null : 5)),
      weather_code: data.hourly.time.map(() => null),
    },
  });
  expect(result.next).toBeNull();
  expect([result.min, result.max]).toEqual([5, 5]);
});

test('asks for the weather of the location', async () => {
  const urls = stubFetch(() => reply(forecast(5)));
  const weather = await openMeteo.load({ latitude: 49.87, longitude: 16.31 }, 'Europe/Prague');
  expect(weather).toEqual(parseForecast(forecast(5)));
  expect(urls.map((url) => url.origin + url.pathname)).toEqual(['https://api.open-meteo.com/v1/forecast']);
  const query = Object.fromEntries(urls[0]!.searchParams);
  // Times are read as seconds, and the charts need the day before.
  expect(query).toMatchObject({
    latitude: '49.87',
    longitude: '16.31',
    timezone: 'Europe/Prague',
    timeformat: 'unixtime',
    past_days: '1',
    forecast_days: '6',
  });
  // Every series that is read must be in the request.
  const data = forecast(5);
  for (const part of ['current', 'hourly', 'daily'] as const) {
    expect(query[part]?.split(',').sort()).toEqual(
      Object.keys(data[part])
        .filter((name) => name !== 'time')
        .sort(),
    );
  }
});

test('fails when Open-Meteo does', async () => {
  stubFetch(() => failWith(503));
  await expect(openMeteo.load({ latitude: 1, longitude: 2 }, 'UTC')).rejects.toThrow('HTTP 503');
});
