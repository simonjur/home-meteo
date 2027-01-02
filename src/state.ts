import { fillHistory } from './prometheus.ts';
import type { Source } from './i18n/types.ts';
import type { Reading, ScreenState } from './types/display.ts';
import type { PrometheusValues } from './types/prometheus.ts';
import type { Radar } from './types/radar.ts';
import type { Weather } from './types/weather.ts';

interface Sources {
  now: Date;
  timeZone: string;
  nextUpdate?: number;
  weather: Weather | null;
  sensors: Partial<PrometheusValues>;
  radar: Radar | null | undefined;
  // Readings that sensors posted to this server
  indoor: Reading | null;
  outdoor: Reading | null;
}

function findSource(outdoor: Reading | null, sensors: Partial<PrometheusValues>, weather: Partial<Weather>): Source {
  if (outdoor) return 'sensor';
  if (sensors.outdoorTemperature !== undefined) return 'prometheus';
  return weather.temperature === undefined ? 'none' : 'online';
}

// Each value uses the best available source: posted reading, Prometheus, online weather.
export function buildState({
  now,
  timeZone,
  nextUpdate,
  weather: online,
  sensors,
  radar,
  indoor,
  outdoor,
}: Sources): ScreenState {
  const weather: Partial<Weather> = online ?? {};
  let { pressure, history } = weather;
  if (sensors.pressure !== undefined) {
    history = fillHistory(
      sensors.pressureHistory ?? new Array<null>(9).fill(null),
      sensors.pressure,
      history ?? [],
      pressure ?? sensors.pressure,
    );
    pressure = sensors.pressure;
    history[history.length - 1] = pressure;
  }
  return {
    now,
    timeZone,
    nextUpdate,
    indoor: indoor ?? {
      temperature: sensors.indoorTemperature,
      humidity: sensors.indoorHumidity,
    },
    outdoor: outdoor ?? {
      temperature: sensors.outdoorTemperature ?? weather.temperature,
      humidity: sensors.outdoorHumidity ?? weather.humidity,
    },
    outdoorSource: findSource(outdoor, sensors, weather),
    weather: {
      ...weather,
      min: sensors.outdoorMin ?? weather.min,
      max: sensors.outdoorMax ?? weather.max,
      pressure,
      history,
    },
    radar,
    air: sensors.air,
    outdoorHistory: {
      temperature: sensors.temperatureHistory ?? weather.temperatureHistory ?? [],
      humidity: sensors.humidityHistory ?? weather.humidityHistory ?? [],
    },
  };
}
