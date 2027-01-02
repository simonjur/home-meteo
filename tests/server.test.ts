import http from 'node:http';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import { startPrometheus } from '../src/prometheus.ts';
import { startRadar } from '../src/radar.ts';
import { startWeather } from '../src/weather.ts';

// Checks which providers the configuration starts, without network and without listening.
vi.mock('../src/app.ts', { spy: true });
vi.mock('../src/prometheus.ts', { spy: true });
vi.mock('../src/radar.ts', { spy: true });
vi.mock('../src/weather.ts', { spy: true });

beforeEach(() => {
  vi.resetModules();
  for (const name of [
    'CITY',
    'COUNTRY',
    'LATITUDE',
    'LONGITUDE',
    'TZ',
    'PORT',
    'PROMETHEUS_URL',
    'PROM_OUT_TEMPERATURE',
    'PROM_AIR_PM1',
    'PROM_AIR_PM2_5',
    'PROM_AIR_PM10',
    'NIGHT_MODE',
    'NIGHT_START',
    'NIGHT_END',
    'NIGHT_INTERVAL',
  ])
    vi.stubEnv(name, undefined);
  vi.spyOn(process, 'loadEnvFile').mockImplementation(() => {});
  vi.spyOn(process, 'on').mockReturnValue(process);
  vi.spyOn(http.Server.prototype, 'listen').mockReturnThis();
  vi.mocked(startWeather)
    .mockReset()
    .mockReturnValue(() => null);
  vi.mocked(startPrometheus)
    .mockReset()
    .mockReturnValue(() => ({}));
  vi.mocked(startRadar)
    .mockReset()
    .mockReturnValue(() => null);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test('starts with defaults and without Prometheus', async () => {
  await import('../src/server.ts');
  expect(startWeather).toHaveBeenCalledWith({
    provider: { load: expect.any(Function) },
    city: 'Litomyšl',
    country: 'CZ',
    timeZone: 'Europe/Prague',
  });
  expect(startRadar).toHaveBeenCalled();
  expect(startPrometheus).not.toHaveBeenCalled();
  expect(http.Server.prototype.listen).toHaveBeenCalledWith(3000, expect.any(Function));
});

test('passes the configuration on and has no radar outside Czechia', async () => {
  vi.stubEnv('CITY', 'Berlin');
  vi.stubEnv('COUNTRY', 'DE');
  vi.stubEnv('PORT', '8080');
  vi.stubEnv('PROMETHEUS_URL', 'http://prometheus');
  vi.stubEnv('PROM_OUT_TEMPERATURE', 'out_t');
  vi.stubEnv('PROM_AIR_PM1', 'a');
  vi.stubEnv('PROM_AIR_PM2_5', 'b');
  vi.stubEnv('PROM_AIR_PM10', 'c');
  await import('../src/server.ts');
  expect(startWeather).toHaveBeenCalledWith(expect.objectContaining({ city: 'Berlin', country: 'DE' }));
  expect(startPrometheus).toHaveBeenCalledWith(
    expect.objectContaining({
      url: 'http://prometheus',
      outdoorTemperature: 'out_t',
      dust: { pm1: 'a', pm25: 'b', pm10: 'c' },
    }),
  );
  expect(startRadar).not.toHaveBeenCalled();
  expect(http.Server.prototype.listen).toHaveBeenCalledWith('8080', expect.any(Function));
});

test('reads the night mode', async () => {
  await import('../src/server.ts');
  expect(createApp).toHaveBeenLastCalledWith(expect.objectContaining({ night: undefined }));
  vi.resetModules();
  vi.stubEnv('NIGHT_MODE', 'on');
  vi.stubEnv('NIGHT_START', '23:00');
  vi.stubEnv('NIGHT_END', '5:30');
  vi.stubEnv('NIGHT_INTERVAL', '15');
  await import('../src/server.ts');
  expect(createApp).toHaveBeenLastCalledWith(
    expect.objectContaining({ night: { start: 1380, end: 330, interval: 15 } }),
  );
});
