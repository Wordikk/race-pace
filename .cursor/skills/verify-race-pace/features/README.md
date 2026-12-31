# Race Pace verification map

This directory is the maintained source for verifying the user-facing behavior of Race Pace. Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch the isolated local stack with `control-race-pace launch` and export the printed `RACEPACE_RUN_ID`.
- Dashboard URL is the launched `http://127.0.0.1:<webPort>`, not a shared `localhost:5173`.
- API URL is the launched `http://127.0.0.1:<apiPort>`, Production catalog, synthetic races only.
- Run `control-race-pace doctor --target local` and require Italy 46 of 53, −2.5 ms, MAG DSQ, Australia VSC 30–31, Clean 48 of 57.
- For live proof, run `control-race-pace doctor --target live` first. If it reports frontend new + API old, stop. Render does not auto-deploy on push to `main`.
- Never drive an instance that was not started by this verification run, except read-only live Pages/API checks.
- Never change the Italy 46 / −2.5 control to make a test pass.

## Driving conventions

- Start every recipe from the default Italy 2024 Leclerc–Piastri URL unless its preconditions say otherwise.
- Prefer ARIA roles and accessible names over CSS selectors or DOM position.
- Treat every command as literal. Keep quoted names and flags unchanged.
- Run browser actions through `control-race-pace browser`.
- Run a whole mapped journey through `control-race-pace drive <feature-id>`.
- Wait for settled comparison text. Do not treat the saved `demo.json` example as live API proof.
- Each `drive` starts with a clean browser error log. Doctor fails on any `pageerror` or console error after the API-backed Italy view has settled.
- Capture desktop 1280×800 and mobile 360×800. Do not remove proof artifacts during cleanup.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof includes an ARIA snapshot and a screenshot with the Race Pace identity visible.
- HTTP proof includes the URL, status, and the asserted JSON fields.
- Record the feature ID and entry point used with every artifact.
- Report an unreachable path with the attempted command and the unmet precondition.
- Do not report a skipped entry point as verified through a different path.
- A live UI crash `toUpperCase` is a frontend/API mismatch, not a flaky screenshot.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with control-race-pace` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Italy default comparison](./italy-default.md) covers the landing LEC–PIA view, 46 of 53 Clean laps, and −2.5 ms.
- [Classification finish status](./classification-finish-status.md) covers DNF/DSQ labels, MAG DSQ, and picking a driver from the table.
- [Australia VSC and Clean laps](./australia-vsc.md) covers illustrative VSC on laps 30–31 and Clean 48 of 57.
- [Stint analysis](./stint-analysis.md) covers the per-stint table under Tyre strategy, Italy LEC/PIA stint ranges, range selection, and stable full-race stint stats.
- [Race selection and share](./race-selection-share.md) covers the race list, driver pickers, and restoring a shared URL.
- [Saved example while the API wakes](./saved-example.md) covers the demo preview, API failure, and Retry.
- [Gap chart](./gap-chart.md) covers the Lap times / Gap toggle, cumulative gap from lap 1, and `chart=gap` in the share URL.
