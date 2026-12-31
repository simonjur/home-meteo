// Reads sensor values from Prometheus, one PromQL query per displayed value.
const REFRESH_MS = 60 * 1000;
const MAX_AGE_MS = 10 * 60 * 1000;
const HISTORY_STEP = 3 * 3600; // seconds
const HISTORY_POINTS = 9; // 24 hours ago until now
const CHART_STEP = 30 * 60; // seconds
const CHART_POINTS = 49;

export interface QueryResponse {
  data: { result: { value: [number, string] }[] };
}

export interface RangeResponse {
  data: { result: { values: [number, string][] }[] };
}

export type History = (number | null)[];

export interface PrometheusOptions {
  url: string;
  indoorTemperature?: string | undefined;
  indoorHumidity?: string | undefined;
  outdoorTemperature?: string | undefined;
  outdoorHumidity?: string | undefined;
  pressure?: string | undefined;
}

type ValueName =
  'indoorTemperature' | 'indoorHumidity' | 'outdoorTemperature' | 'outdoorHumidity' | 'outdoorMin' | 'outdoorMax' | 'pressure';

type HistoryName = 'pressureHistory' | 'temperatureHistory' | 'humidityHistory';

export type PrometheusValues = Record<ValueName, number | undefined> & Record<HistoryName, History | undefined>;

export function parseValue(response: QueryResponse): number | undefined {
  const [first] = response.data.result;
  if (!first) return undefined;
  const value = Number(first.value[1]);
  return Number.isFinite(value) ? value : undefined;
}

export function parseHistory(response: RangeResponse, start: number, step = HISTORY_STEP, points = HISTORY_POINTS): History {
  const history: History = Array<null>(points).fill(null);
  for (const [time, text] of response.data.result[0]?.values ?? []) {
    const index = Math.round((time - start) / step);
    const value = Number(text);
    if (index >= 0 && index < points && Number.isFinite(value)) history[index] = value;
  }
  return history;
}

// Fills hours the sensor has no data for from the online history, shifted by the current
// difference between the two sources so that the change of source does not look like a trend.
export function fillHistory(sensor: History, sensorNow: number, online: History, onlineNow: number): History {
  return sensor.map((value, index) => {
    const other = online[index] ?? null;
    return value ?? (other === null ? null : other + sensorNow - onlineNow);
  });
}

export function startPrometheus(options: PrometheusOptions): () => Partial<PrometheusValues> {
  const endpoint = `${options.url.replace(/\/+$/, '')}/api/v1`;
  const cache = new Map<ValueName, { value: number; fetchedAt: number }>();
  const histories: Partial<Record<HistoryName, History>> = {};

  const outdoor = options.outdoorTemperature;
  const queries: Record<ValueName, string | undefined> = {
    indoorTemperature: options.indoorTemperature,
    indoorHumidity: options.indoorHumidity,
    outdoorTemperature: outdoor,
    outdoorHumidity: options.outdoorHumidity,
    outdoorMin: outdoor && `min_over_time((${outdoor})[24h:5m])`,
    outdoorMax: outdoor && `max_over_time((${outdoor})[24h:5m])`,
    pressure: options.pressure,
  };

  async function getJson<T>(path: string, params: Record<string, string>): Promise<T> {
    const response = await fetch(`${endpoint}/${path}?${new URLSearchParams(params)}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json() as T;
  }

  const logFailure = (name: string, error: unknown) =>
    console.error(`Prometheus ${name} failed:`, error instanceof Error ? error.message : error);

  async function update(name: ValueName, query: string): Promise<void> {
    try {
      const value = parseValue(await getJson<QueryResponse>('query', { query }));
      if (value === undefined) throw new Error('query returned no value');
      cache.set(name, { value, fetchedAt: Date.now() });
    } catch (error) {
      logFailure(name, error);
    }
  }

  async function updateHistory(name: HistoryName, query: string, step: number, points: number): Promise<void> {
    const end = Math.floor(Date.now() / 1000);
    const start = end - (points - 1) * step;
    try {
      histories[name] = parseHistory(await getJson<RangeResponse>('query_range', {
        query, start: String(start), end: String(end), step: String(step),
      }), start, step, points);
    } catch (error) {
      logFailure(name, error);
    }
  }

  async function refresh(): Promise<void> {
    await Promise.all([
      ...Object.entries(queries).map(([name, query]) => query && update(name as ValueName, query)),
      options.pressure && updateHistory('pressureHistory', options.pressure, HISTORY_STEP, HISTORY_POINTS),
      outdoor && updateHistory('temperatureHistory', outdoor, CHART_STEP, CHART_POINTS),
      options.outdoorHumidity && updateHistory('humidityHistory', options.outdoorHumidity, CHART_STEP, CHART_POINTS),
    ]);
    setTimeout(refresh, REFRESH_MS).unref();
  }

  refresh();
  return () => {
    const values: Partial<PrometheusValues> = {};
    for (const name of Object.keys(queries) as ValueName[]) {
      const entry = cache.get(name);
      if (entry && Date.now() - entry.fetchedAt < MAX_AGE_MS) values[name] = entry.value;
    }
    if (values.pressure !== undefined) values.pressureHistory = histories.pressureHistory;
    if (values.outdoorTemperature !== undefined) values.temperatureHistory = histories.temperatureHistory;
    if (values.outdoorHumidity !== undefined) values.humidityHistory = histories.humidityHistory;
    return values;
  };
}
