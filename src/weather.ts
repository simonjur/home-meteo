import type { Coordinates, Weather, WeatherProvider } from './types/weather.ts';

// Finds the location and keeps the weather of a provider up to date.

interface WeatherOptions {
  provider: WeatherProvider;
  city: string;
  country: string;
  timeZone: string;
  latitude?: string;
  longitude?: string;
}

export const NEXT_HOURS = 2; // how far ahead the forecast icon of the weather board looks

const REFRESH_MS = 10 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const MAX_AGE_MS = 2 * 60 * 60 * 1000;

export async function getJson<T>(url: string, params: Record<string, string>): Promise<T> {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

// The search of Open-Meteo is used for all providers.
async function findCity(city: string, country: string): Promise<Coordinates> {
  const { results = [] } = await getJson<{ results?: { name: string; latitude: number; longitude: number }[] }>(
    'https://geocoding-api.open-meteo.com/v1/search',
    {
      name: city,
      count: '1',
      countryCode: country,
    },
  );
  const [match] = results;
  if (!match) throw new Error(`city "${city}" not found in country "${country}"`);
  const { name, latitude, longitude } = match;
  const place = `${name}, ${country} (${latitude}, ${longitude})`;
  console.log(`Weather location: ${place.replace(/[\r\n]+/g, ' ')}`); // a name from outside must not add lines to the log
  return { latitude, longitude };
}

// Coordinates win over the city name when both are given.
export function startWeather({
  provider,
  city,
  country,
  timeZone,
  latitude,
  longitude,
}: WeatherOptions): () => Weather | null {
  let location: Coordinates | null =
    latitude && longitude ? { latitude: Number(latitude), longitude: Number(longitude) } : null;
  let latest: Weather | null = null;
  let fetchedAt = 0;

  async function refresh(): Promise<void> {
    let delay = REFRESH_MS;
    try {
      location = location || (await findCity(city, country));
      latest = { ...(await provider.load(location, timeZone)), location };
      fetchedAt = Date.now();
    } catch (error) {
      console.error('Weather update failed:', error instanceof Error ? error.message : error);
      delay = RETRY_MS;
    }
    setTimeout(refresh, delay).unref();
  }

  void refresh(); // handles its own errors
  return () => (Date.now() - fetchedAt < MAX_AGE_MS ? latest : null);
}
