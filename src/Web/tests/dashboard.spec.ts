import { expect, test, type Page } from '@playwright/test'
import type { Classification, Comparison, Race, Series } from '../src/data'
import { downloadExport, expectHeaderFits, expectPngDownload, readExportInput } from './export'
import {
  expectGapKeptAcrossRaceSwitch,
  expectHeldReturnToDefaultItaly,
  expectStableRaceSwitch,
  installLayoutShiftProbe,
  raceSwitches,
  readLayoutShift,
  resetLayoutShift,
  waitForRaceReady
} from './layout-shift'
import { expectSectionNotesInTips } from './info-tip'
import { choose, picker } from './picker'

const races: Race[] = [
  { id: 'italy-2024', name: 'Italian Grand Prix', year: 2024, totalLaps: 53, source: 'synthetic' },
  { id: 'britain-2024', name: 'British Grand Prix', year: 2024, totalLaps: 52, source: 'openf1' },
  { id: 'belgium-2026', name: 'Belgian Grand Prix', year: 2026, totalLaps: 44, source: 'synthetic' },
  { id: 'australia-2025', name: 'Australian Grand Prix', year: 2025, totalLaps: 57, source: 'synthetic' },
  { id: 'abu-dhabi-2024', name: 'Abu Dhabi Grand Prix', year: 2024, totalLaps: 58, source: 'synthetic' }
]
const drivers = [
  { number: 16, code: 'LEC', name: 'Charles Leclerc', color: '#f44354', team: 'Ferrari', finishStatus: 'finished' as const },
  { number: 81, code: 'PIA', name: 'Oscar Piastri', color: '#ff8700', team: 'McLaren', finishStatus: 'finished' as const },
  { number: 4, code: 'NOR', name: 'Lando Norris', color: '#ff8700', team: 'McLaren', finishStatus: 'dnf' as const },
  { number: 1, code: 'VER', name: 'Max Verstappen', color: '#3671c6', team: 'Red Bull', finishStatus: 'finished' as const },
  { number: 3, code: 'RIC', name: 'Daniel Ricciardo', color: '#6692ff', team: 'RB', finishStatus: 'finished' as const },
  { number: 22, code: 'TSU', name: 'Yuki Tsunoda', color: '#6692ff', team: 'RB', finishStatus: 'dnf' as const },
  { number: 10, code: 'GAS', name: 'Pierre Gasly', color: '#0093cc', team: 'Alpine', finishStatus: 'finished' as const },
  { number: 20, code: 'MAG', name: 'Kevin Magnussen', color: '#b6babd', team: 'Haas', finishStatus: 'dsq' as const },
  { number: 77, code: 'BOT', name: 'Valtteri Bottas', color: '#52e252', team: 'Sauber', finishStatus: 'dnf' as const }
]
const belgiumDrivers = [
  drivers[0],
  drivers[1],
  { ...drivers[2], number: 1, finishStatus: 'finished' as const },
  { ...drivers[3], number: 3 }
]
const britainDrivers = drivers.map((driver) =>
  driver.code === 'GAS' ? { ...driver, finishStatus: 'dns' as const } : driver
)
const abuDhabiDrivers = [
  drivers[0],
  drivers[1],
  drivers.find((driver) => driver.code === 'BOT')!
]
const rosterFor = (raceId: string) =>
  raceId === 'belgium-2026'
    ? belgiumDrivers
    : raceId === 'britain-2024'
      ? britainDrivers
      : raceId === 'abu-dhabi-2024'
        ? abuDhabiDrivers
        : drivers
const lastTimedLap = (race: Race, driver: { code: string }) =>
  race.id === 'abu-dhabi-2024' && driver.code === 'BOT' ? 29 : race.totalLaps
