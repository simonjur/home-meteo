import type { DustName, History, HistoryName, PrometheusValues, ValueName } from './types/prometheus.ts';

// Reads sensor values from Prometheus, one PromQL query per displayed value.
const REFRESH_MS = 60 * 1000;
const MAX_AGE_MS = 10 * 60 * 1000;
const HISTORY_STEP = 3 * 3600; // seconds
const HISTORY_POINTS = 9; // 24 hours ago until now
const CHART_STEP = 30 * 60; // seconds
const CHART_POINTS = 49;
export const DUST_STEP = 3 * 3600; // seconds
export const DUST_POINTS = 56; // 7 days

interface QueryResponse {
  data: { result: { value: [number, string] }[] };
}

interface RangeResponse {
  data: { result: { values: [number, string][] }[] };
}

interface PrometheusOptions {
  url: string;
  indoorTemperature?: string;
  indoorHumidity?: string;
  outdoorTemperature?: string;
  outdoorHumidity?: string;
  pressure?: string;
  dust?: Record<DustName, string | undefined>;
}

export function parseValue(response: QueryResponse): number | undefined {
  const [first] = response.data.result;
  if (!first) return undefined;
  const value = Number(first.value[1]);
  return Number.isFinite(value) ? value : undefined;
}

export function parseHistory(
  response: RangeResponse,
  start: number,
  step = HISTORY_STEP,
  points = HISTORY_POINTS,
): History {
  const history: History = new Array<null>(points).fill(null);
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

// The averages are for fixed parts of the day, the last of which is not over yet.
export const dustEnd = (now: number) => Math.ceil(now / (DUST_STEP * 1000)) * DUST_STEP * 1000;

export function startPrometheus(options: PrometheusOptions): () => Partial<PrometheusValues> {
  const endpoint = `${options.url.replace(/(?<!\/)\/+$/, '')}/api/v1`;
  const cache = new Map<ValueName | DustName, { value: number; fetchedAt: number }>();
  const histories: Partial<Record<HistoryName | DustName, History>> = {};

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
  const dust = Object.entries(options.dust ?? {}).filter(([, query]) => query) as [DustName, string][];

  async function getJson<T>(path: string, params: Record<string, string>): Promise<T> {
    const response = await fetch(`${endpoint}/${path}?${new URLSearchParams(params)}`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as T;
  }

  const logFailure = (name: string, error: unknown) =>
    console.error(`Prometheus ${name} failed:`, error instanceof Error ? error.message : error);

  async function update(name: ValueName | DustName, query: string): Promise<void> {
    try {
      const value = parseValue(await getJson<QueryResponse>('query', { query }));
      if (value === undefined) throw new Error('query returned no value');
      cache.set(name, { value, fetchedAt: Date.now() });
    } catch (error) {
      logFailure(name, error);
    }
  }

  async function updateHistory(
    name: HistoryName | DustName,
    query: string,
    step: number,
    points: number,
    end = Math.floor(Date.now() / 1000),
  ): Promise<void> {
    const start = end - (points - 1) * step;
    try {
      histories[name] = parseHistory(
        await getJson<RangeResponse>('query_range', {
          query,
          start: String(start),
          end: String(end),
          step: String(step),
        }),
        start,
        step,
        points,
      );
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
      ...dust.flatMap(([name, query]) => [
        update(name, query),
        updateHistory(
          name,
          `avg_over_time((${query})[${DUST_STEP}s:5m])`,
          DUST_STEP,
          DUST_POINTS,
          dustEnd(Date.now()) / 1000,
        ),
      ]),
    ]);
    setTimeout(refresh, REFRESH_MS).unref();
  }

  void refresh(); // handles its own errors
  return () => {
    const values: Partial<PrometheusValues> = {};
    const current = (name: ValueName | DustName) => {
      const entry = cache.get(name);
      return entry && Date.now() - entry.fetchedAt < MAX_AGE_MS ? entry.value : undefined;
    };
    for (const name of Object.keys(queries) as ValueName[]) {
      const value = current(name);
      if (value !== undefined) values[name] = value;
    }
    if (dust.length) {
      const read = (name: DustName) => {
        const value = current(name);
        return { value, history: (value !== undefined && histories[name]) || [] };
      };
      values.air = { pm1: read('pm1'), pm25: read('pm25'), pm10: read('pm10') };
    }
    if (values.pressure !== undefined) values.pressureHistory = histories.pressureHistory;
    if (values.outdoorTemperature !== undefined) values.temperatureHistory = histories.temperatureHistory;
    if (values.outdoorHumidity !== undefined) values.humidityHistory = histories.humidityHistory;
    return values;
  };
}
