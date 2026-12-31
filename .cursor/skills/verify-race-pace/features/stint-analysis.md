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

- **Open Italy.** Run `control-race-pace browser viewport --width 1280 --height 800` and `control-race-pace browser goto --url "$WEB/?race=italy-2024&driverA=16&driverB=81"`. Wait until `46 of 53 laps included` is present and `Saved example` / `Connecting to API…` are gone. The saved example also shows 46 of 53, so that banner must clear before scoring the table.
- **Find the table.** Wait for body text `STINT ANALYSIS` (CSS uppercases the heading) and `Laps 1–24 LEC`. Body text also includes `Laps 25–53 LEC`, `Laps 1–16 PIA`, `Laps 17–34 PIA`, `Laps 35–53 PIA`, LEC first-stint median `1:24.4285`, and `+12.5 ms/lap`. The region accessible name remains `Stint analysis`. It must not include `degradation`.
- **Select a stint.** Run `control-race-pace browser click --role button --name "Laps 25–53 LEC" --exact`. Wait for `26 of 29 laps included`. The URL contains `from=25` and `to=53`. First lap shows 25 and Last lap shows 53. The LEC first-stint median `1:24.4285` and `+12.5 ms/lap` remain.
- **Mapped drive.** Run `control-race-pace drive stint-analysis`. Desktop and mobile each capture the full-race table, then the selected LEC 25–53 state.
- **Proof.** Screenshots and ARIA show `Stint analysis`, the five Italy stint buttons, and after the click a From–To of 25–53 with unchanged full-race stint figures.
- **Short stint and failed fetch.** Do not treat the live drive as proof of those paths. Cover them with Playwright: a short Unknown stint shows `—` for lap-time change, and a mocked failed full-race compare leaves Pace summary visible with `Stint stats unavailable.`

## Gotchas

- Italy 46 of 53 and −2.5 ms stay frozen. Stint selection changes the comparison sample; that must not change the default control before the click.
- Stint medians and lap-time change come from a second full-race compare with the same Clean laps flag. Cutting From–To must not rewrite those cells.
- Wording is lap-time change / ms/lap. Any “degradation” copy fails this feature.
- DNS drivers show `No stints · Did not start`. Australia VSC changes included laps inside a stint when Clean laps toggles; prove that under Australia VSC plus this table, not only on Italy.
- A failed extra fetch must not flip the whole page to `API unavailable.`
