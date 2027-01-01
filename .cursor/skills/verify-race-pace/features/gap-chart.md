# Gap chart

The Analysis view can switch from lap times to the cumulative time gap between Driver A and Driver B. The gap is the running sum of A minus B from lap 1, including pits and SC/VSC. The selected lap range only limits which laps are drawn.

## Sub-features

- `gap-toggle` switches the Analysis chart between Lap times and Gap.
- `gap-from-start` plots the cumulative gap counted from lap 1 even when the range starts later.
- `gap-swap` flips the sign when Driver A and Driver B swap.
- `gap-break` stops the line after the first missing lap time and explains why.
- `gap-dns` shows an empty state when a driver did not start.
- `gap-share` keeps `chart=gap` on the page URL and restores that view.

## How to get to it (user POV)

- Open the default Italy comparison and press **Gap** in the Analysis chart toggle.
- Open `/?race=italy-2024&driverA=16&driverB=81&chart=gap`.
- Press **Share view** and open the copied link.

## Driving it with control-race-pace

Preconditions:

- Doctor reported Italy 46 of 53 and −2.5 ms.
- Italy default already settled, or open the gap URL directly.

- **Open Gap.** Run `control-race-pace browser goto --url "$WEB/?race=italy-2024&driverA=16&driverB=81&chart=gap"`. Wait until `46 of 53 laps included` is visible and `Saved example` / `Connecting to API…` / `API unavailable` are gone. The heading is `Gap`. The method note sits behind the `About the gap chart` button and stays hidden until that button is hovered, focused, or tapped. Open the note to read text that starts with `Gap is the running sum`.
- **Swap.** Run `control-race-pace browser click --role button --name "Swap drivers"`. The signed gap at the cursor changes sign.
- **Share.** Run `control-race-pace browser click --role button --name "Share view"`. The copied URL contains `chart=gap`. Opening that URL restores the Gap heading.
- **Mapped drive.** Run `control-race-pace drive gap-chart`. Desktop and mobile screenshots wait for API data and show the Gap chart for Italy LEC–PIA. If `Connecting to API…` never clears, the drive fails and does not screenshot.
- **Proof.** Screenshots show `RACEPACE`, the Gap heading, and the cumulative gap line. Australia VSC bands remain visible on the Gap chart for laps 30–31.

## Gotchas

- `chart=gap` belongs on the page URL only. Compare requests must not include `chart`.
- A lap range that starts after lap 1 still needs times from lap 1. The Gap value at the first shown lap already includes earlier laps.
- Zhou Guanyu on Italy 2024 has no lap 7 time. The line stops after lap 6.
- Pierre Gasly on Britain 2024 is DNS. The Gap chart shows that he did not start.
- Clean laps still changes the median sample. It does not drop pit or VSC laps from the Gap chart.
- Changing race keeps Gap selected (`chart=gap` stays on the URL) together with the pair and Clean laps. The lap range resets to the full race; a stint-selected range does not survive the race change.
