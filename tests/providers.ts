import { toRadarImage } from '../src/radar.ts';
import type { PrometheusValues } from '../src/types/prometheus.ts';
import type { Radar } from '../src/types/radar.ts';
import type { Weather } from '../src/types/weather.ts';

// Sample data in place of the real providers, at a fixed time.
export const NOW = Date.parse('2026-06-17T12:34:00Z');
const FIRST_DAY = Date.parse('2026-06-17T00:00:00+02:00');

export const weather: Weather = {
  temperature: 22.4,
  humidity: 71,
  pressure: 1010.8,
  min: 14.2,
  max: 24.6,
  now: 'rain',
  next: 'partly',
  history: [1007, 1007, 1006, 1008, 1009, 1008, 1009, 1008, 1010.8],
  temperatureHistory: [16, 15.5, 15, 14.6, 14.2, 14.5, 15.8, 17.5, 19, 20.6, 22, 23.4, 24.3, 24.6, 24.2, 23],
  humidityHistory: [80, 82, 84, 86, 88, 86, 80, 74, 68, 62, 58, 55, 54, 56, 61, 68],
  location: { latitude: 49.868, longitude: 16.313 },
  days: (
    [
      { condition: 'rain', min: 14, max: 23, rain: 4.2, rainChance: 80 },
      { condition: 'partly', min: 12, max: 22, rain: 0.3, rainChance: 25 },
      { condition: 'sun', min: 11, max: 25, rain: 0, rainChance: 5 },
      { condition: 'storm', min: 15, max: 27, rain: 12.5, rainChance: 90 },
      { condition: 'cloud', min: 13, max: 19, rain: 0.8, rainChance: 40 },
    ] as const
  ).map((day, index) => ({ ...day, start: FIRST_DAY + index * 24 * 60 * 60 * 1000 })),
};

// Averages of 3 hours for 7 days, from a real week with smog at its beginning
const dust = [
  5.3,
  8.7,
  13.2,
  14.1,
  16.3,
  26,
  22.4,
  15.7,
  11.1,
  2.1,
  3.1,
  7.6,
  7,
  4.5,
  5.8,
  15.4,
  3.7,
  1.6,
  1.3,
  0.9,
  0.2,
  1.2,
  3.1,
  3,
  2.5,
  2.1,
  1.9,
  2.6,
  3.2,
  3.6,
  1.4,
  1,
  0.6,
  0.1,
  null,
  null,
  2.4,
  3.5,
  4.6,
  8.4,
  11.1,
  11.6,
  10.5,
  9.6,
  11.9,
  13.7,
  0.9,
  0.6,
  1,
  1.1,
  1.8,
  3.6,
  3.6,
  5.2,
  12.1,
  17.5,
];
const dustTimes = (factor: number) => dust.map((value) => (value === null ? null : value * factor));

export const sensors: Partial<PrometheusValues> = {
  indoorTemperature: 19.8,
  indoorHumidity: 65,
  outdoorTemperature: 23,
  outdoorHumidity: 68,
  air: {
    pm1: { value: 14, history: dustTimes(0.9) },
    pm25: { value: 18, history: dustTimes(1) },
    pm10: { value: 25, history: dustTimes(1.4) },
  },
};

// Two round showers that move to the east.
const showers = (shift: number) =>
  toRadarImage((x, y) => {
    const distance = Math.min(
      Math.hypot(x - 180 - shift, (y - 230) * 1.4),
      Math.hypot(x - 330 - shift, (y - 320) * 2) * 1.5,
    );
    return [12, 28, 50, 85].filter((limit) => distance < limit).length; // heavier rain in the middle
  });

export const radar: Radar = { time: Date.parse('2026-06-17T12:30:00Z'), now: showers(0), inAnHour: showers(60) };
