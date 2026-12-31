# Stint analysis

Under Tyre strategy, both drivers get a stint table: compound, lap range buttons, median of included laps, and lap-time change in ms/lap when a stint has at least three included laps. Choosing a stint sets From–To and the share URL. Those figures use the full race with the same Clean laps flag, so they stay the same when the range is cut.

## Sub-features

- `stint-render` shows the `Stint analysis` region below the strategy bars on Italy 2024 LEC–PIA.
- `stint-italy-rows` lists LEC `Laps 1–24` and `Laps 25–53`, and PIA `Laps 1–16`, `Laps 17–34`, and `Laps 35–53`.
- `stint-select` sets From–To and the URL when a stint button is chosen.
- `stint-stable` keeps the full-race median and lap-time change after the range is cut.
- `stint-short` hides lap-time change when fewer than three included laps remain (dash).
- `stint-fetch-fail` keeps the comparison visible and shows `Stint stats unavailable.` when the extra full-race fetch fails.

## How to get to it (user POV)

- Open the default Italy comparison and scroll past Tyre strategy to `Stint analysis`.
- Read each driver’s stint rows. Lap ranges are buttons named like `Laps 1–24 LEC`.
- Click a stint to set First lap and Last lap. The share link follows that range.
- Edge cases for short stints and a failed full-race fetch are proven in Playwright mocks under `src/Web/tests/dashboard.spec.ts`, not on the live API.

## Driving it with control-race-pace

Preconditions:

- Local stack is healthy, or live doctor passed.
- `control-race-pace doctor --target local` reported Italy 46 / −2.5.
- The dashboard build includes Stint analysis (PR #12 or later).

Mapped drive: `control-race-pace drive stint-analysis` (optional `--live`). Desktop 1280×800 and mobile 360×800. Exact checks:

1. **API oracle.** Fetch `GET /api/races/italy-2024/compare?driverA=16&driverB=81&from=1&to=53&filtered=true`. Require `sampleSize` 46 and `deltaMs` −2.5. For each of the five stints (LEC 1–24, LEC 25–53, PIA 1–16, PIA 17–34, PIA 35–53), compute median of included laps and OLS lap-time change with the same rules as the dashboard (`—` when fewer than three included laps). Format times and `±N.N ms/lap` like the UI (Unicode minus `−`).
2. **Settle Italy.** Open `/?race=italy-2024&driverA=16&driverB=81`. Wait until `46 of 53 laps included` is present and `Saved example` / `Connecting to API…` / `API unavailable` are gone.
3. **Table present.** Within 5s locally or 8s with `--live`, body text must include `STINT ANALYSIS`. If that heading is missing, exit 1 immediately with `Stint analysis table is missing on this frontend` (do not burn the full 90s live timeout).
4. **Full-race rows.** For every expected stint, body text must contain the button label and the same line’s median and ms/lap labels from the API oracle (for example `Laps 1–24 LEC` then `1:24.4285` then `+12.5 ms/lap`). Copy must not include `degradation`. Screenshot + ARIA as `italy-full`.
5. **Select LEC 25–53.** Click button `Laps 25–53 LEC`. Wait for `26 of 29 laps included`.
6. **Range fields and URL.** URL must include `from=25` and `to=53`. Combobox accessible names must be exactly `First lap, 25` and `Last lap, 53` (not URL alone).
7. **Stable after cut.** Re-check all five stint rows against the same API oracle labels. Medians and trends must not change after the range cut. Screenshot + ARIA as `italy-selected`.
8. **Cleanup.** A failed or finished `--live` drive always stops its run-scoped live browser in `finally`, so `control-race-pace cleanup` is not left with an orphan host.

- **Short stint and failed fetch.** Not part of this drive. Cover them with Playwright: a short Unknown stint shows `—` for lap-time change, and a mocked failed full-race compare leaves Pace summary visible with `Stint stats unavailable.`

## Gotchas

- Italy 46 of 53 and −2.5 ms stay frozen. Stint selection changes the comparison sample; that must not change the default control before the click.
- On the full race the comparison itself supplies stint medians and lap-time change. A second full-race compare with the same Clean laps flag is requested only after the From–To range is trimmed. Cutting the range must not rewrite those cells. The drive proves that by comparing UI rows to the full-race API oracle both before and after the cut.
- Changing race keeps `chart=gap` with the pair and Clean laps; the lap range resets to the full race. Stint selection still sets From–To while Gap stays selected.
- Checking only the share URL is not enough: First lap / Last lap combobox labels can disagree with `from`/`to` in the query.
- Heading CSS uppercases to `STINT ANALYSIS` in body text; the region accessible name remains `Stint analysis`.
- Wording is lap-time change / ms/lap. Any “degradation” copy fails this feature.
- DNS drivers show `No stints · Did not start`. Australia VSC changes included laps inside a stint when Clean laps toggles; prove that under Australia VSC plus this table, not only on Italy.
- A failed extra fetch must not flip the whole page to `API unavailable.`
- With `--live`, an old Pages bundle without the table must fail fast; the drive still closes its live browser.