const comparison = (race: Race, params: URLSearchParams): Comparison => {
  const roster = rosterFor(race.id)
  const from = Number(params.get('from') || 1)
  const to = Number(params.get('to') || race.totalLaps)
  const filtered = params.get('filtered') !== 'false'
  const series = (number: number): Series => {
    const driver = roster.find((item) => item.number === number)!
    const dns = driver.finishStatus === 'dns'
    const lastLap = lastTimedLap(race, driver)
    const laps = Array.from({ length: to - from + 1 }, (_, i) => {
      const lap = from + i
      const neutralized = race.id === 'britain-2024' && (lap === 30 || lap === 31) ? ('vsc' as const) : null
      const timeMs =
        dns || lap > lastLap
          ? null
          : lap === 12 && number === 16 && race.id !== 'abu-dhabi-2024'
            ? null
            : 84000 + number * 4 + Math.round(300 * Math.sin(lap + number))
      return { lap, included: false, timeMs, neutralized }
    })
    return {
      ...driver,
      medianMs: null,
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
              { from: 21, to: race.totalLaps, compound: null }
            ]
          : [
              { from: 1, to: 20, compound: 'MEDIUM' },
              { from: 21, to: race.totalLaps, compound: number === 1 ? null : 'HARD' }
            ]
    }
  }
  const driverA = series(Number(params.get('driverA') || 16))
  const driverB = series(Number(params.get('driverB') || 81))
  const pits = new Set([...driverA.pits, ...driverB.pits].map((pit) => pit.lap))
  for (let index = 0; index < driverA.laps.length; index++) {
    const lap = driverA.laps[index]
    const other = driverB.laps[index]
    const excluded =
      filtered && (lap.lap === 1 || pits.has(lap.lap) || pits.has(lap.lap - 1) || Boolean(lap.neutralized))
    const included = lap.timeMs !== null && other.timeMs !== null && !excluded
    lap.included = included
    other.included = included
  }
  for (const driver of [driverA, driverB]) {
    const times = driver.laps
      .flatMap((item) => (item.included && item.timeMs !== null ? [item.timeMs] : []))
      .sort((a, b) => a - b)
    driver.medianMs = times.length
      ? (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2
      : null
  }
  const sampleSize = driverA.laps.filter((lap, index) => lap.included && driverB.laps[index]?.included).length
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
  state: {
    offline?: boolean
    hold?: Promise<void>
    delay?: number
    failFullRace?: boolean
    failGap?: boolean
    failFrom?: string
    failRace?: string
    requests?: string[]
    path?: string
  } = {}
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
    if (state.delay) await new Promise((resolve) => setTimeout(resolve, state.delay))
    const url = new URL(route.request().url())
    state.requests?.push(url.pathname + url.search)
    if (state.offline) return route.fulfill({ status: 503 })
    const race = races.find((item) => url.pathname.includes(item.id))
    if (state.failRace && race?.id === state.failRace) return route.fulfill({ status: 503 })
    if (url.pathname.endsWith('/drivers')) return route.fulfill({ json: race ? rosterFor(race.id) : drivers })
    if (url.pathname.endsWith('/classification'))
      return route.fulfill({ json: race ? classification(race) : {} })
    if (
      state.failGap &&
      url.pathname.endsWith('/compare') &&
      url.searchParams.get('from') === '1' &&
      url.searchParams.get('filtered') === 'false'
    )
      return route.fulfill({ status: 503 })
    if (
      state.failFullRace &&
      race &&
      url.pathname.endsWith('/compare') &&
      url.searchParams.get('from') === '1' &&
      url.searchParams.get('to') === String(race.totalLaps)
    )
      return route.fulfill({ status: 503 })
    if (
      state.failFrom &&
      url.pathname.endsWith('/compare') &&
      url.searchParams.get('from') === state.failFrom
    )
      return route.fulfill({ status: 503 })
    return route.fulfill({ json: race ? comparison(race, url.searchParams) : races })
  })
  await page.goto(state.path ?? '/')
}

const gapTicks = (page: Page) =>
  page.locator('[data-chart="gap"] span').filter({ hasText: /^\d+$/ })

const expectHeldGap = async (page: Page) => {
  const held = page.locator('[aria-busy="true"]')
  await expect(held).toBeVisible()
  await expect(held).toHaveCSS('opacity', '0.6')
  const loading = page.getByRole('status').filter({ hasText: 'Loading race data…' })
  await expect(loading).toHaveText('Loading race data…')
}

