---
name: verify-race-pace
description: Drive the Race Pace dashboard and API the way a user does, compare Cloudflare Pages against the Render API, and capture desktop and mobile proof. Use when verifying Race Pace locally or live, after a Pages deploy, or when the UI crashes with toUpperCase because the API is stale.
---

# Verify Race Pace

Race Pace is a React dashboard plus an ASP.NET Core API. Users open the dashboard, pick a race and two drivers, read median pace, classification, and lap charts, and share the URL. The public demo is synthetic. This skill launches an isolated local stack, doctors local or live instances, drives mapped features, stores evidence that survives cleanup, and fails closed on a frontend/API mismatch.

**Render does not auto-deploy on push to `main`.** Cloudflare Pages publishes the dashboard from `main`. The API at `https://race-pace-x8ms.onrender.com/` stays on the last **manual** Render deploy. After a merge that changes the API contract (`finishStatus`, `neutralized`, catalog v2), a new Pages bundle plus an old API crashes with `TypeError: Cannot read properties of undefined (reading 'toUpperCase')`. Do not treat a green Pages deploy as a finished release. Do not deploy Render from this skill.

**Local tests must pass before push.** From the repository root:

```sh
.cursor/skills/verify-race-pace/bin/control-race-pace tests
```

That runs `node --test tools/Import/import.test.mjs src/Web/api-origin.test.mjs`, `dotnet test RacePace.slnx -c Release`, `npm run build` and `npm test` in `src/Web`. If any of those fail, stop. Do not push.

Never change the Italy 2024 Leclerc–Piastri control to make a check pass: Clean laps **46 of 53** and delta **−2.5 ms**. Australia 2025 Clean laps stay **48 of 57**, with illustrative VSC on laps **30–31**. MAG on Italy is **DSQ**.

Read [features/README.md](features/README.md) before driving. Drive the mapped feature that matches the change.

Put the helper on `PATH` from the repository root:

```sh
export PATH="$PWD/.cursor/skills/verify-race-pace/bin:$HOME/.dotnet:$PATH"
```

## Launch

Local verification owns its processes. One checkout holds one Launch. A second Launch in the same directory fails immediately and names the run that holds it. Parallel stacks need a separate git worktree, each with its own `RACEPACE_RUN_ID` and free ports. Do not drive `localhost:5173` or `:5050` unless this run started them. Do not attach to a teammate's `npm run dev`.

```sh
export RACEPACE_RUN_ID="verify-$(date +%s)"
export RACEPACE_EVIDENCE="/tmp/race-pace-verify/$RACEPACE_RUN_ID/evidence"
control-race-pace launch
```

Launch:

1. Claims this checkout with an exclusive lock (and refuses when another run still holds it) **before** npm install or port selection, so two simultaneous Launches cannot both proceed.
2. Writes run state with `launchPid`, then records each later PID as soon as that process starts (including a tracked `depsPid` while npm runs).
3. Installs `src/Web` npm deps if `playwright` is missing. npm runs in its own process group so Cleanup can kill the whole tree if Launch is interrupted.
4. Picks free ports (defaults near `16050` and `16173`) and refuses a taken port. Avoids `15050`, which CI's container API uses.
5. Starts `dotnet run --project src/Api -c Release` with `ASPNETCORE_ENVIRONMENT=Production`, `ASPNETCORE_URLS=http://127.0.0.1:<apiPort>`, and CORS for the verification dashboard origin.
6. Waits until `GET /health` is `Healthy` **and** Italy compare returns `sampleSize` 46, `deltaMs` −2.5, and `finishStatus`. Health alone is not ready.
7. Starts Vite on `127.0.0.1:<webPort>` with `VITE_API_BASE_URL` pointing at that API.
8. Starts the Playwright browser host used by `control-race-pace browser` and `drive`.

Ready means the printed `READY` line, API URL, dashboard URL, and evidence directory. First `dotnet run` compiles; allow up to three minutes.

Live checks do not launch production. They only read `https://race.mateuszkropidlowski.dev/` and `https://race-pace-x8ms.onrender.com/`.

Teardown is **Cleanup**. After a failed launch, run cleanup before retrying. Cleanup can stop a partial launch because the PIDs are already in run state.

## Doctor

Doctor is read-only. Run it before the first drive, after anything surprising, and whenever Pages or Render may have moved.

Local instance started by this run:

```sh
control-race-pace doctor --target local
```

Requires: API, Vite, and browser host PIDs alive; `/health` Healthy; Italy `46` / `−2.5`; MAG `dsq`; Australia sample `48` with laps 30–31 `neutralized: vsc`; dashboard HTTP 200. Doctor then opens the Italy URL and waits until the API-backed Italy view is settled: `46 of 53 laps included` is visible and `Saved example`, `Connecting to API`, and `API unavailable` are gone. After settle it keeps watching for late `pageerror` / console errors (default **5s**, override with `--ui-watch-ms` or `RACEPACE_UI_WATCH_MS`). Saved-example numbers are not live proof. Any `pageerror` or console error fails Doctor. Report `toUpperCase` only when a `pageerror` or console error actually contains that string. Each intermediate result is a `CHECK PASS` / `CHECK FAIL` line; the process ends with one `PASS doctor …` or `FAIL doctor …` line that matches the exit code.

