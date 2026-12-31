# Italy default comparison

The default dashboard compares Charles Leclerc and Oscar Piastri in the synthetic Italy 2024 race and shows Clean-lap median pace for the full race.

## Sub-features

- `italy-land` opens the default comparison from `/` and from the share query.
- `italy-sample` shows **46 of 53 laps included**.
- `italy-delta` shows Leclerc **0.0025s faster** (API `deltaMs` −2.5).
- `italy-live` drops the saved-example banner once the API answers.

## How to get to it (user POV)

- Open the dashboard root. The race is Italian Grand Prix 2024, Driver A Leclerc, Driver B Piastri.
- Open `/?race=italy-2024&driverA=16&driverB=81`.
- Choose `Open default comparison` after an unknown-race empty state.

## Driving it with control-race-pace

Preconditions:

- Local stack is healthy, or live doctor passed.
- `control-race-pace doctor --target local` (or `--target live`) reported Italy 46 / −2.5.

- **Open default.** Load the Italy URL. Run `control-race-pace browser viewport --width 1280 --height 800` and `control-race-pace browser goto --url "$WEB/?race=italy-2024&driverA=16&driverB=81"`. The heading `Driver comparison` appears.
- **Wait for live data.** Run `control-race-pace browser wait --text "46 of 53 laps included"`. The Pace summary region contains `46 of 53 laps included`.
- **Read the delta.** Confirm body text from `control-race-pace browser text` includes `LEC` and `0.0025s`. Do not accept a different sample or delta.
- **Confirm live, not preview.** `Saved example` and `API unavailable` are absent after the wait.
- **Mapped drive.** Run `control-race-pace drive italy-default`. Desktop and mobile screenshots land in the evidence directory.
- **Proof.** Screenshots and ARIA snapshots show Race Pace, Italian Grand Prix 2024, LEC, PIA, `46 of 53 laps included`, and `0.0025s`.

## Gotchas

- The Italy control is frozen at 46 of 53 and −2.5 ms. Never edit catalog data or assertions to make this pass.
- While Render is waking, the page can show `Saved example` with the same 46 / −2.5 numbers. That is not live API proof.
- A new frontend against an old API dies with `toUpperCase` and an empty `#root`. Doctor must FAIL that mismatch before this journey is scored.
- `46 of 53` is Clean laps on. Turning Clean laps off changes the sample; this feature asserts the default filtered view.
