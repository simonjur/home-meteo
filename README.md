# Home kindle meteostation

[![Quality gate](https://sonarcloud.io/api/project_badges/measure?project=simonjur_home-meteo&metric=alert_status)](https://sonarcloud.io/summary/overall?id=simonjur_home-meteo)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=simonjur_home-meteo&metric=coverage)](https://sonarcloud.io/summary/overall?id=simonjur_home-meteo)
[![Bugs](https://sonarcloud.io/api/project_badges/measure?project=simonjur_home-meteo&metric=bugs)](https://sonarcloud.io/summary/overall?id=simonjur_home-meteo)
[![Vulnerabilities](https://sonarcloud.io/api/project_badges/measure?project=simonjur_home-meteo&metric=vulnerabilities)](https://sonarcloud.io/summary/overall?id=simonjur_home-meteo)

A small TypeScript server that shows a black and white weather station on a Kindle browser.

> [!IMPORTANT]
> **This project was created with the help of AI.** Most of the code, tests and documentation were written by [Claude Code](https://claude.com/claude-code) from the author's instructions. The author decided what to build and tried it at home, on one jailbroken Kindle 11th generation with firmware 5.19.2.0.1.
>
> - It is a hobby project without any warranty. Read the code before you rely on it.
> - The author created it for their own specific needs. The code is **not** meant to be used in any production codebase or anywhere outside a homelab.

## Screenshots

All boards with sample data, in the styles `tiles`, `poster` and `timetable`:

| Weather                                                                                    | Outdoor                                                                                    | Forecast                                                                                     | Local radar                                                                            | Radar of Czechia                                                                                          | Air quality                                                                                |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| ![Weather board, tiles style](tests/layout/expected/portrait-en-tiles-weather.png)         | ![Outdoor board, tiles style](tests/layout/expected/portrait-en-tiles-outdoor.png)         | ![Forecast board, tiles style](tests/layout/expected/portrait-en-tiles-forecast.png)         | ![Radar board, tiles style](tests/layout/expected/portrait-en-tiles-radar.png)         | ![Radar board of Czechia, tiles style](tests/layout/expected/portrait-en-tiles-radar-country.png)         | ![Air quality board, tiles style](tests/layout/expected/portrait-en-tiles-air.png)         |
| ![Weather board, poster style](tests/layout/expected/portrait-en-poster-weather.png)       | ![Outdoor board, poster style](tests/layout/expected/portrait-en-poster-outdoor.png)       | ![Forecast board, poster style](tests/layout/expected/portrait-en-poster-forecast.png)       | ![Radar board, poster style](tests/layout/expected/portrait-en-poster-radar.png)       | ![Radar board of Czechia, poster style](tests/layout/expected/portrait-en-poster-radar-country.png)       | ![Air quality board, poster style](tests/layout/expected/portrait-en-poster-air.png)       |
| ![Weather board, timetable style](tests/layout/expected/portrait-en-timetable-weather.png) | ![Outdoor board, timetable style](tests/layout/expected/portrait-en-timetable-outdoor.png) | ![Forecast board, timetable style](tests/layout/expected/portrait-en-timetable-forecast.png) | ![Radar board, timetable style](tests/layout/expected/portrait-en-timetable-radar.png) | ![Radar board of Czechia, timetable style](tests/layout/expected/portrait-en-timetable-radar-country.png) | ![Air quality board, timetable style](tests/layout/expected/portrait-en-timetable-air.png) |

## Run

Create the configuration first:

```sh
cp .env.example .env   # then edit it
```

With Docker Compose:

```sh
cp docker-compose.example.yml docker-compose.yml
docker compose up -d
```

To update to the newest image, run `docker compose pull && docker compose up -d`.

With plain Docker:

```sh
docker run -d --name meteo --restart unless-stopped -p 3000:3000 \
  --env-file .env \
  ghcr.io/simonjur/home-meteo:latest
```

Then open `http://<server-ip>:3000/` on the Kindle. Without Docker: `npm start`, which reads the same `.env` file. Real environment variables take precedence over it.

| Variable                                                                                                | Meaning                                                                                                                    |
| ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `CITY`, `COUNTRY`                                                                                       | Location for online weather from [Open-Meteo](https://open-meteo.com/), default `Litomyšl`, `CZ` (two-letter country code) |
| `LATITUDE`, `LONGITUDE`                                                                                 | Optional exact location, used instead of the city                                                                          |
| `TZ`                                                                                                    | Time zone of the clock, default `Europe/Prague`                                                                            |
| `NIGHT_MODE`                                                                                            | `on` for [night mode](#night-mode), default `off`                                                                          |
| `NIGHT_START`, `NIGHT_END`                                                                              | Times at which the night begins and ends, default `22:00` and `6:00`. The same time twice means always                     |
| `NIGHT_INTERVAL`                                                                                        | Minutes between updates at night, 1 to 60, default `10`                                                                    |
| `LANGUAGE`                                                                                              | Language of the display: `en` (default) or `cs` (Czech)                                                                    |
| `PORT`                                                                                                  | Listening port, default `3000`. With Docker Compose, the port on the host                                                  |
| `PROMETHEUS_URL`                                                                                        | Optional Prometheus server without login, for example `http://192.168.1.10:9090`                                           |
| `PROM_IN_TEMPERATURE`, `PROM_IN_HUMIDITY`, `PROM_OUT_TEMPERATURE`, `PROM_OUT_HUMIDITY`, `PROM_PRESSURE` | PromQL query for each value, in °C, % and hPa                                                                              |
| `PROM_AIR_PM1`, `PROM_AIR_PM2_5`, `PROM_AIR_PM10`                                                       | PromQL queries for fine dust in µg/m³. With at least one of them there is an air quality board                             |

## Kindle

The layout targets the Kindle 11th generation (1072 x 1448) and adapts to the height left by the browser bars. Open `/device` on the Kindle to see the size and browser it reports.

### Styles

- `http://<server-ip>:3000/?style=tiles`: each value on its own gray tile, the most important one on black (default)
- `http://<server-ip>:3000/?style=poster`: black title bar and large digits between thick lines
- `http://<server-ip>:3000/?style=timetable`: rows and columns in narrow letters, with the tallest digits

Options can be combined, for example `?style=tiles&rotate=90`.

### Boards

There are up to six boards; the dots at the bottom show the active one:

1. Weather
2. Outdoor details: source of the values, and temperature, humidity and pressure with their charts of the last 24 hours, which name the highest and lowest value
3. Forecast for 5 days; the temperature with a moon is the lowest one, at night
4. Rain radar of the area around Litomyšl, now and in one hour, with a ring at your location. Shown only if `COUNTRY` is `CZ`
5. The same radar for the whole of Czechia. Also only for `CZ`
6. Air quality: PM1, PM2.5 and PM10 now, and bars of their averages for every 3 hours of the last 7 days, all with the same scale. The face next to PM2.5 smiles up to 15 µg/m³, is neutral up to 25 and cries above; its chart has lines at both limits. Shown only with the `PROM_AIR_...` queries

The radar shows only rain that reaches the ground, and says so if there is no image from the last 20 minutes. Its data comes from the [Czech Hydrometeorological Institute](https://opendata.chmi.cz) (ČHMÚ) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the border is from [Natural Earth](https://www.naturalearthdata.com).

Click or tap the right half of the page for the next board and the left half for the previous one. `?board=2` opens a board directly.

### Night mode

With `NIGHT_MODE=on` the display loads new data only every 10 minutes at night. The clock stays at the time of the last update, too. A moon and the minutes since then are below the time, which is smaller at night; on the other boards they are in the title. Only this text changes every minute, and the page does not flash to clear ghosting. A click or tap still shows another board at once, with new data.

The server tells the web page and the Kindle script when to update, so the settings are only in its `.env`. A Kindle script installed before this was added has to be installed again.

### Landscape

The layout switches to two columns when the browser window is wider than it is tall. If the Kindle browser stays in portrait when you turn the device, rotate the page itself:

- `http://<server-ip>:3000/?rotate=90`: turn the Kindle counterclockwise
- `http://<server-ip>:3000/?rotate=270`: turn the Kindle clockwise

### PNG image

`/screen.png` returns the display as an 8-bit grayscale PNG, for a [jailbroken Kindle](https://kindlemodding.org/jailbreaking/Vera/) or any other e-ink device that shows images. The default size is the full Kindle 11 screen, 1072 x 1448.

| Parameter             | Meaning                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `style`               | `tiles` (default), `poster` or `timetable`                                                                                     |
| `rotate`              | `90` or `270` for landscape content                                                                                            |
| `board`               | `1` to `6`, also draws the dots. Without it, the weather board without dots                                                    |
| `w`, `h`              | Image size in pixels, 100 to 4000 each                                                                                         |
| `age`                 | Minutes since the last update, shown in night mode, default `0`                                                                |
| `battery`, `charging` | Battery level in percent, and `1` while charging. The Kindle script adds them by itself                                        |
| `ip`, `wifi`          | IP address and Wi-Fi signal in percent, shown in the bottom line; the signal is drawn as bars. Also added by the Kindle script |

For example: `http://<server-ip>:3000/screen.png?style=tiles&rotate=90`

In night mode the header `X-Next-Update` has the seconds until the next update. `/age.png` takes the same parameters and returns only the text with the minutes; its place in the whole image, x and y in pixels, is in the header `X-Position`.

### Example addresses

For a server started with `npm start` on the same computer.

Web page:

- Default: <http://localhost:3000/>
- Poster style: <http://localhost:3000/?style=poster>
- Timetable style: <http://localhost:3000/?style=timetable>
- Rotated: <http://localhost:3000/?rotate=90>
- Poster, rotated the other way: <http://localhost:3000/?style=poster&rotate=270>
- Outdoor details: <http://localhost:3000/?style=tiles&board=2>
- Forecast: <http://localhost:3000/?style=tiles&board=3>
- Local radar: <http://localhost:3000/?style=tiles&board=4>
- Radar of Czechia: <http://localhost:3000/?style=tiles&board=5>
- Air quality: <http://localhost:3000/?style=tiles&board=6>
- With device status: <http://localhost:3000/?style=tiles&battery=82&ip=192.168.1.20&wifi=100>
- Browser size and version: <http://localhost:3000/device>

PNG image:

- Kindle 11, portrait: <http://localhost:3000/screen.png?style=tiles>
- Kindle 11, content rotated: <http://localhost:3000/screen.png?style=tiles&rotate=90>
- Landscape image: <http://localhost:3000/screen.png?style=tiles&w=1448&h=1072>
- Outdoor details: <http://localhost:3000/screen.png?style=tiles&board=2>
- Local radar: <http://localhost:3000/screen.png?style=tiles&board=4>
- Radar of Czechia: <http://localhost:3000/screen.png?style=tiles&board=5>
- Air quality: <http://localhost:3000/screen.png?style=tiles&board=6>
- Forecast, landscape: <http://localhost:3000/screen.png?style=timetable&board=3&w=1448&h=1072>
- Smaller screen: <http://localhost:3000/screen.png?style=timetable&w=758&h=1024>
- Battery charging, weak Wi-Fi: <http://localhost:3000/screen.png?style=tiles&battery=57&charging=1&ip=192.168.1.20&wifi=40>
- Battery almost empty: <http://localhost:3000/screen.png?style=timetable&battery=8&ip=192.168.1.20&wifi=80>

In a terminal, put the address in quotes, because `&` has a special meaning there:

```sh
curl -o meteo.png 'http://localhost:3000/screen.png?style=tiles&battery=82&wifi=100'
```

### Jailbroken Kindle

The server keeps running on your computer or home server. The Kindle only gets the small script in `kindle/`, which downloads the image and shows it. You need a jailbroken Kindle with SSH access. Run this on your computer:

```sh
./kindle/install.sh root@<kindle-ip>
```

It asks for the server address and the Kindle password, shows a test image, and sets up start after reboot. The read-only root partition is unlocked only to add `/etc/upstart/meteo.conf` and is locked again right after. Settings are saved in `kindle/meteo.conf`; edit the file and run the installer again to change them.

```sh
ssh root@<kindle-ip> sh /mnt/us/meteo/meteo.sh stop     # also: start, status, once
./kindle/install.sh root@<kindle-ip> --uninstall        # remove everything
```

Tap the right half of the screen for the next board and the left half for the previous one. After 5 minutes without a touch, the weather returns. While the display runs, the Kindle interface gets no touches. Hold a finger on the screen for 5 seconds and lift it to end the display and return to the Kindle; start it again with `meteo.sh start` or by restarting the Kindle. Set `TOUCH=0` in `kindle/meteo.conf` to turn this off.

Touches are read by the small program `kindle/touch`. To build it from `touch.c` yourself, run `kindle/build-touch.sh` (needs Docker).

The script uses [FBInk](https://github.com/NiLuJe/FBInk) if installed, otherwise the built-in `eips`. It keeps the Kindle awake, so leave it on a charger.

## Development

Requires Node.js 24 or newer, which runs TypeScript directly, so there is no build step.

```sh
npm install
npm run typecheck
npm run lint
npm run format
npm test
```

`tests/` has a test file for each source file with logic. They replace the network and the clock, so they need no internet and no Prometheus.

`tests/layout` starts the server with sample data from `tests/providers.ts` and compares every board with an approved image in `tests/layout/expected`. If a test fails, the new image is in `tests/layout/actual`. After an intended change of the layout, update the approved images and look at them before you commit. The screenshots above are the same files:

```sh
npm run test:update-layout
```

Two reports show how good the tests are. Neither is in git:

```sh
npm run test:coverage
npm run test:mutation -- --mutate src/app.ts
```

- Coverage shows how much of the code the tests run. Open `coverage/index.html` to see it line by line. Each run of the GitHub workflow shows the table on its page and keeps the report as the `coverage` artifact for 30 days.
- Mutation tests ([Stryker](https://stryker-mutator.io)) make small changes to the code and check that a test fails for each. Open `reports/mutation.html` to see the changes that no test noticed. Without `--mutate` they check all files, which takes much longer.

### Fonts

`src/fonts/` contains [Inter](https://rsms.me/inter/) for the styles `tiles` and `poster`, and [Barlow Condensed](https://github.com/jpt/barlow) for `timetable`. Each has two weights, and each weight two formats:

- `.woff2` for the web page. The Kindle browser does not have these fonts, so the page downloads them from this server. That also works without internet access.
- `.ttf` for `/screen.png`. The server draws the PNG with [resvg](https://github.com/thx/resvg-js), which cannot read WOFF2. The Docker image has no fonts of its own, so without these files the PNG would have no text.

The files are reduced to Latin letters, including the Czech ones, to stay small. A language with other letters needs new files. Both fonts have their own license, the SIL Open Font License, in `src/fonts/LICENSE` (Inter) and `src/fonts/LICENSE-barlow`.

## Sensors

Indoor values come only from your own sensors. Outdoor sensors are optional and replace the online temperature, humidity and pressure. Hours missing in the sensor's pressure history are filled from Open-Meteo, shifted to match the sensor. Weather icons always come from Open-Meteo.

Sensors can be read from Prometheus (see the variables above) or can post their values, which then take precedence:

```sh
curl -X POST http://<server-ip>:3000/api/readings/in -d '{"temperature": 21.5, "humidity": 45}'
curl -X POST http://<server-ip>:3000/api/readings/out -d '{"temperature": 3.2, "humidity": 80}'
```

Readings are kept in memory and expire after one hour. The API has no authentication, so keep the server on your home network.
