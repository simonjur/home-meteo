export type History = (number | null)[];

export type ValueName =
  'indoorTemperature' | 'indoorHumidity' | 'outdoorTemperature' | 'outdoorHumidity' | 'outdoorMin' | 'outdoorMax' | 'pressure';

export type HistoryName = 'pressureHistory' | 'temperatureHistory' | 'humidityHistory';

export type PrometheusValues = Record<ValueName, number | undefined> & Record<HistoryName, History | undefined>;