Live Pages versus Render (also the mismatch check):

```sh
control-race-pace doctor --target live
control-race-pace mismatch
```

Doctor/mismatch compares:

- **Pages:** `https://race.mateuszkropidlowski.dev/demo.json` SHA-256 versus this checkout's `src/Web/public/demo.json`; HTML `/assets/index-*.js` and `.css`; whether `demo.json` and the bundle contain `finishStatus` and `neutralized`.
- **API:** `GET /health`, `GET /openapi/v1.json` (`ComparedLap.neutralized`, `Driver.finishStatus`, `ClassifiedDriver.finishStatus`, compare text mentions safety-car / virtual-safety-car), Italy compare/classification, Australia compare. Catalog v2 is not a field on `GET /api/races`; it is proven by `neutralized`, VSC 30–31, and Clean 48 of 57.
- **Controls:** Italy 46 of 53 and −2.5 ms; MAG DSQ; Australia 48 of 57. These numbers are frozen.

**Explicit FAIL** when the frontend is new and the API is old (Pages bundle/demo have `finishStatus` / `neutralized`, API OpenAPI or responses do not). That schema mismatch is detected from HTTP. Claim a `toUpperCase` crash only when (a) a live `pageerror`/console error contains `toUpperCase`, or (b) the mismatch path implies it: the new bundle contains `toUpperCase` and the API omitted `finishStatus`. Also FAIL the reverse mismatch, a demo hash drift against this checkout, missing schema fields, or a changed control value. After a live HTTP pass, doctor opens the dashboard and watches for a real UI crash.

Prove mismatch detection without touching production by pointing the API side at the old-schema fixture (OpenAPI without `finishStatus` / `neutralized`, Australia sample 50):

```sh
control-race-pace mismatch \
  --front-url https://race.mateuszkropidlowski.dev \
  --api-fixture .cursor/skills/verify-race-pace/fixtures/old-api \
  --evidence /tmp/race-pace-verify/mismatch-old-api
```

Expect a non-zero exit and `FAIL frontend new + API old`. Do not "fix" production from this skill. If live doctor fails because Render is stale, stop and report that a **manual Render deploy** is required.

The API process does not expose a git SHA. Schema and control values are the identity check.

## Drive

Drive the real UI. Prefer combobox / option / button names from the app, not coordinates.

Local drive uses the instance from Launch. Pass `--live` only for read-only production proof.

```sh
control-race-pace drive italy-default
control-race-pace drive classification-finish-status
control-race-pace drive australia-vsc
control-race-pace drive stint-analysis
control-race-pace drive gap-chart
control-race-pace drive italy-default --live
```

Stepwise browser actions against the launched dashboard:

```sh
control-race-pace browser viewport --width 1280 --height 800
control-race-pace browser goto --url "$WEB/?race=italy-2024&driverA=16&driverB=81"
control-race-pace browser wait --text "46 of 53 laps included"
control-race-pace browser click --role combobox --name "Race"
control-race-pace browser click --role option --name "Australian Grand Prix 2025" --exact
control-race-pace browser screenshot --path "$RACEPACE_EVIDENCE/australia-desktop.png"
control-race-pace browser snapshot --path "$RACEPACE_EVIDENCE/australia-desktop.aria.txt"
```

Race combobox accessible name is `Race, Italian Grand Prix 2024` (label plus current value). `--name "Race"` matches the prefix. Driver options look like `LEC · Charles Leclerc · Ferrari`. Classification rows are buttons named `Set as Driver B: Kevin Magnussen` (the side letter changes). Clean laps is a visible label `Clean laps` over a visually hidden checkbox. Lap table is opened with the `Lap data` summary.

Wait for result text (`46 of 53 laps included`, `48 of 57 laps included`) and for `Saved example` / `Connecting to API…` / `API unavailable` to disappear before asserting live numbers or taking a screenshot. Demo first paint can already show those lap counts while the API is still connecting, so the lap-count wait alone is not live proof. Local drives fail within 20s if the API view never settles, with the missing text, pageerrors, and visible body snippet. `--live` allows up to 90s for a waking Render API, but still fails immediately on an observed `toUpperCase` pageerror or an empty `#root`, and still fails if the connecting banner never clears.

