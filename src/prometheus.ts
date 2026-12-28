// Reads sensor values from Prometheus, one PromQL query per displayed value.
const REFRESH_MS = 60 * 1000;
const MAX_AGE_MS = 10 * 60 * 1000;

export interface QueryResponse {
  data: { result: { value: [number, string] }[] };
}

export interface PrometheusOptions {
  url: string;
  indoorTemperature?: string | undefined;
  indoorHumidity?: string | undefined;
  outdoorTemperature?: string | undefined;
  outdoorHumidity?: string | undefined;
}

export type PrometheusValues = Record<
  'indoorTemperature' | 'indoorHumidity' | 'outdoorTemperature' | 'outdoorHumidity' | 'outdoorMin' | 'outdoorMax',
  number | undefined
>;

export function parseValue(response: QueryResponse): number | undefined {
  const [first] = response.data.result;
  if (!first) return undefined;
  const value = Number(first.value[1]);
  return Number.isFinite(value) ? value : undefined;
}

export function startPrometheus(options: PrometheusOptions): () => Partial<PrometheusValues> {
  const endpoint = `${options.url.replace(/\/+$/, '')}/api/v1/query`;
  const cache = new Map<string, { value: number; fetchedAt: number }>();

  const outdoor = options.outdoorTemperature;
  const queries: Record<keyof PrometheusValues, string | undefined> = {
    indoorTemperature: options.indoorTemperature,
    indoorHumidity: options.indoorHumidity,
    outdoorTemperature: outdoor,
    outdoorHumidity: options.outdoorHumidity,
    outdoorMin: outdoor && `min_over_time((${outdoor})[24h:5m])`,
    outdoorMax: outdoor && `max_over_time((${outdoor})[24h:5m])`,
  };

  async function update(name: string, query: string): Promise<void> {
    try {
      const response = await fetch(`${endpoint}?${new URLSearchParams({ query })}`, {
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const value = parseValue(await response.json() as QueryResponse);
      if (value === undefined) throw new Error('query returned no value');
      cache.set(name, { value, fetchedAt: Date.now() });
    } catch (error) {
      console.error(`Prometheus ${name} failed:`, error instanceof Error ? error.message : error);
    }
  }

  async function refresh(): Promise<void> {
    await Promise.all(Object.entries(queries).map(([name, query]) => query && update(name, query)));
    setTimeout(refresh, REFRESH_MS).unref();
  }

  refresh();
  return () => {
    const values: Partial<PrometheusValues> = {};
    for (const name of Object.keys(queries) as (keyof PrometheusValues)[]) {
      const entry = cache.get(name);
      if (entry && Date.now() - entry.fetchedAt < MAX_AGE_MS) values[name] = entry.value;
    }
    return values;
  };
}
