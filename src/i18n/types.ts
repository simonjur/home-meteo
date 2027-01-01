export interface ClockParts {
  time: string;
  weekday: string;
  weekdayShort: string;
  date: string; // without the year
}

// Texts shown on the display.
export interface Texts {
  locale: string; // for the name of the weekday
  decimalSeparator: string;
  in: string;
  out: string;
  humidity: string;
  temperature: string;
  now: string;
  pressure: string;
  forecast: string;
  today: string;
  localRadar: string;
  countryRadar: string;
  inAnHour: string;
  airQuality: string;
  nightMode: string;
  updated: [string, string]; // before and after the number
  rainLevels: [string, string, string, string]; // light to storm
  // Titles of the forecast columns
  day: string;
  night: string;
  rain: string;
  sources: Record<Source, string>;
}

export type Source = 'prometheus' | 'sensor' | 'online' | 'none';

export type Language = 'en' | 'cs';
