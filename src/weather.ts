// Outdoor weather from Open-Meteo (free, no API key).
export type Condition = 'sun' | 'moon' | 'partly' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';

export interface Day {
  start: number; // local midnight in milliseconds
  condition: Condition | null;
  min: number | null;
  max: number | null;
  rain: number | null; // mm
  rainChance: number | null; // percent
}

export interface Weather {
  temperature: number;
  humidity: number;
  pressure: number;
  history: (number | null)[];
  min: number;
  max: number;
  now: Condition | null;
  next: Condition | null;
  temperatureHistory: (number | null)[]; // hourly, last 24 hours
  humidityHistory: (number | null)[];
  days: Day[];
  location?: Coordinates | undefined;
}

export interface Forecast {
  current: {
    time: number;
    temperature_2m: number;
    relative_humidity_2m: number;
    surface_pressure: number;
    weather_code: number;
    is_day: number;
  };
  hourly: {
    time: number[];
    temperature_2m: (number | null)[];
    relative_humidity_2m: (number | null)[];
    surface_pressure: (number | null)[];
    weather_code: (number | null)[];
  };
  daily: {
    time: number[];
    weather_code: (number | null)[];
    temperature_2m_min: (number | null)[];
    temperature_2m_max: (number | null)[];
    precipitation_sum: (number | null)[];
    precipitation_probability_max: (number | null)[];
  };
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

interface WeatherOptions {
  city: string;
  country: string;
  timeZone: string;
  latitude?: string | undefined;
  longitude?: string | undefined;
}

const HOUR = 3600;
const REFRESH_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

function conditionFromCode(code: number | null, isDay: boolean): Condition | null {
  if (code === null) return null;
  if (code <= 1) return isDay ? 'sun' : 'moon';
  if (code === 2) return isDay ? 'partly' : 'cloud';
  if (code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'rain';
}

export function parseForecast(data: Forecast): Weather {
  const { current, hourly, daily } = data;
  const indexAt = (time: number) => hourly.time.indexOf(Math.floor(time / HOUR) * HOUR);
  const at = (series: (number | null)[], time: number) => series[indexAt(time)] ?? null;

  const history: (number | null)[] = [];
  for (let hoursAgo = 24; hoursAgo >= 0; hoursAgo -= 3) {
    history.push(
      hoursAgo === 0
        ? current.surface_pressure
        : at(hourly.surface_pressure, current.time - hoursAgo * HOUR)
    );
  }

  const nowIndex = indexAt(current.time);
  const lastDay = hourly.temperature_2m
    .slice(Math.max(0, nowIndex - 24), nowIndex + 1)
    .concat(current.temperature_2m)
    .filter((value) => value !== null);

  const lastHours = (series: (number | null)[]) => series.slice(Math.max(0, nowIndex - 24), nowIndex + 1);

  const later = current.time + 12 * HOUR;
  return {
    temperature: current.temperature_2m,
    humidity: current.relative_humidity_2m,
    pressure: current.surface_pressure,
    history,
    min: Math.min(...lastDay),
    max: Math.max(...lastDay),
    now: conditionFromCode(current.weather_code, current.is_day === 1),
    // The forecast icon always uses the daytime variant, like the original station.
    next: conditionFromCode(at(hourly.weather_code, later), true),
    temperatureHistory: lastHours(hourly.temperature_2m),
    humidityHistory: lastHours(hourly.relative_humidity_2m),
    days: daily.time.map((time, index) => ({
      start: time * 1000,
      condition: conditionFromCode(daily.weather_code[index] ?? null, true),
      min: daily.temperature_2m_min[index] ?? null,
      max: daily.temperature_2m_max[index] ?? null,
      rain: daily.precipitation_sum[index] ?? null,
      rainChance: daily.precipitation_probability_max[index] ?? null,
    })),
  };
}

async function getJson<T>(url: string, params: Record<string, string>): Promise<T> {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json() as T;
}

async function findCity(city: string, country: string): Promise<Coordinates> {
  const { results = [] } = await getJson<{ results?: { name: string; latitude: number; longitude: number }[] }>('https://geocoding-api.open-meteo.com/v1/search', {
    name: city, count: '1', countryCode: country,
  });
  const [match] = results;
  if (!match) throw new Error(`city "${city}" not found in country "${country}"`);
  const { name, latitude, longitude } = match;
  console.log(`Weather location: ${name}, ${country} (${latitude}, ${longitude})`);
  return { latitude, longitude };
}

// Coordinates win over the city name when both are given.
export function startWeather({ city, country, timeZone, latitude, longitude }: WeatherOptions): () => Weather | null {
  let location: Coordinates | null = latitude && longitude ? { latitude: Number(latitude), longitude: Number(longitude) } : null;
  let latest: Weather | null = null;
  let fetchedAt = 0;

  async function refresh(): Promise<void> {
    let delay = REFRESH_MS;
    try {
      location = location || await findCity(city, country);
      const forecast = await getJson<Forecast>('https://api.open-meteo.com/v1/forecast', {
        latitude: String(location.latitude),
        longitude: String(location.longitude),
        current: 'temperature_2m,relative_humidity_2m,surface_pressure,weather_code,is_day',
        hourly: 'temperature_2m,relative_humidity_2m,surface_pressure,weather_code',
        daily: 'weather_code,temperature_2m_min,temperature_2m_max,precipitation_sum,precipitation_probability_max',
        timezone: timeZone, // for the start of the days; times are still in UTC
        past_days: '1',
        forecast_days: '6',
        timeformat: 'unixtime',
      });
      latest = { ...parseForecast(forecast), location };
      fetchedAt = Date.now();
    } catch (error) {
      console.error('Weather update failed:', error instanceof Error ? error.message : error);
      delay = RETRY_MS;
    }
    setTimeout(refresh, delay).unref();
  }

  refresh();
  return () => (Date.now() - fetchedAt < MAX_AGE_MS ? latest : null);
}
