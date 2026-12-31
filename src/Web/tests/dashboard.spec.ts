import { expect, test, type Page } from '@playwright/test'
import type { Classification, Comparison, Race, Series } from '../src/data'
import { choose, picker } from './picker'

const races: Race[] = [
  { id: 'italy-2024', name: 'Italian Grand Prix', year: 2024, totalLaps: 53, source: 'synthetic' },
  { id: 'britain-2024', name: 'British Grand Prix', year: 2024, totalLaps: 52, source: 'openf1' }
]
const drivers = [
  { number: 16, code: 'LEC', name: 'Charles Leclerc', color: '#f44354', team: 'Ferrari', finishStatus: 'finished' as const },
  { number: 81, code: 'PIA', name: 'Oscar Piastri', color: '#ff8700', team: 'McLaren', finishStatus: 'finished' as const },
  { number: 4, code: 'NOR', name: 'Lando Norris', color: '#ff8700', team: 'McLaren', finishStatus: 'dnf' as const }
]
const comparison = (race: Race, params: URLSearchParams): Comparison => {
  const from = Number(params.get('from') || 1)
  const to = Number(params.get('to') || race.totalLaps)
  const filtered = params.get('filtered') !== 'false'
  const series = (number: number): Series => {
    const laps = Array.from({ length: to - from + 1 }, (_, i) => {
      const lap = from + i
      const neutralized = race.id === 'britain-2024' && (lap === 30 || lap === 31) ? ('vsc' as const) : null
      const included = lap !== 12 && (!filtered || (![1, 20, 21].includes(lap) && !neutralized))
      const timeMs =
        lap === 12 && number === 16 ? null : 84000 + number * 4 + Math.round(300 * Math.sin(lap + number))
      return { lap, included, timeMs, neutralized }
    })
    const times = laps
      .flatMap((item) => (item.included && item.timeMs !== null ? [item.timeMs] : []))
      .sort((a, b) => a - b)
    const medianMs = times.length
      ? (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2
      : null
    return {
      ...drivers.find((item) => item.number === number)!,
      medianMs,
      laps,
      pits:
        number === 4
          ? [
              { lap: 2, laneMs: 22100, stopMs: 2100 },
              { lap: 20, laneMs: 23670, stopMs: 2230 }
            ]
          : [{ lap: 20, laneMs: 23670, stopMs: number === 16 ? null : 2230 }],
      stints:
        number === 4
          ? [
              { from: 1, to: 2, compound: null },
              { from: 3, to: 20, compound: 'MEDIUM' },
              { from: 21, to: race.totalLaps, compound: 'HARD' }
            ]
          : [
              { from: 1, to: 20, compound: 'MEDIUM' },
              { from: 21, to: race.totalLaps, compound: 'HARD' }
            ]
    }
  }
  const driverA = series(Number(params.get('driverA') || 16))
  const driverB = series(Number(params.get('driverB') || 81))
  const sampleSize = driverA.laps.filter((lap) => lap.included).length
  return {
    race,
    driverA,
    driverB,
    from,
    to,
    filtered,
    sampleSize,
    deltaMs: sampleSize ? driverA.medianMs! - driverB.medianMs! : null
  }
}

const classification = (race: Race): Classification => ({
  race,
  order: [
    { ...drivers[1], position: 1, laps: race.totalLaps, timeMs: 4450000, gapMs: 0 },
    { ...drivers[0], position: 2, laps: race.totalLaps, timeMs: 4452100, gapMs: 2100 },
    { ...drivers[2], position: 3, laps: race.totalLaps - 2, timeMs: null, gapMs: null, finishStatus: 'dnf' }
  ]
})

const mock = async (
  page: Page,
  state: { offline?: boolean; hold?: Promise<void>; failFullRace?: boolean; path?: string } = {}
) => {
  await page.route('**/demo.json', (route) =>
    route.fulfill({
      json: {
        races,
        drivers,
        comparison: comparison(races[0], new URLSearchParams()),
        classification: classification(races[0])
      }
    })
  )
  await page.route('**/api/races**', async (route) => {
    await state.hold
    if (state.offline) return route.fulfill({ status: 503 })
    const url = new URL(route.request().url())
    const race = races.find((item) => url.pathname.includes(item.id))
    if (url.pathname.endsWith('/drivers')) return route.fulfill({ json: drivers })
    if (url.pathname.endsWith('/classification'))
      return route.fulfill({ json: race ? classification(race) : {} })
    if (
      state.failFullRace &&
      race &&
      url.pathname.endsWith('/compare') &&
      url.searchParams.get('from') === '1' &&
      url.searchParams.get('to') === String(race.totalLaps)
    )
      return route.fulfill({ status: 503 })
    return route.fulfill({ json: race ? comparison(race, url.searchParams) : races })
  })
  await page.goto(state.path ?? '/')
}

test('saved comparison works while API wakes and is removed on selection change', async ({ page }) => {
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await mock(page, { hold })
  await expect(page.getByText(/Saved example/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Race classification' })).toContainText('Oscar Piastri')
  await expect(page.getByText('Simulated order, not the race result.')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Race classification' })).toContainText('DNF')
  await expect(page.getByText('Synthetic data')).toBeVisible()
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  const card = page.getByRole('region', { name: 'Race classification' })
  const place = async () => {
    const box = await card.boundingBox()
    const scroll = await page.evaluate(() => window.scrollY)
    return Math.round((box?.y ?? -scroll) + scroll)
  }
  const norris = page.getByRole('button', { name: 'Set as Driver B: Lando Norris' })
  await norris.scrollIntoViewIfNeeded()
  const before = await place()
  await norris.click()
  expect(Math.abs((await place()) - before)).toBeLessThan(8)
  await expect(page.getByText('Loading race data…')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toHaveCount(0)
  release()
  await expect(page.getByRole('heading', { name: 'NOR', exact: true })).toBeVisible()
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  const piastri = page.getByRole('button', { name: 'Set as Driver A: Oscar Piastri' })
  await piastri.scrollIntoViewIfNeeded()
  const settled = await place()
  await piastri.click()
  expect(Math.abs((await place()) - settled)).toBeLessThan(8)
  await expect(picker(page, 'Driver A')).toContainText('Oscar Piastri')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page.getByText(/Saved example/)).toHaveCount(0)
})

test('offline preview, failure and retry', async ({ page }) => {
  const state = { offline: true }
  await mock(page, state)
  await expect(page.getByText(/Saved example/)).toBeVisible()
  await expect(page.getByText(/API unavailable/)).toBeVisible()
  await page.getByRole('button', { name: 'Swap drivers' }).click()
  await expect(page.getByText('Median delta')).toHaveCount(0)
  state.offline = false
  await page.getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('Median delta')).toBeVisible()
  await expect(picker(page, 'Driver A')).toContainText('Oscar Piastri')
})

test('syncs keyboard cursor, pit markers and accessible table', async ({ page }) => {
  await mock(page)
  const chart = page.getByLabel('Lap chart cursor')
  await chart.press('ArrowRight')
  await expect(page.getByLabel('Tyre strategy cursor')).toHaveValue('3')
  await page.getByRole('button', { name: /Lap 20.*Lane 23.670s$/ }).click()
  await expect(chart).toHaveValue('20')
  await expect(page.getByText(/Stationary 2.230s/)).toBeVisible()
  await page.getByText('Lap data', { exact: true }).click()
  await page.getByRole('button', { name: 'Lap 12', exact: true }).press('Enter')
  await expect(chart).toHaveValue('12')
  await expect(page.getByRole('row', { name: /Lap 12/ })).toContainText('Excluded')
  await expect(page.locator('[data-neutralization]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('marks virtual safety car laps with a band, table text and hollow markers', async ({ page }) => {
  await mock(page)
  await choose(page, 'Race', 'British Grand Prix 2024')
  await expect(page.locator('[data-neutralization="vsc"]').first()).toBeVisible()
  await expect(page.getByText('VSC').first()).toBeVisible()
  await expect(page.locator('[data-marker="hollow"]').first()).toBeVisible()
  await page.getByText('Lap data', { exact: true }).click()
  await expect(page.getByRole('row', { name: /Lap 30/ })).toContainText('Excluded · VSC')
  await page.getByRole('button', { name: 'Lap 30', exact: true }).click()
  await expect(page.locator('span.min-w-28')).toHaveText('Excluded · VSC')
  await page.getByText('Clean laps', { exact: true }).click()
  await expect(page.locator('[data-marker="hollow"]')).toHaveCount(0)
  await page.getByText('Lap data', { exact: true }).click()
  await expect(page.getByRole('row', { name: /Lap 30/ })).toContainText('Included · VSC')
  await page.getByRole('button', { name: 'Lap 30', exact: true }).click()
  await expect(page.locator('span.min-w-28')).toHaveText('VSC')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('range, sample, race and share link restore', async ({ page, context }) => {
  await mock(page)
  await choose(page, 'Last lap', '1')
  await expect(page.getByText('No common laps')).toBeVisible()
  await page.getByText('Clean laps', { exact: true }).click()
  await expect(page.getByText('1 of 1 laps included')).toBeVisible()
  await expect(page.getByText('No stops in range')).toHaveCount(2)
  await choose(page, 'Race', 'British Grand Prix 2024')
  await expect(page.getByText('Data · OpenF1')).toBeVisible()
  await choose(page, 'Driver A', 'NOR · Lando Norris · McLaren')
  await choose(page, 'First lap', '24')
  await page.getByText('Clean laps', { exact: true }).click()
  await expect(page.getByText('29 of 29 laps included')).toBeVisible()
  await expect(page.getByText(/^unknown$/i).first()).toBeVisible()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Share view' }).click()
  await expect(page.getByText('Copied')).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(link).toContain('race=britain-2024&driverA=4&driverB=81&from=24&to=52&filtered=false')
  await page.goto(link)
  await expect(picker(page, 'Driver A')).toContainText('Lando Norris')
  await expect(page.getByText('29 of 29 laps included')).toBeVisible()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
})

test('stint analysis keeps full-race stats when the range is cut', async ({ page }) => {
  await mock(page)
  const table = page.getByRole('region', { name: 'Stint analysis' })
  await expect(table.getByRole('button', { name: 'Laps 1–20 LEC' })).toBeVisible()
  await expect(table.getByRole('button', { name: 'Laps 21–53 PIA' })).toBeVisible()
  const firstMedian = await table.getByRole('row', { name: /Laps 1–20 LEC/ }).locator('td').nth(2).innerText()
  await expect(table.getByRole('row', { name: /Laps 1–20 LEC/ })).toContainText('ms/lap')
  await table.getByRole('button', { name: 'Laps 1–20 LEC' }).click()
  await expect(page).toHaveURL(/from=1&to=20/)
  await expect(picker(page, 'First lap')).toContainText('1')
  await expect(picker(page, 'Last lap')).toContainText('20')
  await expect(table.getByRole('row', { name: /Laps 1–20 LEC/ }).locator('td').nth(2)).toHaveText(firstMedian)
  await expect(table.getByRole('button', { name: 'Laps 21–53 LEC' })).toBeVisible()
  await expect(page.getByText(/degradation/i)).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('unknown compound and a short stint omit lap-time change', async ({ page }) => {
  await mock(page)
  await choose(page, 'Driver A', 'NOR · Lando Norris · McLaren')
  const table = page.getByRole('region', { name: 'Stint analysis' })
  await expect(table.getByText('Unknown')).toBeVisible()
  await expect(table.getByRole('row', { name: /Laps 1–2 NOR/ })).toContainText('—')
  await expect(page.getByText('API unavailable')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a failed full-race fetch still shows the comparison', async ({ page }) => {
  await mock(page, {
    failFullRace: true,
    path: '/?race=italy-2024&driverA=16&driverB=81&from=8&to=20'
  })
  await expect(page.getByText(/laps included/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toBeVisible()
  await expect(page.getByText('API unavailable')).toHaveCount(0)
  await expect(page.getByText('Stint stats unavailable.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Laps 1–20 LEC' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('an unknown race is not reported as an API failure', async ({ page }) => {
  await mock(page)
  await page.goto('/?race=not-a-race')
  await expect(page.getByText('This race is not in the demo.')).toBeVisible()
  await expect(page.getByText('API unavailable')).toHaveCount(0)
  await page.getByRole('button', { name: 'Open default comparison' }).click()
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await expect(page.getByText('Simulated timing and tyre strategies, not race results.')).toBeVisible()
})
