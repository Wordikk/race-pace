# Saved example while the API wakes

Until the API answers, the dashboard paints the prepared Italy comparison from `demo.json`. If the API fails, the same example stays up with `API unavailable` and Retry. A selection change drops the example.

## Sub-features

- `preview-show` displays `Saved example` and `Connecting to API…` on first paint when the API is slow.
- `preview-offline` keeps the example and shows `API unavailable` plus `Retry` when requests fail.
- `preview-retry` reloads live data after Retry.
- `preview-drop` removes the example when the user changes race, drivers, or lap range.

## How to get to it (user POV)

- Open the dashboard while the free API is asleep. The Italy numbers appear before live data.
- If the API stays down, read `API unavailable` and choose `Retry`.
- Change Driver B or the race; the saved example should not linger over the new selection.

## Driving it with control-race-pace

Preconditions:

- Local API is up for the settled half of this journey. The preview is easiest to see on live Pages while Render wakes, or by opening the dashboard before the local API is ready.
- `demo.json` on the dashboard origin matches this checkout when verifying a release.

- **First paint.** Run `control-race-pace browser goto --url "$WEB/"` immediately after launch or against live Pages. Status text may read `Saved example` or `Connecting to API…`.
- **Settle.** Run `control-race-pace browser wait --text "46 of 53 laps included"`. After the API answers, `Saved example` and `API unavailable` are gone.
- **Unknown race is not an outage.** Run `control-race-pace browser goto --url "$WEB/?race=not-a-race"`. The page says `This race is not in the demo.` and does not say `API unavailable`.
- **Return.** Run `control-race-pace browser click --role button --name "Open default comparison"`. Italy 46 of 53 returns.
- **Mapped drive.** Run `control-race-pace drive saved-example`. It records first-paint text, waits for the settled Italy control, and screenshots desktop **and** mobile.
- **Proof.** Desktop and mobile screenshots of the settled Italy view without the preview banner. If Retry was used, the ARIA snapshot includes the status text before and after.

## Gotchas

- Preview numbers can match the live Italy control. Absence of `Saved example` is required for live proof.
- Blocking the API on a new frontend still shows the saved Italy example; that does not prove the live API schema.
- Fetch timeout in the dashboard is 90 seconds. Wait for that budget before calling the API dead.
- `npm test` dashboard specs mock `demo.json` and `/api/races`. Those mocks are not a substitute for this journey against the real local API.
