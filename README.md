# Race Pace

Compare two Formula 1 drivers in one race: lap pace, tyre stints, pit stops and the field order.

An independent project by [Mateusz Kropidłowski](https://mateuszkropidlowski.dev). **Demo timings and strategies are simulated, not historical results.** See [data provenance and import instructions](tools/Import/README.md). The local OpenF1 export is excluded from Git and the API image.

## Live demo

- Dashboard: [race.mateuszkropidlowski.dev](https://race.mateuszkropidlowski.dev/)
- API: [race-pace-x8ms.onrender.com/health](https://race-pace-x8ms.onrender.com/health) ([OpenAPI](https://race-pace-x8ms.onrender.com/openapi/v1.json))
- Default comparison: [Italy 2024 · Leclerc vs Piastri](https://race.mateuszkropidlowski.dev/?race=italy-2024&driverA=16&driverB=81)

On the first visit the dashboard shows a saved synthetic example while the free API wakes. After live data has loaded, returning to Italy keeps the previous race on screen until the live comparison is ready.

The public API serves only synthetic data.

Lap times, Italy 2024 Leclerc vs Piastri:

| Desktop | Mobile |
| --- | --- |
| ![Desktop comparison view](docs/screenshots/desktop.png) | ![Mobile comparison view](docs/screenshots/mobile.png) |

Gap chart from lap 1:

| Desktop | Mobile |
| --- | --- |
| ![Desktop gap chart](docs/screenshots/desktop-gap.png) | ![Mobile gap chart](docs/screenshots/mobile-gap.png) |

Stint analysis:

| Desktop | Mobile |
| --- | --- |
| ![Desktop stint analysis](docs/screenshots/desktop-stints.png) | ![Mobile stint analysis](docs/screenshots/mobile-stints.png) |

## First version

- Any two drivers from six Grands Prix: Italy, Britain and Abu Dhabi in 2024, Australia in 2025, and Belgium and São Paulo in 2026. Spa is 44 laps and Interlagos is 71. The 2026 races include Audi and Cadillac, so each has 22 cars.
- Median race pace, lap times, tyre strategy and pit-stop time.
- Per-stint analysis for both drivers: compound, laps, median of included laps, and lap-time change in ms/lap when a stint has at least three included laps. The whole stint row sets that range and updates the shareable link. Choose the selected stint again to restore the full race.
- A Gap chart of the running sum of Driver A minus Driver B lap times from lap 1, including pits and safety-car laps. The selected range only limits what is shown. While a new range loads, the axis already follows that range. The line stops after the first missing lap time.
- A classification ordered by laps completed, then total time. The leader shows the race time, drivers on the same lap count show the gap, and a shorter run shows the laps behind. Drivers marked DNF, DNS or DSQ show that status instead. Click a driver to set Driver A or Driver B. A stopwatch marks the fastest total. On the public demo that order is simulated, not the official result.
- Notes for Classification, Lap times or Gap, and Stint analysis sit behind a small info button next to each heading. The note opens on hover, focus, or tap, and closes on Escape, a click outside, or a second tap.
- Changing race keeps the selected pair by driver code, because numbers change between seasons (VER is 1 in 2024 and 3 in 2026, NOR is 4 and 1). Clean laps and the Lap times or Gap view stay as set. The lap range resets to the full race. If a driver is not in the new race, the dashboard says so. Existing links that use driver numbers still open the same pair.
- While the next race, driver pair, or lap range loads, the previous comparison stays on screen, dimmed, so the layout does not jump. The race picker updates at once. Export stays disabled until the new comparison is ready. The chart axis and cursor follow the selected lap range.
- A collapsed “Same pair in other races” list that loads only when expanded, shows each race’s median delta, and opens that race from a row.
- A shareable link that restores the selected race, drivers, lap range and Gap chart.
- An Export image button that downloads a PNG of the current comparison: race, drivers, lap range, medians, lap counts, tyre strategy and the synthetic-data label. Export image writes a 1200-wide PNG sized to the comparison content, named `race-pace-<race>-<driverA>-<driverB>-laps-<from>-<to>.png`.
- An ASP.NET Core API and a React dashboard. The saved example appears only on the first API wake. After live data has loaded, a return to Italy holds the last live view.

## Run locally

From the repository root with Docker and Node.js 24:

```sh
docker build -f src/Api/Dockerfile -t race-pace-api:local .
docker run --rm -p 127.0.0.1:5050:8080 race-pace-api:local
```

Alternatively, use `dotnet run --project src/Api` with the .NET 10 SDK. A local historical file is used only when both `ASPNETCORE_ENVIRONMENT=Development` and `RACEPACE_DATA` point at it, for example `data/local/races.json`. Production ignores that variable, and `--export` refuses any file that is not entirely synthetic. In another terminal:

```sh
cd src/Web
npm ci
npm run dev
```

Open [the dashboard](http://localhost:5173), [OpenAPI](http://localhost:5050/openapi/v1.json), the [default comparison](http://localhost:5050/api/races/italy-2024/compare?driverA=16&driverB=81) or the [Italy classification](http://localhost:5050/api/races/italy-2024/classification).

## Method

Both medians use the same lap numbers within the inclusive range. A missing time excludes that lap for both drivers. Finish status does not change that sample. Clean laps also excludes lap 1, both drivers’ pit entry and following laps, and safety-car and virtual-safety-car laps. With Clean laps on, a set-aside SC or VSC lap stays on the chart as an empty marker and a labelled band. With Clean laps off, that lap stays marked and still counts in the median. Classification is unchanged and still includes those lap times. Neutralization follows the race-control lap number, not each driver’s lap start. It does not adjust for traffic or weather. Delta is median A minus median B in milliseconds, not race position or cumulative gap. The Lap times chart draws every lap that has a time and passes the current Clean laps filter. After a non-finisher's last timed lap, the other driver stays plotted, dimmed, and not counted. Laps timed for only one driver stay visible, drawn fainter, and do not count toward the median or delta. A driver marked DNF, DNS or DSQ is marked on the last lap that still has a time. The Gap chart plots the running sum of A minus B lap times from lap 1 over every timed lap, including pits and safety-car or virtual-safety-car laps. The selected lap range only limits which points are drawn. After the first missing lap time the line stops, and a non-finisher is marked on that last shared lap. Clean laps does not change the Gap chart. An empty sample has no delta. The same-pair list uses that delta for the full race and the current Clean laps setting. Lane time already includes stationary time. The classification card orders the field by laps completed, then by the sum of lap times. A missing time leaves that total unset. Drivers who completed the leader’s lap count show the gap. A shorter run shows the laps behind. A driver marked DNF, DNS or DSQ shows that status. The public demo uses illustrative finish statuses, not race results. On the public demo that order is simulated, not the official result. The default Italy 2024 Leclerc–Piastri comparison stays 46 of 53 laps and −2.5 ms. Synthetic Australia 2025 includes an illustrative VSC on laps 30–31; that is not a historical result. Stint analysis lists each driver’s full-race stints. The median and lap-time change use included laps of that stint from the full race, with the same Clean laps flag as the comparison, so those figures stay the same when the From–To range is cut. Lap-time change is the linear trend in milliseconds per lap. When the range is already the full race, those stint figures come from the comparison itself. A second full-race fetch runs only after the From–To range is trimmed. A missing extra full-race fetch leaves the rest of the comparison on the page.

## Later

Publish historical timings only after the rights are settled. Until then the public demo stays synthetic and the OpenF1 export stays on the local machine. The OpenF1 licence and Formula 1's timing guidelines leave the historical races in a professional portfolio unresolved.

Replay the race in 2D, lap by lap, with a slider or play. Highlight Driver A and Driver B, and show pits, safety-car and virtual-safety-car periods, and finish status. Place each car from cumulative lap times as the gap to the leader or a fraction of a lap, not from GPS, and label that position as estimated. Track outlines could come from the unofficial bacinger/f1-circuits GeoJSON, which is MIT-licensed and needs attribution; the author notes that the initial data came from a Google My Maps map. The public demo stays synthetic. Keep the view in 2D: lap-level data would not show more in 3D.

Dynamic UI translation (i18n).

Retirement reason (DNF cause) in the import, API and chart marker.

## Verification and deployment

Run `node --test tools/Import/import.test.mjs` and `dotnet test RacePace.slnx -c Release` from the root. Regenerate the saved example after changing demo data or calculations with `dotnet run --project src/Api -- --export src/Web/public/demo.json`.

In `src/Web`, run `npm run build`, `npx playwright install chromium` and `npm test`. The [CI workflow](.github/workflows/ci.yml) also runs the browser tests against the container with `TEST_LIVE_API=1`, the API origin in `VITE_API_BASE_URL` and `http://127.0.0.1:5188` allowed by API CORS.

For Render, build `src/Api/Dockerfile` with repository root context, set `Cors__AllowedOrigins__0` to the HTTPS dashboard origin and use `/health` for readiness. For Cloudflare Pages, use `src/Web` as root, Node.js 24, output `dist`, and build with `RACEPACE_PUBLISH=1 npm run build`. Set `VITE_API_BASE_URL` to the HTTPS API origin without a path. That publish build stops instead of falling back to localhost. CI may build against the local container without `RACEPACE_PUBLISH`.

This project is not affiliated with Formula 1, the FIA or Formula One Management.
