// Texts shown on the display. They are in capitals; each style adjusts the case.
export interface Texts {
  locale: string; // for the name of the weekday
  decimalSeparator: string;
  time: string;
  in: string;
  out: string;
  humidity: string;
  temperature: string;
  temperatureShort: string;
  now: string;
  pressure: string;
  history: string;
  forecast: string;
  today: string;
  localRadar: string; // with capitals only where the names need them
  countryRadar: string;
  inAnHour: string;
  rain: [string, string, string, string]; // light to storm
  sources: Record<Source, string>;
}

export type Source = 'prometheus' | 'sensor' | 'online' | 'none';

export type Language = 'en' | 'cs';
