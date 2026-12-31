# RacePace data

Use Node.js 22+ from the repository root. No packages, API key or database required.

```sh
node tools/Import/index.mjs synthetic
node --test tools/Import/import.test.mjs
node tools/Import/index.mjs openf1
```

- `synthetic` rebuilds `data/races.json` offline. Only this file is intended for the demo. It contains the three 2024 races plus Australia 2025, Belgium 2026 and São Paulo 2026. The event names, lengths and participant identities are factual. Australia 2025 is 57 laps, Spa is 44 and Interlagos is 71. The 2026 races use that season's 22-car field. São Paulo has Rafael Câmara at Haas. Times, strategies, race distances per driver, missing measurements and finish statuses are illustrative. Italy opens with Leclerc (one stop) and Piastri (two). Britain includes a no-start example with empty arrays. Short synthetic runs are marked DNF, a zero-lap run is DNS, and Italy includes one illustrative DSQ. Dataset version 2 records `neutralizations` on every race. Synthetic Italy stays empty. Australia 2025 has an illustrative VSC on laps 30–31 with slower times; that period is invented and is not an OpenF1 record.
- The offline tests compare the generated document to the demo file and exercise normalization, validation and throttling.
- `openf1` writes only `data/local/races.json` (ignored by Git). Never publish the local directory or glob the entire data tree into a deployment. Raw responses stay in memory. The CLI reports missing measurements and shorter runs before writing. It does not fall back to invented observations. The API reads that file only in Development when `RACEPACE_DATA` is set to its path. `--export` and a Production host reject it.

## Public use

Use a visible label such as **Synthetic demo — simulated timing and tyre strategies, not race results. Unofficial project, not affiliated with Formula 1.** Do not use official logos.

Checked 2026-12-15: [OpenF1](https://openf1.org/) lists [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) and describes educational, personal, research and non-commercial fan use. [Formula 1's guidelines, Timing Data](https://www.formula1.com/en/toolbar/guidelines.html) distinguish incidental editorial use from reproduction of substantial timing data. Neither clearly authorizes sharing three full races in a professional portfolio. Normalization alone does not resolve that issue. Obtain appropriate permission before public use of historical data, including through an API. Credit OpenF1, link the licence, identify modifications and observe applicable non-commercial and share-alike requirements.

## Historical import

The importer selects the 2024 Race sessions by key (Monza 9590, Silverstone 9558, Yas Marina 9662), avoiding confusion with Imola. It makes 19 sequential requests per successful run: sessions, then `drivers`, `laps`, `stints`, `pit`, `session_result` and `race_control` for each race. It waits 2.1 seconds between requests to stay below the free 3/s and 30/min limits. Run one instance at a time. HTTP 429 and 5xx responses get up to three retries with backoff and Retry-After handling. Do not filter `race_control` with `category=SafetyCar`: an empty SafetyCar response is HTTP 404. An empty full `race_control` table is accepted.

[OpenF1 field definitions](https://openf1.org/docs/): `lap_duration`, `lane_duration` (formerly `pit_duration`) and `stop_duration` are seconds, rounded here to integer milliseconds. Lane time includes the stationary stop; never substitute one for the other. Stationary timing starts at the 2024 US GP, so expect nulls at Monza and Silverstone. Stint bounds are inclusive. Pit `lap_number` is the entry lap: e.g. [Piastri at Monza](https://api.openf1.org/v1/pit?session_key=9590&driver_number=81) entered on 16 and 38; [out-laps](https://api.openf1.org/v1/laps?session_key=9590&driver_number=81&is_pit_out_lap=true) were 17 and 39.

Validation is specific to these races: all 20 entries must match the roster, lap numbers must be contiguous and pit entries must agree with out-laps and stint changes. Duplicate keys, absent rows or inconsistent ranges fail the import before writing. Missing measurements remain null. A shorter run can indicate retirement or being lapped; it does not establish classification. A final untimed lap can extend beyond the last stint. Finish status comes from `session_result` flags `dnf`, `dns` and `dsq` and is not inferred from lap count. A DNS entry may have empty laps, stints and pits. Review the printed counts for unexpected truncation; the endpoints alone cannot detect every missing trailing record.

Neutralization periods are built from the full 2024 SafetyCar dictionary, even though this importer currently loads only three races: `SAFETY CAR DEPLOYED`, `SAFETY CAR IN THIS LAP`, `SAFETY CAR THROUGH THE PIT LANE`, `VIRTUAL SAFETY CAR DEPLOYED` and `VIRTUAL SAFETY CAR ENDING`. `TRACK CLEAR` does not close a period by itself. A red flag with track scope, or `SESSION ABORTED`, only closes an open SC or VSC period and does not create its own mark. `CHEQUERED FLAG` or `SESSION FINISHED` closes an open period on that lap or on `totalLaps`. A SafetyCar message without `lap_number`, or an unknown SafetyCar message, fails the import. Adjacent periods of the same kind are merged. Periods use the message lap number, not each car’s lap start. The CLI prints the periods for each race. For the current three sessions the expected local result is Italy and Britain empty, and Abu Dhabi `vsc` on laps 2–3. That historical VSC is not copied into the public synthetic catalog.
