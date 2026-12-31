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
  radar: string;
  inAnHour: string;
  rain: [string, string, string, string]; // light to storm
  sources: Record<Source, string>;
}

// Prometheus holds the values of the agdata weather station.
export const SOURCE_SITES = { prometheus: 'agdatasmart.com', online: 'open-meteo.com' };

export type Source = 'prometheus' | 'sensor' | 'online' | 'demo' | 'none';