test('saved comparison works while API wakes and is removed on selection change', async ({ page }) => {
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await mock(page, { hold })
  await expect(page.getByText(/Saved example/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Race classification' })).toContainText('Oscar Piastri')
  await expect(page.getByText('Simulated order, not the race result.')).toBeHidden()
  await page.getByRole('button', { name: 'About classification' }).click()
  await expect(page.getByText('Simulated order, not the race result.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('region', { name: 'Race classification' })).toContainText('DNF')
  await expect(page.getByText('Synthetic data')).toBeVisible()
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  const card = page.getByRole('region', { name: 'Race classification' })
  const place = async () => {
    const box = await card.boundingBox()
    expect(box).toBeTruthy()
    const scroll = await page.evaluate(() => window.scrollY)
    return Math.round(box!.y + scroll)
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
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByText(/of 52 laps included/)).toBeVisible()
  await choose(page, 'Driver A', 'NOR · Lando Norris · McLaren')
  await choose(page, 'First lap', '24')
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

test('stint row click outside the lap link selects and a second click restores the full race', async ({
  page
}) => {
  await installLayoutShiftProbe(page)
  await mock(page)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await page.getByText('Clean laps', { exact: true }).click()
  await choose(page, 'Driver A', 'VER · Max Verstappen · Red Bull')
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  const table = page.getByRole('region', { name: 'Stint analysis' })
  const row = table.getByRole('row', { name: /Laps 1–20 VER/ })
  await expect(row).toBeVisible()
  await row.scrollIntoViewIfNeeded()
  await expect(row).toHaveCSS('cursor', 'pointer')
  await resetLayoutShift(page)
  await row.locator('td').nth(2).click()
  await expect(page).toHaveURL(/from=1&to=20/)
  await expect(page).toHaveURL(/chart=gap/)
  await expect(page).toHaveURL(/driverA=1/)
  await expect(page).toHaveURL(/filtered=false/)
  await expect(picker(page, 'First lap')).toContainText('1')
  await expect(picker(page, 'Last lap')).toContainText('20')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Gap', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(row).toHaveAttribute('aria-pressed', 'true')
  await expect(table.getByRole('button', { name: 'Laps 1–20 VER' })).toHaveAttribute('aria-pressed', 'true')
  const selectShift = await readLayoutShift(page)
  expect(selectShift.raw).toBeLessThan(0.01)
  expect(selectShift.standard).toBeLessThan(0.01)
  await resetLayoutShift(page)
  await row.locator('td').nth(0).click()
  await expect(page).toHaveURL(/from=1&to=53/)
  await expect(page).toHaveURL(/chart=gap/)
  await expect(page).toHaveURL(/driverA=1/)
  await expect(page).toHaveURL(/filtered=false/)
  await expect(picker(page, 'First lap')).toContainText('1')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(row).toHaveAttribute('aria-pressed', 'false')
  const restoreShift = await readLayoutShift(page)
  expect(restoreShift.raw).toBeLessThan(0.01)
  expect(restoreShift.standard).toBeLessThan(0.01)
  await page.goBack()
  await expect(page).toHaveURL(/from=1&to=20/)
  await expect(page).toHaveURL(/chart=gap/)
  await expect(picker(page, 'Last lap')).toContainText('20')
  await page.goForward()
  await expect(page).toHaveURL(/from=1&to=53/)
  await expect(picker(page, 'Last lap')).toContainText('53')
  await row.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/from=1&to=20/)
  await expect(row).toBeFocused()
  await page.keyboard.press(' ')
  await expect(page).toHaveURL(/from=1&to=53/)
  await expect(row).toBeFocused()
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('keyboard stint select and unselect keep focus on the same row', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await mock(page)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  const table = page.getByRole('region', { name: 'Stint analysis' })
  const row = table.getByRole('row', { name: /Laps 1–20 LEC/ })
  await expect(row).toBeVisible()
  await row.scrollIntoViewIfNeeded()
  await row.focus()
  await expect(row).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/from=1&to=20/)
  await expect(row).toHaveAttribute('aria-pressed', 'true')
  await expect(row).toBeFocused()
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('TR')
  await page.keyboard.press(' ')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expect(row).toHaveAttribute('aria-pressed', 'false')
  await expect(row).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/from=1&to=20/)
  await expect(row).toBeFocused()
  await page.goBack()
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expect(row).toBeFocused()
  await page.goForward()
  await expect(picker(page, 'Last lap')).toContainText('20')
  await expect(row).toBeFocused()
  await page.keyboard.press(' ')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expect(row).toBeFocused()
  const later = table.getByRole('row', { name: /Laps 21–53 LEC/ })
  await later.focus()
  await expect(later).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/from=21&to=53/)
  await expect(later).toBeFocused()
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap (2[1-9]|[3-4][0-9]|5[0-3])/)
  expect(errors).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('tyre strategy legend lists only compounds in the selected range', async ({ page }) => {
  await mock(page)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  const legend = page.getByRole('heading', { name: 'Tyre strategy' }).locator('xpath=..')
  await expect(legend.getByText('medium', { exact: true })).toBeVisible()
  await expect(legend.getByText('hard', { exact: true })).toBeVisible()
  await page.getByRole('region', { name: 'Stint analysis' }).getByRole('row', { name: /Laps 21–53 LEC/ }).click()
  await expect(page).toHaveURL(/from=21&to=53/)
  await expect(legend.getByText('hard', { exact: true })).toBeVisible()
  await expect(legend.getByText('medium', { exact: true })).toHaveCount(0)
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
  await expect(table.getByText('Unknown').first()).toBeVisible()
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

test('keeps the driver pair, Clean laps and Gap when the race changes', async ({ page }) => {
  await mock(page)
  await choose(page, 'Driver A', 'VER · Max Verstappen · Red Bull')
  await choose(page, 'Driver B', 'NOR · Lando Norris · McLaren')
  await choose(page, 'Last lap', '10')
  await page.getByText('Clean laps', { exact: true }).click()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByText(/of 44 laps included/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gap', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page).toHaveURL(/chart=gap/)
  await expect(page).not.toHaveURL(/from=10/)
  await expect(picker(page, 'First lap')).toContainText('1')
  await expect(picker(page, 'Last lap')).toContainText('44')
  await expect(page.getByRole('region', { name: 'Stint analysis' })).toBeVisible()
  await expect(page).toHaveURL(/driverA=3/)
  await expect(page).toHaveURL(/driverB=1/)
  await page.goBack()
  await expect(picker(page, 'Race')).toContainText('Italian Grand Prix')
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await page.goForward()
  await expect(picker(page, 'Race')).toContainText('Belgian Grand Prix')
  await expect(page).toHaveURL(/driverA=3/)
  await expect(page).toHaveURL(/chart=gap/)
})

test('shows a message when a carried driver is absent and keeps numeric links', async ({ page }) => {
  await mock(page)
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(picker(page, 'Driver A')).toContainText('Charles Leclerc')
  await choose(page, 'Driver A', 'TSU · Yuki Tsunoda · RB')
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(page.getByText('TSU is not in this race.')).toBeVisible()
  await page.goto('/?race=britain-2024&driverA=10&driverB=16')
  await expect(picker(page, 'Driver A')).toContainText('Pierre Gasly')
  await expect(page.getByText('No common laps')).toBeVisible()
  await page.goto('/?race=belgium-2026&driverA=3&driverB=1')
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
})

test('keeps the present side when the other driver is missing after a race change', async ({ page }) => {
  await mock(page)
  await page.goto('/?race=italy-2024&driverA=3&driverB=16')
  await expect(picker(page, 'Driver A')).toContainText('Daniel Ricciardo')
  await expect(picker(page, 'Driver B')).toContainText('Charles Leclerc')
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(page.getByText('RIC is not in this race.')).toBeVisible()
  await expect(picker(page, 'Driver A')).toContainText('Oscar Piastri')
  await expect(picker(page, 'Driver B')).toContainText('Charles Leclerc')
  await expect(page).toHaveURL(/driverA=81/)
  await expect(page).toHaveURL(/driverB=16/)

  await page.goto('/?race=italy-2024&driverA=16&driverB=3')
  await expect(picker(page, 'Driver A')).toContainText('Charles Leclerc')
  await expect(picker(page, 'Driver B')).toContainText('Daniel Ricciardo')
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(page.getByText('RIC is not in this race.')).toBeVisible()
  await expect(picker(page, 'Driver A')).toContainText('Charles Leclerc')
  await expect(picker(page, 'Driver B')).toContainText('Oscar Piastri')
  await expect(page).toHaveURL(/driverA=16/)
  await expect(page).toHaveURL(/driverB=81/)

  await page.goto('/?race=italy-2024&driverA=3&driverB=4')
  await expect(picker(page, 'Driver A')).toContainText('Daniel Ricciardo')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(page.getByText('RIC is not in this race.')).toBeVisible()
  await expect(picker(page, 'Driver A')).toContainText('Charles Leclerc')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page).toHaveURL(/driverB=1/)
})

test('same pair list fetches only when expanded and isolates a failed race', async ({ page }) => {
  const requests: string[] = []
  await mock(page, { failRace: 'australia-2025', requests })
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  expect(requests.filter((item) => item.includes('belgium-2026') || item.includes('australia-2025'))).toEqual([])
  await page.getByText('Same pair in other races', { exact: true }).click()
  const list = page.getByRole('list', { name: 'Same pair in other races' })
  await expect(list.getByRole('button', { name: /Belgian Grand Prix/ })).toBeVisible()
  await expect(list.getByRole('button', { name: /Australian Grand Prix/ })).toContainText('Could not load this race')
  await expect(list.getByRole('button', { name: /Belgian Grand Prix/ })).not.toContainText('Could not load')
  await list.getByRole('button', { name: /Belgian Grand Prix/ }).click()
  await expect(picker(page, 'Race')).toContainText('Belgian Grand Prix')
  await expect(picker(page, 'Driver A')).toContainText('Charles Leclerc')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

const mockTime = (lap: number, number: number) =>
  lap === 12 && number === 16 ? null : 84000 + number * 4 + Math.round(300 * Math.sin(lap + number))

test('a DNF keeps the remaining driver on the chart and marks the last timed lap', async ({ page }) => {
  await mock(page, { path: '/?race=abu-dhabi-2024&driverA=77&driverB=16' })
  const sample = page.getByText(/of 58 laps included/)
  await expect(sample).toBeVisible()
  const sampleText = (await sample.innerText()).trim()
  const deltaText = (await page.getByRole('region', { name: 'Pace summary' }).innerText()).trim()
  await expect(page.locator('[data-finish="dnf"]')).toBeVisible()
  await expect(page.locator('[data-finish="dnf"]')).toHaveAttribute('data-lap', '29')
  await expect(page.getByText('BOT').locator('..').getByText('DNF').first()).toBeVisible()
  await expect(page.locator('[data-driver="LEC"][data-lap="40"]')).toBeVisible()
  await expect(page.locator('[data-driver="BOT"][data-lap="40"]')).toHaveCount(0)
  await expect(page.locator('[data-driver="LEC"][data-lap="40"]')).toHaveAttribute('data-counted', 'false')
  await expect(page.locator('#method')).not.toContainText('drops that lap')
  const chart = page.getByLabel('Lap chart cursor')
  await chart.fill('40')
  await expect(chart).toHaveValue('40')
  await chart.press('ArrowRight')
  await expect(chart).toHaveValue('41')
  await expect(page.locator('span.font-bold.text-lime')).toHaveText('Lap 41')
  await expect(sample).toHaveText(sampleText)
  expect((await page.getByRole('region', { name: 'Pace summary' }).innerText()).trim()).toContain(
    sampleText
  )
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-gap-lap="29"]')).toHaveCount(1)
  await expect(page.locator('[data-gap-lap="30"]')).toHaveCount(0)
  await expect(page.locator('[data-finish="dnf"]')).toHaveAttribute('data-lap', '29')
  await expect(page.getByText(/of 58 laps included/)).toHaveText(sampleText)
  expect(deltaText).toContain(sampleText)
  await page.goto('/?race=italy-2024&driverA=20&driverB=16')
  await expect(page.locator('[data-finish="dsq"]')).toBeVisible()
  await expect(page.locator('[data-finish="dsq"]')).toHaveAttribute('data-lap', '53')
  await expect(page.locator('[data-driver="LEC"][data-lap="53"]')).toBeVisible()
  await expect(page.locator('[data-driver="MAG"][data-lap="53"]')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('gap chart uses lap 1, ignores chart on the API, and stops after a missing time', async ({ page }) => {
  const compareUrls: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/compare?')) compareUrls.push(request.url())
  })
  await mock(page)
  await page.goto('/?from=5&to=10&chart=gap')
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Gap', exact: true })).toHaveAttribute('aria-pressed', 'true')
  let expected = 0
  for (let lap = 1; lap <= 5; lap++) expected += mockTime(lap, 16)! - mockTime(lap, 81)!
  const label = `${expected > 0 ? '+' : expected < 0 ? '-' : ''}${(Math.abs(expected) / 1000).toFixed(3)}s`
  await expect(page.getByLabel('Gap chart cursor')).toBeVisible()
  await page.getByLabel('Gap chart cursor').fill('5')
  await expect(page.getByText(`Gap ${label}`)).toBeVisible()
  expect(compareUrls.some((url) => url.includes('from=1') && url.includes('to=10') && !url.includes('chart='))).toBe(
    true
  )
  expect(compareUrls.every((url) => !url.includes('chart='))).toBe(true)
  await page.goto('/?chart=gap')
  await expect(page.locator('[data-gap-lap="11"]')).toHaveCount(1)
  await expect(page.locator('[data-gap-lap="12"]')).toHaveCount(0)
  await expect(page.getByText('The gap stops at lap 12 because a lap time is missing.')).toBeVisible()
  await page.getByRole('button', { name: 'Lap times', exact: true }).click()
  await expect(page.getByLabel('Lap chart cursor')).toBeVisible()
  await expect(page).not.toHaveURL(/chart=gap/)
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

test('export image works for the saved example and disables while a selection loads', async ({ page }) => {
  let release!: () => void
  const hold = new Promise<void>((resolve) => {
    release = resolve
  })
  await mock(page, { hold })
  await expect(page.getByText(/Saved example/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export image' })).toBeEnabled()
  await expectHeaderFits(page)
  const saved = await readExportInput(page)
  expect(saved.sourceLabel).toBe('Synthetic data')
  expect(saved.lapCounts).toBe('49 of 53 laps included')
  await expectPngDownload(page, await downloadExport(page), 'race-pace-italy-2024-lec-pia-laps-1-53.png')
  await choose(page, 'Driver B', 'NOR · Lando Norris · McLaren')
  await expect(page.getByRole('button', { name: 'Export image' })).toBeDisabled()
  release()
  await expect(page.getByRole('heading', { name: 'NOR', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export image' })).toBeEnabled()
  await expectPngDownload(page, await downloadExport(page), 'race-pace-italy-2024-lec-nor-laps-1-53.png')
})

test('export image covers a partial range, an empty result and a render failure', async ({ page }) => {
  await mock(page)
  await expect(page.getByRole('button', { name: 'Export image' })).toBeEnabled()
  await choose(page, 'Last lap', '10')
  await expect(page.getByText('9 of 10 laps included')).toBeVisible()
  const partial = await readExportInput(page)
  expect(partial.range).toBe('Laps 1–10')
  expect(partial.sourceLabel).toBe('Synthetic data')
  await expectPngDownload(page, await downloadExport(page), 'race-pace-italy-2024-lec-pia-laps-1-10.png')

  await choose(page, 'Last lap', '1')
  await expect(page.getByText('No common laps')).toBeVisible()
  const empty = await readExportInput(page)
  expect(empty.lapCounts).toBe('0 of 1 laps included')
  expect(empty.medians).toEqual(['—', '—'])
  await expectPngDownload(page, await downloadExport(page), 'race-pace-italy-2024-lec-pia-laps-1-1.png')

  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      callback(null)
    }
  })
  await page.getByRole('button', { name: 'Export image' }).click()
  await expect(page.getByRole('alert')).toHaveText('Could not export the image.')
  await expectHeaderFits(page)
})

test('race change keeps the selector and page layout still', async ({ page }) => {
  await installLayoutShiftProbe(page)
  let releaseHold = () => {}
  let hold = Promise.resolve()
  await mock(page)
  await waitForRaceReady(page)
  await page.route('**/api/races/**', async (route) => {
    if (!route.request().url().includes('/italy-2024/')) await hold
    await route.fallback()
  })
  for (const step of raceSwitches) {
    hold = new Promise<void>((resolve) => {
      releaseHold = resolve
    })
    await expectStableRaceSwitch(page, step.option, hold, releaseHold)
  }
})

test('race change keeps the Gap chart selected', async ({ page }) => {
  await installLayoutShiftProbe(page)
  let releaseHold = () => {}
  let hold = Promise.resolve()
  await mock(page)
  await waitForRaceReady(page)
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await page.route('**/api/races/**', async (route) => {
    if (!route.request().url().includes('/italy-2024/')) await hold
    await route.fallback()
  })
  for (const step of raceSwitches) {
    hold = new Promise<void>((resolve) => {
      releaseHold = resolve
    })
    await expectGapKeptAcrossRaceSwitch(page, step.option, hold, releaseHold)
  }
})

const returnToItalyCases = [
  {
    name: 'selector',
    go: (page: Page) => choose(page, 'Race', 'Italian Grand Prix 2024')
  },
  {
    name: 'Back',
    go: async (page: Page) => {
      await page.goBack()
    }
  }
] as const

for (const path of returnToItalyCases) {
  test(`returning to Italy LEC–PIA with Clean laps via ${path.name} never shows the saved example`, async ({
    page
  }) => {
    await installLayoutShiftProbe(page)
    let releaseHold = () => {}
    let hold = Promise.resolve()
    await mock(page, { path: '/?race=italy-2024&driverA=16&driverB=81' })
    await waitForRaceReady(page)
    await expect(page.getByRole('checkbox')).toBeChecked()
    await expect(page.getByText(/Saved example/)).toHaveCount(0)
    await choose(page, 'Race', 'British Grand Prix 2024')
    await waitForRaceReady(page)
    await expect(page.getByText(/Saved example/)).toHaveCount(0)
    const heldLaps = (await page.getByText(/laps included/).first().innerText()).trim()
    await page.route('**/api/races/**', async (route) => {
      if (route.request().url().includes('/italy-2024/')) await hold
      await route.fallback()
    })
    hold = new Promise<void>((resolve) => {
      releaseHold = resolve
    })
    await expectHeldReturnToDefaultItaly(
      page,
      () => path.go(page),
      hold,
      releaseHold,
      heldLaps,
      '49 of 53 laps included'
    )
  })
}

test('a delayed range change marks the held Gap chart busy and dimmed', async ({ page }) => {
  const state: { delay?: number } = {}
  await mock(page, state)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(gapTicks(page).filter({ hasText: /^1$/ })).toBeVisible()
  state.delay = 1000
  const row = page.getByRole('region', { name: 'Stint analysis' }).getByRole('row', { name: /Laps 21–53 LEC/ })
  await row.locator('td').nth(2).click()
  await expect(page).toHaveURL(/from=21&to=53/)
  await expectHeldGap(page)
  await expect(gapTicks(page).filter({ hasText: /^1$/ })).toHaveCount(0)
  await expect(gapTicks(page).filter({ hasText: /^21$/ })).toBeVisible()
  state.delay = 0
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(gapTicks(page).filter({ hasText: /^21$/ })).toBeVisible()
})

test('a delayed driver change marks the previous pair busy and dimmed', async ({ page }) => {
  const state: { delay?: number } = {}
  await mock(page, state)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.getByText(/LEC minus PIA/)).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'LEC', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tyre strategy' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Stint analysis' })).toBeVisible()
  state.delay = 1000
  await choose(page, 'Driver A', 'VER · Max Verstappen · Red Bull')
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expectHeldGap(page)
  await expect(page.getByRole('heading', { name: 'LEC', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'PIA', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Tyre strategy' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Stint analysis' })).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toHaveCount(0)
  await expect(page.getByText('Loading lap times from lap 1…')).toBeVisible()
  state.delay = 0
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(page.getByText(/VER minus PIA/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'VER', exact: true })).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
})

test('a delayed range cut keeps the chart cursor inside the selected range', async ({ page }) => {
  let releaseHold = () => {}
  const state: { hold?: Promise<void> } = {}
  await mock(page, state)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await expect(page.locator('span.w-14.text-center')).toHaveText('Lap 2')
  state.hold = new Promise<void>((resolve) => {
    releaseHold = resolve
  })
  await page.getByRole('region', { name: 'Stint analysis' }).getByRole('row', { name: /Laps 21–53 LEC/ }).click()
  await expect(page).toHaveURL(/from=21&to=53/)
  await expect(picker(page, 'First lap')).toContainText('21')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap (2[1-9]|[3-4][0-9]|5[0-3])/)
  await expect(page.locator('span.w-14.text-center')).not.toHaveText('Lap 2')
  releaseHold()
  state.hold = undefined
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap (2[1-9]|[3-4][0-9]|5[0-3])/)
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await page.getByRole('region', { name: 'Stint analysis' }).getByRole('row', { name: /Laps 21–53 LEC/ }).click()
  await expect(picker(page, 'First lap')).toContainText('1')
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap [1-9]/)
  state.hold = new Promise<void>((resolve) => {
    releaseHold = resolve
  })
  await page.getByRole('region', { name: 'Stint analysis' }).getByRole('row', { name: /Laps 21–53 LEC/ }).click()
  await expect(page).toHaveURL(/from=21&to=53/)
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap (2[1-9]|[3-4][0-9]|5[0-3])/)
  await expect(page.locator('span.w-14.text-center')).not.toHaveText('Lap 2')
  releaseHold()
  state.hold = undefined
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap (2[1-9]|[3-4][0-9]|5[0-3])/)
})

test('a delayed cut from one range to another keeps the Gap axis on the new range', async ({ page }) => {
  let releaseHold = () => {}
  const state: { delay?: number; hold?: Promise<void> } = {}
  await mock(page, state)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await choose(page, 'First lap', '17')
  await choose(page, 'Last lap', '34')
  await expect(picker(page, 'First lap')).toContainText('17')
  await expect(picker(page, 'Last lap')).toContainText('34')
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(gapTicks(page).filter({ hasText: /^17$/ })).toBeVisible()
  await expect(gapTicks(page).filter({ hasText: /^34$/ })).toBeVisible()
  const heldCursor = await page.locator('span.w-14.text-center').innerText()
  state.delay = 1000
  state.hold = new Promise<void>((resolve) => {
    releaseHold = resolve
  })
  await page.evaluate(() => {
    history.pushState(
      null,
      '',
      '?race=italy-2024&driverA=16&driverB=81&from=25&to=53&filtered=true&chart=gap'
    )
    window.dispatchEvent(new PopStateEvent('popstate'))
  })
  await expect(picker(page, 'First lap')).toContainText('25')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expectHeldGap(page)
  await expect(gapTicks(page).filter({ hasText: /^17$/ })).toHaveCount(0)
  await expect(gapTicks(page).filter({ hasText: /^25$/ })).toBeVisible()
  await expect(gapTicks(page).filter({ hasText: /^53$/ })).toBeVisible()
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap (2[5-9]|[3-4][0-9]|5[0-3])/)
  await expect(page.locator('span.w-14.text-center')).not.toHaveText(heldCursor)
  releaseHold()
  state.hold = undefined
  state.delay = 0
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(gapTicks(page).filter({ hasText: /^25$/ })).toBeVisible()
  await expect(gapTicks(page).filter({ hasText: /^53$/ })).toBeVisible()
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap (2[5-9]|[3-4][0-9]|5[0-3])/)
})

