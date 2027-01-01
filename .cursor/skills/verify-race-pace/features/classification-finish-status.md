# Classification finish status

The classification card orders the synthetic field and labels DNF, DNS, and DSQ. On Italy 2024, Magnussen is DSQ and Tsunoda is DNF. Clicking a driver sets Driver A or Driver B.

## Sub-features

- `class-open` shows the `Race classification` region under the pace summary.
- `class-dsq` labels Kevin Magnussen `DSQ`.
- `class-dnf` labels Yuki Tsunoda `DNF`.
- `class-pick` sets a driver from the table without jumping the card.

## How to get to it (user POV)

- Open the default Italy comparison and scroll to `Classification`.
- Read the Gap column: finishers show time or gap; DNF/DNS/DSQ show that status instead.
- Click a driver row to assign Driver A or Driver B.

## Driving it with control-race-pace

Preconditions:

- Italy default comparison is live (`46 of 53 laps included`, no `Saved example`).
- Doctor confirmed MAG `finishStatus` `dsq` on the API.

- **Open Italy.** Run `control-race-pace browser goto --url "$WEB/?race=italy-2024&driverA=16&driverB=81"` and `control-race-pace browser wait --text "46 of 53 laps included"`.
- **Find MAG.** Run `control-race-pace browser scroll --role row --name "Magnussen"`. The row contains `MAG` and `DSQ`.
- **Find TSU.** Run `control-race-pace browser scroll --role row --name "Tsunoda"`. The row contains `TSU` and `DNF`.
- **Pick a driver.** Run `control-race-pace browser click --role button --name "Set as Driver B: Kevin Magnussen"`. Driver B becomes Magnussen. If the button reads `Set as Driver A`, the card's next side is A.
- **Mapped drive.** Run `control-race-pace drive classification-finish-status`. Desktop and mobile evidence show DSQ on Italy.
- **Proof.** Screenshots include the classification card with MAG `DSQ`. ARIA snapshot includes the `Race classification` region.

## Gotchas

- Finish labels call `toUpperCase` on `finishStatus`. An API without that field crashes the page; doctor must catch the mismatch first.
- On a 360 px viewport the driver name is visually hidden; assert the code `MAG` and the `DSQ` badge, and use the accessible button name for the full name.
- MAG sits mid-table. Scroll the classification region; a top-of-page screenshot is not DSQ proof.
- Synthetic order is not the official race result. That note sits behind the `About classification` button. Open the tooltip to read `Simulated order, not the race result.`