Each drive starts with a clean browser error log, so an error from an earlier drive cannot fail the next one. `drive australia-vsc` opens Lap data on **each** viewport before the screenshot, so desktop and mobile evidence both show `Excluded · VSC` for laps 30–31. `drive stint-analysis` fetches the Italy full-race compare as an oracle, asserts all five LEC/PIA stint medians and ms/lap trends in the UI, clicks `Laps 25–53 LEC`, checks URL plus First/Last lap comboboxes, and re-asserts the same five rows after the cut. With `--live`, a missing stint table fails within seconds and the live browser still closes. Short-stint and failed-fetch paths stay in Playwright mocks. `drive gap-chart` opens Italy with `chart=gap` and captures the Gap view on desktop and mobile. `drive race-selection-share` selects Australian Grand Prix 2025, Driver A Norris, and first lap 5, then asserts the share URL is exactly `race=australia-2025`, `driverA=4`, `driverB=81`, `from=5`, `to=57`, and `filtered=true` before opening that URL and confirming the same view returns. `drive saved-example` captures settled desktop and mobile views.

Existing Playwright coverage lives in `src/Web/tests/`. Use it as a regression net, not as a substitute for this skill's launch/doctor/evidence loop.

## Evidence

Proof standard: open the user URL, wait for the settled comparison, capture the action and the resulting state. Do not assert against mocked dashboard routes. Do not use `--export` or internal setters as UI proof.

Every proof includes:

- Desktop **1280×800** and mobile **360×800** full-page screenshots with `RACEPACE` visible.
- An ARIA snapshot of the same view.
- The doctor/mismatch transcript (`mismatch.txt` / `doctor-local.json`).
- No `pageerror` containing `toUpperCase`.

Default evidence directory: `/tmp/race-pace-verify/$RACEPACE_RUN_ID/evidence`. Override with `RACEPACE_EVIDENCE`. Record the feature id and whether the target was local or live.

Required control screenshots for a full pass:

- Italy default LEC–PIA, desktop and mobile: `46 of 53 laps included` and `LEC 0.0025s faster`.
- Italy classification: MAG `DSQ` (scroll the classification region; TSU `DNF` is further down).
- Australia 2025: `48 of 57 laps included`, `2 SC/VSC laps`, Lap data rows `Excluded · VSC` for laps 30 and 31.

## Cleanup

```sh
control-race-pace cleanup
control-race-pace cleanup --all-runs
```

Cleanup kills only the PIDs recorded for **this** run: Launch API, Vite, and browser host, plus any Chromium/browser host started by Doctor or `--live` drives for that same run. It does not stop another parallel run's browsers. Pass `--all-runs` only when you intentionally want every remembered live browser removed (orphans from crashed Doctor/drive processes across runs). A failing Doctor or drive still stops the browser it started. Cleanup never kills by process name (`dotnet`, `node`, `chrome`). It deletes `/tmp/race-pace-verify/$RACEPACE_RUN_ID/scratch` and leaves `$RACEPACE_EVIDENCE` in place. After cleanup, confirm the screenshots and mismatch transcripts still exist.

Set `RACEPACE_RUN_ID` before Cleanup. If it is unset, Cleanup uses the single active run. If two or more runs are active, Cleanup exits non-zero and lists those run ids. It does not fall back to `/tmp/race-pace-verify/current`.

If launch failed halfway, still run cleanup so ports are not stranded.

## Helpers

All helpers live under `.cursor/skills/verify-race-pace/` and are invoked through `bin/control-race-pace`.

| Command | Purpose |
| --- | --- |
| `control-race-pace launch` | Isolated API + Vite + browser host |
| `control-race-pace doctor --target local` | Local instance identity and controls |
| `control-race-pace doctor --target live` | Pages vs Render mismatch and live controls |
| `control-race-pace mismatch` | Same live comparison; `--api-fixture` for old API |
| `control-race-pace drive <feature-id>` | Mapped feature, desktop and mobile shots |
| `control-race-pace browser …` | Stepwise Playwright actions |
| `control-race-pace cleanup` | Stop this run; keep evidence. Without `RACEPACE_RUN_ID`, refuses unless exactly one run is active |
| `control-race-pace cleanup --all-runs` | Stop every remembered live browser across runs |
| `control-race-pace tests` | Local tests that must pass before push |
| `node .cursor/skills/verify-race-pace/scripts/prove-cleanup-locks.mjs` | Script proof for checkout occupancy (including simultaneous Launches), cleanup run selection, locked registry writes, SIGKILL-during-deps process-tree cleanup, and refusal to delete a foreign `RACEPACE_VERIFY_ROOT`. Resolves the root with `path.resolve`, realpaths the nearest existing ancestor, and refuses symlinks or any path whose canonical form differs from the resolved path (exit 1). Creates a root only when that canonical path does not exist, and writes `.racepace-prove-owned` only into a directory it just created—never into a pre-existing unmarked directory (including `nonexistent/../foreign` tricks). Never binds port `15050`. |

Fixture of the pre-`finishStatus` API: `fixtures/old-api/` (`openapi.json`, Italy compare/classification, Australia compare with sample 50). Use it only as a mismatch oracle.

After the app changes, keep this map honest with `/maintain-verification-skill`. Do not run that loop unless the map or helpers drifted.
