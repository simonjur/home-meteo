import { expect, test } from 'vitest';
import { buildState } from '../src/state.ts';
import { sensors, weather } from './providers.ts';

const none = { now: new Date(), timeZone: 'UTC', weather: null, sensors: {}, radar: null, indoor: null, outdoor: null };
const posted = { temperature: 1, humidity: 2 };

test('prefers posted readings, then Prometheus, then the online weather', () => {
  const online = buildState({ ...none, weather, nextUpdate: 5 });
  expect(online.nextUpdate).toBe(5);
  expect(online.outdoor).toEqual({ temperature: 22.4, humidity: 71 });
  expect(online.outdoorSource).toBe('online');
  expect(online.indoor).toEqual({}); // there is no online source for indoor values

  const prometheus = buildState({ ...none, weather, sensors });
  expect(prometheus.outdoor).toEqual({ temperature: 23, humidity: 68 });
  expect(prometheus.outdoorSource).toBe('prometheus');
  expect(prometheus.indoor).toEqual({ temperature: 19.8, humidity: 65 });

  const own = buildState({ ...none, weather, sensors, indoor: posted, outdoor: posted });
  expect(own.outdoor).toEqual(posted);
  expect(own.outdoorSource).toBe('sensor');
  expect(own.indoor).toEqual(posted);
});

test('takes only the missing values from the online weather', () => {
  const state = buildState({ ...none, weather, sensors: { outdoorTemperature: -3, outdoorMin: -8 } });
  expect(state.outdoor).toEqual({ temperature: -3, humidity: 71 });
  expect(state.weather).toMatchObject({ min: -8, max: 24.6, pressure: 1010.8 });
  expect(state.outdoorHistory?.temperature).toBe(weather.temperatureHistory);
  expect(buildState({ ...none, weather, sensors: { temperatureHistory: [1, 2] } }).outdoorHistory?.temperature).toEqual(
    [1, 2],
  );
});

test('shifts the online pressure history to the sensor', () => {
  const online = { ...weather, pressure: 1010, history: [1000, 1001, 1002, 1003, 1004, 1005, 1006, 1007, 1010] };
  const pressureHistory = [...new Array<null>(7).fill(null), 965, 966];
  expect(buildState({ ...none, weather: online, sensors: { pressure: 970, pressureHistory } }).weather).toMatchObject({
    pressure: 970,
    history: [960, 961, 962, 963, 964, 965, 966, 965, 970],
  });
  // Without the online weather only the sensor remains.
  expect(buildState({ ...none, sensors: { pressure: 970 } }).weather.history).toEqual([
    ...new Array(8).fill(null),
    970,
  ]);
});

test('works without any data', () => {
  expect(buildState(none)).toMatchObject({
    outdoorSource: 'none',
    outdoor: {},
    radar: null,
    outdoorHistory: { temperature: [], humidity: [] },
  });
});
