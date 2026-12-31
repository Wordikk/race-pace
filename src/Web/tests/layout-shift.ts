import { expect, type Page } from '@playwright/test'
import { choose, picker } from './picker'

type ShiftWindow = Window & { __layoutShift?: { raw: number; standard: number } }

export const raceSwitches = [
  { option: 'British Grand Prix 2024', id: 'britain-2024' },
  { option: 'Belgian Grand Prix 2026', id: 'belgium-2026' },
  { option: 'Australian Grand Prix 2025', id: 'australia-2025' }
] as const

export const gapRaceSwitches = raceSwitches.slice(0, 2)

export const installLayoutShiftProbe = async (page: Page) => {
  await page.addInitScript(() => {
    const state = { raw: 0, standard: 0 }
    ;(window as ShiftWindow).__layoutShift = state
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }
        state.raw += shift.value
        if (!shift.hadRecentInput) state.standard += shift.value
      }
    }).observe({ type: 'layout-shift', buffered: true })
  })
}

export const resetLayoutShift = (page: Page) =>
  page.evaluate(() => {
    const state = (window as ShiftWindow).__layoutShift
    if (!state) return
    state.raw = 0
    state.standard = 0
  })

export const readLayoutShift = (page: Page) =>
  page.evaluate(() => (window as ShiftWindow).__layoutShift ?? { raw: 0, standard: 0 })

const raceBox = async (page: Page) => {
  const box = await picker(page, 'Race').boundingBox()
  expect(box).toBeTruthy()
  return box!
}

export const waitForRaceReady = async (page: Page) => {
  await expect(page.getByRole('region', { name: 'Pace summary' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Race classification' })).toBeVisible()
  await expect(page.getByText(/laps included|No common laps/).first()).toBeVisible()
  await expect(page.getByText('Loading race data…')).toHaveCount(0)
}

export const expectStableRaceSwitch = async (
  page: Page,
  option: string,
  hold: Promise<void>,
  release: () => void
) => {
  await page.evaluate(() => window.scrollTo(0, 0))
  const before = await raceBox(page)
  const scrollBefore = await page.evaluate(() => window.scrollY)
  await resetLayoutShift(page)
  await choose(page, 'Race', option)
  await expect(page.getByRole('region', { name: 'Pace summary' })).toBeVisible()
  await expect(page.getByText('Loading race data…')).toHaveCount(0)
  const during = await raceBox(page)
  expect(Math.abs(during.y - before.y)).toBeLessThan(1)
  expect(Math.abs(during.x - before.x)).toBeLessThan(1)
  release()
  await hold
  await waitForRaceReady(page)
  await expect(picker(page, 'Race')).toContainText(option.replace(/ \d{4}$/, ''))
  const after = await raceBox(page)
  expect(Math.abs(after.y - before.y)).toBeLessThan(1)
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const shift = await readLayoutShift(page)
  expect(shift.raw).toBeLessThan(0.01)
  expect(shift.standard).toBeLessThan(0.01)
  return shift
}

export const expectGapKeptAcrossRaceSwitch = async (
  page: Page,
  option: string,
  hold: Promise<void>,
  release: () => void
) => {
  await expect(page.getByRole('button', { name: 'Gap', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expectStableRaceSwitch(page, option, hold, release)
  await expect(page.getByRole('button', { name: 'Gap', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('heading', { name: 'Gap' })).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page).toHaveURL(/chart=gap/)
  await expect(page.getByText(new RegExp('^Gap [+-]\\d'))).toBeVisible()
}
