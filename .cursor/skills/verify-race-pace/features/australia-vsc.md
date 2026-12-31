# Australia VSC and Clean laps

Australia 2025 includes an illustrative virtual safety car on laps 30–31. With Clean laps on, those laps stay marked and drop out of the median. The control sample is 48 of 57.

## Sub-features

- `aus-open` opens Australian Grand Prix 2025 for Leclerc and Piastri.
- `aus-sample` shows **48 of 57 laps included** and **2 SC/VSC laps**.
- `aus-band` draws a VSC band and hollow markers on laps 30–31.
- `aus-table` lists Lap 30 and Lap 31 as `Excluded · VSC`.
- `aus-clean-off` keeps the VSC mark but counts those laps when Clean laps is off.

## How to get to it (user POV)

- Choose `Australian Grand Prix 2025` in the Race combobox.
- Open `/?race=australia-2025&driverA=16&driverB=81`.
- Expand `Lap data` to read per-lap sample text.
- Toggle `Clean laps` to include or set aside SC/VSC laps.

## Driving it with control-race-pace

Preconditions:

- Doctor reported Australia sample 48 and laps 30–31 `neutralized: vsc`.
- Italy default already settled, or open the Australia URL directly.

- **Open Australia.** Run `control-race-pace browser goto --url "$WEB/?race=australia-2025&driverA=16&driverB=81"` or choose the race: `control-race-pace browser click --role combobox --name "Race"` then `control-race-pace browser click --role option --name "Australian Grand Prix 2025" --exact`.
- **Read the sample.** Run `control-race-pace browser wait --text "48 of 57 laps included"`. Body text also contains `2 SC/VSC laps`.
- **Open lap data.** Run `control-race-pace browser click --text "Lap data" --exact`. Rows for Lap 30 and Lap 31 contain `Excluded · VSC`.
- **Mapped drive.** Run `control-race-pace drive australia-vsc`. For desktop and again for mobile, the drive opens Lap data, expands the lap table so laps 30–31 are on screen, and only then screenshots. Both images must show `Excluded · VSC` on laps 30–31 plus `48 of 57 laps included`.
- **Proof.** Screenshots show the VSC label, `48 of 57 laps included`, and the Lap data rows `Excluded · VSC`. Do not accept 50 of 57; that is the old API sample.
- **Fail fast.** If `48 of 57 laps included` does not appear within 20s locally, the drive exits with that timeout, any pageerrors, and a snippet of visible text.

## Gotchas

- An old API without catalog v2 still serves Australia, but Clean laps stay 50 of 57 and laps 30–31 have no `neutralized`. Live doctor must FAIL that, even if Italy 46 / −2.5 still matches.
- VSC is illustrative synthetic data, not a historical result.
- Hollow markers use `data-marker="hollow"`; the user-visible proof is the `VSC` band label plus table text.
- Restricting the lap range to 30–31 with Clean laps on yields `No common laps`. That empty state is correct, not an API failure.
