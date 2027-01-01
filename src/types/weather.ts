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

export interface Coordinates {
  latitude: number;
  longitude: number;
}

// A source of online weather. To add one, implement this in src/weather/ and pass it to
// startWeather() in src/server.ts.
export interface WeatherProvider {
  // Gives the current weather, the last 24 hours and the forecast. Fails if there is no
  // usable answer; the last weather then stays and the next try follows in a minute.
  load(location: Coordinates, timeZone: string): Promise<Weather>;
}
