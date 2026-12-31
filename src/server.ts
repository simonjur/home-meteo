import { createApp } from './app.ts';
import { parseLanguage } from './i18n/index.ts';
import { startPrometheus } from './prometheus.ts';
import { startRadar } from './radar.ts';
import { startWeather } from './weather.ts';

// Reads the configuration and starts everything.

// Real environment variables take precedence over the .env file.
try {
  process.loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

const { env } = process;
const port = env.PORT || 3000;
const country = env.COUNTRY || 'CZ';
const timeZone = env.TZ || 'Europe/Prague';

const server = createApp({
  language: parseLanguage(env.LANGUAGE),
  timeZone,
  getWeather: startWeather({
    city: env.CITY || 'Litomyšl',
    country,
    timeZone,
    latitude: env.LATITUDE,
    longitude: env.LONGITUDE,
  }),
  getSensors: !env.PROMETHEUS_URL ? () => ({}) : startPrometheus({
    url: env.PROMETHEUS_URL,
    indoorTemperature: env.PROM_IN_TEMPERATURE,
    indoorHumidity: env.PROM_IN_HUMIDITY,
    outdoorTemperature: env.PROM_OUT_TEMPERATURE,
    outdoorHumidity: env.PROM_OUT_HUMIDITY,
    pressure: env.PROM_PRESSURE,
  }),
  // The radar covers only Czechia.
  getRadar: country.toUpperCase() === 'CZ' ? startRadar() : () => undefined,
});

server.listen(port, () => console.log(`Meteostation listening on port ${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(0));
