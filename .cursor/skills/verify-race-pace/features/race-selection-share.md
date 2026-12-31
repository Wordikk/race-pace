# Race selection and share

The user picks one of six grands prix and two different drivers, optionally swaps them, and copies a URL that restores race, drivers, lap range, and Clean laps.

## Sub-features

- `select-race` lists six races in the Race combobox.
- `select-drivers` lists that race's drivers and disables the driver already chosen on the other side.
- `select-swap` exchanges Driver A and Driver B.
- `select-share` copies a URL that restores the same view after reload.

## How to get to it (user POV)

- Use the Race, Driver A, and Driver B comboboxes at the top of the dashboard.
- Press the round `Swap drivers` button between the driver pickers.
- Press `Share view` in the header, then open the copied link.

## Driving it with control-race-pace

Preconditions:

- Default Italy comparison is live.
- Six synthetic races are in the catalog: Italy, Britain, Abu Dhabi 2024, Australia 2025, Belgium and São Paulo 2026.

- **Open race list.** Run `control-race-pace browser click --role combobox --name "Race"`. The listbox named `Race` shows six options, including `British Grand Prix 2024` and `Australian Grand Prix 2025`.
- **Change race.** Run `control-race-pace browser click --role option --name "Australian Grand Prix 2025" --exact`. Wait for `48 of 57 laps included`.
- **Change Driver A.** Run `control-race-pace browser click --role combobox --name "Driver A"` then choose an enabled option such as `NOR · Lando Norris · McLaren` when that driver is in the race.
- **Swap.** Run `control-race-pace browser click --role button --name "Swap drivers"`. Driver A and Driver B exchange.
- **Share.** Run `control-race-pace browser click --role button --name "Share view"`. The button text becomes `Copied` when the clipboard write succeeds; otherwise a `Copy view URL` field appears.
- **Restore.** Open the copied URL. The dashboard returns to Australian Grand Prix 2025 and `48 of 57 laps included`.
- **Mapped drive.** Run `control-race-pace drive race-selection-share`. It changes the race to Australian Grand Prix 2025, sets Driver A to Norris and First lap to 5, shares, asserts the exact URL values, opens the link, and screenshots the restored view on desktop and mobile.
- **Proof.** Screenshot shows the restored race name. The share URL is `race=australia-2025`, `driverA=4`, `driverB=81`, `from=5`, `to=57`, and `filtered=true`.

## Gotchas

- Combobox accessible names include the current value (`Race, Italian Grand Prix 2024`). Match with `--name "Race"`, not the full string, unless using `--exact`.
- Driver option labels are `CODE · Name · Team`. The other selected driver is disabled, not omitted.
- Clipboard permission can fail in headless Chrome; the manual `Copy view URL` field is still a valid share path.
- Changing race keeps the selected pair by driver code and keeps Clean laps and the Lap times or Gap view; the lap range resets to the full race. Numbers can change between seasons (VER 1→3, NOR 4→1). A driver missing from the new race shows a visible message; the other side keeps its slot and only the missing side falls back.