test('a delayed 503 after LEC 25–53 to PIA 35–53 leaves Retry clickable', async ({ page }) => {
  const state: { delay?: number; failFrom?: string } = {}
  await mock(page, state)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'LEC', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'PIA', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await choose(page, 'First lap', '25')
  await expect(picker(page, 'First lap')).toContainText('25')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(gapTicks(page).filter({ hasText: /^25$/ })).toBeVisible()
  await expect(gapTicks(page).filter({ hasText: /^53$/ })).toBeVisible()
  state.delay = 1000
  state.failFrom = '35'
  await choose(page, 'First lap', '35')
  await expect(picker(page, 'First lap')).toContainText('35')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expectHeldGap(page)
  await expect(page.getByText(/API unavailable/)).toBeVisible()
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  const retry = page.getByRole('button', { name: 'Retry' })
  await expect(retry).toBeVisible()
  state.failFrom = undefined
  state.delay = 0
  await retry.click({ timeout: 3000 })
  await expect(page.getByText(/API unavailable/)).toHaveCount(0)
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  await expect(picker(page, 'First lap')).toContainText('35')
  await expect(page.getByRole('heading', { name: 'LEC', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'PIA', exact: true })).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(gapTicks(page).filter({ hasText: /^35$/ })).toBeVisible()
  await expect(gapTicks(page).filter({ hasText: /^53$/ })).toBeVisible()
})

test('a Gap prefix error drops the held chart and shows the API error', async ({ page }) => {
  const state: { delay?: number; failGap?: boolean } = {}
  await mock(page, state)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  state.delay = 1000
  state.failGap = true
  const row = page.getByRole('region', { name: 'Stint analysis' }).getByRole('row', { name: /Laps 21–53 LEC/ })
  await row.locator('td').nth(2).click()
  await expect(page).toHaveURL(/from=21&to=53/)
  await expectHeldGap(page)
  await expect(page.getByText(/API unavailable/)).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toHaveCount(0)
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
})

test('section notes stay in info tips until hover, tap or keyboard', async ({ page, isMobile }) => {
  await mock(page)
  await expect(page.getByText('49 of 53 laps included')).toBeVisible()
  await expectSectionNotesInTips(page, isMobile)
})

