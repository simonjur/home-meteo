export type History = (number | null)[];

export type ValueName =
  'indoorTemperature' | 'indoorHumidity' | 'outdoorTemperature' | 'outdoorHumidity' | 'outdoorMin' | 'outdoorMax' | 'pressure';

// Fine dust by the size of its particles in µm
export type DustName = 'pm1' | 'pm25' | 'pm10';

export interface Dust {
  value: number | undefined; // µg/m³
  history: History; // averages of the last 7 days
}

export type HistoryName = 'pressureHistory' | 'temperatureHistory' | 'humidityHistory';

export type PrometheusValues = Record<ValueName, number | undefined> & Record<HistoryName, History | undefined> & {
  air: Record<DustName, Dust> | undefined; // undefined: no air quality board
};
