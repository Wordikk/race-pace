import { expect, test, type Page } from '@playwright/test'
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
import { choose, picker } from './picker'

test('real API replaces the preview and restores a custom comparison', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const first = page.waitForResponse(response =>
    response.url().includes('/italy-2024/compare?') && response.ok()
  )
  await page.goto('/')
  await first
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await expect(page.getByText('Simulated timing and tyre strategies, not race results.')).toBeVisible()
  const classification = page.getByRole('region', { name: 'Race classification' })
  await classification.getByRole('row', { name: /Tsunoda/ }).scrollIntoViewIfNeeded()
  await expect(classification.getByRole('row', { name: /Tsunoda/ })).toContainText('DNF')
  await expect(classification.getByRole('row', { name: /Magnussen/ })).toContainText('DSQ')
  await expect(page.getByText(/Saved example|API unavailable/)).toHaveCount(0)
  await expect(page.locator('[data-neutralization]')).toHaveCount(0)
  const race = picker(page, 'Race')
  const driver = picker(page, 'Driver A')
  await race.click()
  await expect(page.getByRole('option')).toHaveCount(6)
  await page.getByRole('option', { name: 'British Grand Prix 2024', exact: true }).click()
  await driver.click()
  await expect(page.getByRole('option')).toHaveCount(20)
  await page.getByRole('option', { name: 'GAS · Pierre Gasly · Alpine', exact: true }).click()
  await expect(page.getByText('No common laps')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('DNS')
  await expect(page.getByRole('region', { name: 'Race classification' }).getByRole('row', { name: /Gasly/ })).toContainText('DNS')
  await choose(page, 'Race', 'Abu Dhabi Grand Prix 2024')
  await choose(page, 'Driver A', 'NOR · Lando Norris · McLaren')
  await choose(page, 'Last lap', '10')
  await expect(page.getByText('9 of 10 laps included')).toBeVisible()
  await page.reload()
  await expect(driver).toContainText('Lando Norris')
  await expect(race).toContainText('Abu Dhabi')
  await expect(page.getByText('9 of 10 laps included')).toBeVisible()
  await expect(page.getByText(/Saved example|API unavailable/)).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('Australia shows the illustrative VSC and Clean laps sets those laps aside', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/?race=australia-2025&driverA=16&driverB=81')
  await expect(page.getByText('48 of 57 laps included')).toBeVisible()
  await expect(page.getByText('2 SC/VSC laps')).toBeVisible()
  await expect(page.locator('[data-neutralization="vsc"]').first()).toBeVisible()
  await expect(page.locator('[data-marker="hollow"]').first()).toBeVisible()
  await page.getByText('Lap data', { exact: true }).click()
  await expect(page.getByRole('row', { name: /Lap 30/ })).toContainText('Excluded · VSC')
  await expect(page.getByRole('row', { name: /Lap 31/ })).toContainText('Excluded · VSC')
  await page.getByText('Clean laps', { exact: true }).click()
  await expect(page.locator('[data-marker="hollow"]')).toHaveCount(0)
  await expect(page.getByRole('row', { name: /Lap 30/ })).toContainText('Included · VSC')
  await choose(page, 'First lap', '30')
  await choose(page, 'Last lap', '31')
  await page.getByText('Clean laps', { exact: true }).click()
  await expect(page.getByText('No common laps')).toBeVisible()
  await expect(page.getByText(/Clean laps also sets aside safety-car and virtual-safety-car laps/)).toBeVisible()
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  expect(errors).toEqual([])
})

test('stint row click outside the lap link selects and a second click restores the full race', async ({
  page
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await installLayoutShiftProbe(page)
  await page.goto('/?race=italy-2024&driverA=16&driverB=81&chart=gap&filtered=false')
  await expect(page.getByText(/of 53 laps included/)).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  const table = page.getByRole('region', { name: 'Stint analysis' })
  const row = table.getByRole('row', { name: /Laps 1–16 PIA/ })
  await expect(row).toBeVisible()
  await row.scrollIntoViewIfNeeded()
  await expect(row).toHaveCSS('cursor', 'pointer')
  await resetLayoutShift(page)
  await row.locator('td').nth(2).click()
  await expect(page).toHaveURL(/from=1&to=16/)
  await expect(page).toHaveURL(/chart=gap/)
  await expect(page).toHaveURL(/driverA=16/)
  await expect(page).toHaveURL(/driverB=81/)
  await expect(page).toHaveURL(/filtered=false/)
  await expect(picker(page, 'First lap')).toContainText('1')
  await expect(picker(page, 'Last lap')).toContainText('16')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Gap', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(row).toHaveAttribute('aria-pressed', 'true')
  const selectShift = await readLayoutShift(page)
  expect(selectShift.raw).toBeLessThan(0.01)
  expect(selectShift.standard).toBeLessThan(0.01)
  await resetLayoutShift(page)
  await row.locator('td').nth(3).click()
  await expect(page).toHaveURL(/from=1&to=53/)
  await expect(page).toHaveURL(/chart=gap/)
  await expect(page).toHaveURL(/filtered=false/)
  await expect(picker(page, 'First lap')).toContainText('1')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(row).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText(/of 53 laps included/)).toBeVisible()
  const restoreShift = await readLayoutShift(page)
  expect(restoreShift.raw).toBeLessThan(0.01)
  expect(restoreShift.standard).toBeLessThan(0.01)
  await page.goBack()
  await expect(page).toHaveURL(/from=1&to=16/)
  await expect(picker(page, 'Last lap')).toContainText('16')
  await page.goForward()
  await expect(page).toHaveURL(/from=1&to=53/)
  await expect(picker(page, 'Last lap')).toContainText('53')
  await row.focus()
  await row.press('Enter')
  await expect(page).toHaveURL(/from=1&to=16/)
  await row.press(' ')
  await expect(page).toHaveURL(/from=1&to=53/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('keyboard stint select and unselect keep focus on the same row', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  const table = page.getByRole('region', { name: 'Stint analysis' })
  const row = table.getByRole('row', { name: /Laps 1–16 PIA/ })
  await expect(row).toBeVisible()
  await row.scrollIntoViewIfNeeded()
  await row.focus()
  await expect(row).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/from=1&to=16/)
  await expect(row).toHaveAttribute('aria-pressed', 'true')
  await expect(row).toBeFocused()
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('TR')
  await page.keyboard.press(' ')
  await expect(page).toHaveURL(/from=1&to=53/)
  await expect(row).toHaveAttribute('aria-pressed', 'false')
  await expect(row).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/from=1&to=16/)
  await expect(row).toBeFocused()
  await page.goBack()
  await expect(page).toHaveURL(/from=1&to=53/)
  await expect(row).toBeFocused()
  await page.goForward()
  await expect(page).toHaveURL(/from=1&to=16/)
  await expect(row).toBeFocused()
  await page.keyboard.press(' ')
  await expect(page).toHaveURL(/from=1&to=53/)
  await expect(row).toBeFocused()
  const later = table.getByRole('row', { name: /Laps 25–53 LEC/ })
  await later.focus()
  await expect(later).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/from=25&to=53/)
  await expect(later).toBeFocused()
  await expect(page.locator('span.w-14.text-center')).toHaveText(/Lap (2[5-9]|[3-4][0-9]|5[0-3])/)
  await expect(page.getByText('46 of 53 laps included')).toHaveCount(0)
  expect(errors).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('keyboard lap, chart, Clean laps and From controls keep focus', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  const next = page.getByRole('button', { name: 'Next lap' })
  await next.focus()
  await expect(next).toBeFocused()
  const beforeLap = await page.locator('span.w-14.text-center').innerText()
  await page.keyboard.press('Enter')
  await expect(page.locator('span.w-14.text-center')).not.toHaveText(beforeLap)
  await expect(next).toBeFocused()
  const gap = page.getByRole('button', { name: 'Gap', exact: true })
  await gap.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/chart=gap/)
  await expect(gap).toBeFocused()
  const lapsChart = page.getByRole('button', { name: 'Lap times', exact: true })
  await lapsChart.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Lap chart cursor')).toBeVisible()
  await expect(lapsChart).toBeFocused()
  const clean = page.getByRole('checkbox')
  await clean.focus()
  await expect(clean).toBeChecked()
  await page.keyboard.press(' ')
  await expect(clean).not.toBeChecked()
  await expect(page.getByText(/of 53 laps included/)).toBeVisible()
  await expect(clean).toBeFocused()
  await page.keyboard.press(' ')
  await expect(clean).toBeChecked()
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await expect(clean).toBeFocused()
  const first = picker(page, 'First lap')
  await first.focus()
  await page.keyboard.press('Enter')
  await expect(first).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(first).toHaveAttribute('aria-expanded', 'false')
  await expect(picker(page, 'First lap')).toContainText('2')
  await expect(first).toBeFocused()
  const last = picker(page, 'Last lap')
  await last.focus()
  await page.keyboard.press('Enter')
  await expect(last).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await expect(last).toHaveAttribute('aria-expanded', 'false')
  await expect(last).toBeFocused()
  expect(errors).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('Italy stints select a range and keep full-race stats', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  const table = page.getByRole('region', { name: 'Stint analysis' })
  await expect(table.getByRole('button', { name: 'Laps 1–24 LEC' })).toBeVisible()
  await expect(table.getByRole('button', { name: 'Laps 25–53 LEC' })).toBeVisible()
  await expect(table.getByRole('button', { name: 'Laps 1–16 PIA' })).toBeVisible()
  await expect(table.getByRole('button', { name: 'Laps 17–34 PIA' })).toBeVisible()
  await expect(table.getByRole('button', { name: 'Laps 35–53 PIA' })).toBeVisible()
  await expect(table.getByRole('row', { name: /Laps 1–24 LEC/ })).toContainText('1:24.4285')
  await expect(table.getByRole('row', { name: /Laps 1–24 LEC/ })).toContainText('+12.5 ms/lap')
  await expect(table.getByText(/degradation/i)).toHaveCount(0)
  await table.getByRole('button', { name: 'Laps 25–53 LEC' }).click()
  await expect(page).toHaveURL(/from=25&to=53/)
  await expect(picker(page, 'First lap')).toContainText('25')
  await expect(picker(page, 'Last lap')).toContainText('53')
  await expect(table.getByRole('row', { name: /Laps 1–24 LEC/ })).toContainText('1:24.4285')
  await expect(table.getByRole('row', { name: /Laps 17–34 PIA/ })).toContainText('−0.9 ms/lap')
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page).toHaveURL(/chart=gap/)
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await table.getByRole('button', { name: 'Laps 17–34 PIA' }).click()
  await expect(page).toHaveURL(/from=17&to=34/)
  await expect(page).toHaveURL(/chart=gap/)
  await choose(page, 'Driver A', 'BOT · Valtteri Bottas · Sauber')
  await expect(page.getByRole('region', { name: 'Stint analysis' }).getByText('Unknown')).toBeVisible()
  await expect(page).toHaveURL(/chart=gap/)
  await choose(page, 'Race', 'British Grand Prix 2024')
  await expect(page.getByRole('button', { name: 'Gap', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page).toHaveURL(/chart=gap/)
  await expect(page).not.toHaveURL(/from=17/)
  await expect(picker(page, 'First lap')).toContainText('1')
  await expect(page.getByRole('region', { name: 'Stint analysis' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('DNS driver and Australia VSC keep stint analysis usable', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/?race=britain-2024&driverA=10&driverB=81')
  await expect(page.getByText('No common laps')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('DNS')
  await expect(page.getByRole('region', { name: 'Stint analysis' })).toContainText('No stints · Did not start')
  await expect(page.getByRole('button', { name: /Laps .* PIA/ }).first()).toBeVisible()
  await page.goto('/?race=australia-2025&driverA=16&driverB=81')
  await expect(page.getByText('48 of 57 laps included')).toBeVisible()
  const table = page.getByRole('region', { name: 'Stint analysis' })
  await expect(table.getByRole('button', { name: 'Laps 17–34 PIA' })).toBeVisible()
  await expect(table.getByRole('row', { name: /Laps 17–34 PIA/ })).toContainText('1:20.596')
  await page.getByText('Clean laps', { exact: true }).click()
  await expect(page.getByText('57 of 57 laps included')).toBeVisible()
  await expect(table.getByRole('row', { name: /Laps 17–34 PIA/ })).not.toContainText('1:20.596')
  await expect(page.getByText(/degradation/i)).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test('keeps the pair by code across seasons, reports absence, and restores history', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const otherRaceCalls: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (/\/api\/races\/(?!italy-2024)/.test(url) && /\/(drivers|compare)/.test(url)) otherRaceCalls.push(url)
  })
  await page.goto('/?race=italy-2024&driverA=1&driverB=4')
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page.getByText(/laps included/)).toBeVisible()
  expect(otherRaceCalls).toEqual([])
  await choose(page, 'Last lap', '12')
  await page.getByText('Clean laps', { exact: true }).click()
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(picker(page, 'Race')).toContainText('Belgian Grand Prix')
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByText(/of 44 laps included/)).toBeVisible()
  await expect(page).toHaveURL(/race=belgium-2026/)
  await expect(page).toHaveURL(/driverA=3/)
  await expect(page).toHaveURL(/driverB=1/)
  await page.goBack()
  await expect(picker(page, 'Race')).toContainText('Italian Grand Prix')
  await expect(page).toHaveURL(/driverA=1/)
  await expect(page).toHaveURL(/driverB=4/)
  await page.goForward()
  await expect(picker(page, 'Race')).toContainText('Belgian Grand Prix')
  await expect(page).toHaveURL(/driverA=3/)

  await page.goto('/?race=italy-2024&driverA=22&driverB=4')
  await expect(picker(page, 'Driver A')).toContainText('Yuki Tsunoda')
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(page.getByText('TSU is not in this race.')).toBeVisible()

  await page.goto('/?race=italy-2024&driverA=10&driverB=16')
  await expect(picker(page, 'Driver A')).toContainText('Pierre Gasly')
  await choose(page, 'Race', 'British Grand Prix 2024')
  await expect(page.getByText('No common laps')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('DNS')

  await page.goto('/?race=italy-2024&driverA=1&driverB=4')
  await expect(page.getByText(/laps included/)).toBeVisible()
  otherRaceCalls.length = 0
  await page.getByText('Same pair in other races', { exact: true }).click()
  const list = page.getByRole('list', { name: 'Same pair in other races' })
  await expect(list.getByRole('button', { name: /Belgian Grand Prix/ })).toContainText(/faster|Equal pace|No common laps/)
  await expect(list.getByRole('button', { name: /São Paulo Grand Prix/ })).toContainText(/faster|Equal pace|No common laps/)
  expect(otherRaceCalls.length).toBeGreaterThan(0)
  await list.getByRole('button', { name: /Belgian Grand Prix/ }).click()
  await expect(picker(page, 'Race')).toContainText('Belgian Grand Prix')
  await expect(page).toHaveURL(/driverA=3/)
  await expect(page).toHaveURL(/driverB=1/)

  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  expect(errors).toEqual([])
})

test('a DNF keeps the remaining driver plotted and leaves the delta unchanged', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/?race=abu-dhabi-2024&driverA=77&driverB=16')
  await expect(page.getByText('24 of 58 laps included')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('1.5575s')
  await expect(page.getByText(/Saved example|API unavailable/)).toHaveCount(0)
  await expect(page.locator('[data-finish="dnf"]')).toBeVisible()
  await expect(page.locator('[data-finish="dnf"]')).toHaveAttribute('data-lap', '29')
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('DNF')
  await expect(page.locator('[data-driver="LEC"][data-lap="40"]')).toBeVisible()
  await expect(page.locator('[data-driver="BOT"][data-lap="40"]')).toHaveCount(0)
  await expect(page.locator('[data-driver="LEC"][data-lap="40"]')).toHaveAttribute('data-counted', 'false')
  await expect(page.locator('[data-driver="LEC"][data-lap="29"]')).toHaveAttribute('data-counted', 'true')
  await expect(page.locator('#method')).not.toContainText('drops that lap')
  await expect(page.locator('#method')).not.toContainText('missing time still drops')
  const chart = page.getByLabel('Lap chart cursor')
  await chart.fill('40')
  await expect(chart).toHaveValue('40')
  await chart.press('ArrowRight')
  await expect(chart).toHaveValue('41')
  await expect(page.locator('span.font-bold.text-lime')).toHaveText('Lap 41')
  await expect(page.getByText('24 of 58 laps included')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('1.5575s')
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.locator('[data-gap-lap="29"]')).toHaveCount(1)
  await expect(page.locator('[data-gap-lap="30"]')).toHaveCount(0)
  await expect(page.locator('[data-finish="dnf"]')).toHaveAttribute('data-lap', '29')
  await expect(page.getByText('24 of 58 laps included')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('1.5575s')
  await page.goto('/?race=italy-2024&driverA=20&driverB=16')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await expect(page.locator('[data-finish="dsq"]')).toBeVisible()
  await expect(page.locator('[data-finish="dsq"]')).toHaveAttribute('data-lap', '53')
  await expect(page.locator('[data-driver="MAG"][data-lap="53"]')).toBeVisible()
  await expect(page.locator('[data-driver="LEC"][data-lap="53"]')).toBeVisible()
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('0.0025s')
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  expect(errors).toEqual([])
})

test('unknown race, same team, missing time and a single lap stay distinct', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/?race=not-a-race')
  await expect(page.getByText('This race is not in the demo.')).toBeVisible()
  await expect(page.getByText('API unavailable')).toHaveCount(0)
  await page.getByRole('button', { name: 'Open default comparison' }).click()
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()

  const driverA = picker(page, 'Driver A')
  await choose(page, 'Driver A', 'NOR · Lando Norris · McLaren')
  await expect(page.getByRole('heading', { name: 'NOR', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'PIA', exact: true })).toBeVisible()
  await expect(page.getByText('solid')).toBeVisible()
  await expect(page.getByText('dashed')).toBeVisible()
  await choose(page, 'Driver A', 'LEC · Charles Leclerc · Ferrari')
  await page.goBack()
  await expect(driverA).toContainText('Lando Norris')
  await page.goForward()
  await expect(driverA).toContainText('Charles Leclerc')

  await choose(page, 'Driver B', 'ZHO · Zhou Guanyu · Sauber')
  await page.getByText('Lap data', { exact: true }).click()
  await expect(page.getByRole('row', { name: /Lap 7/ })).toContainText('—')

  await choose(page, 'First lap', '8')
  await choose(page, 'Last lap', '8')
  await expect(page.getByText('1 of 1 laps included')).toBeVisible()
  await expect(page.getByText('API unavailable')).toHaveCount(0)

  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  expect(errors).toEqual([])
})

test('gap chart counts from lap 1, flips on swap, and restores from the share URL', async ({ page, context }) => {
  const errors: string[] = []
  const compareUrls: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    if (request.url().includes('/compare?')) compareUrls.push(request.url())
  })
  await page.goto('/?race=italy-2024&driverA=16&driverB=81&from=53&to=53&chart=gap')
  await expect(page.getByRole('heading', { name: 'Gap' })).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.locator('[data-gap-lap="53"]')).toHaveCount(1)
  await expect(page.getByText('Gap -7.468s')).toBeVisible()
  expect(compareUrls.every((url) => !url.includes('chart='))).toBe(true)
  expect(compareUrls.some((url) => url.includes('from=1'))).toBe(true)
  await page.getByRole('button', { name: 'Swap drivers' }).click()
  await expect(page.getByText('Gap +7.468s')).toBeVisible()
  await page.goto('/?race=australia-2025&driverA=16&driverB=81&chart=gap')
  await expect(page.getByText('48 of 57 laps included')).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.locator('[data-neutralization="vsc"]').first()).toBeVisible()
  await expect(page.getByText('VSC').first()).toBeVisible()
  await page.goto('/?race=italy-2024&driverA=16&driverB=24&chart=gap')
  await expect(page.locator('[data-gap-lap="6"]')).toHaveCount(1)
  await expect(page.locator('[data-gap-lap="7"]')).toHaveCount(0)
  await expect(page.getByText('The gap stops at lap 7 because a lap time is missing.')).toBeVisible()
  await page.goto('/?race=britain-2024&driverA=10&driverB=16&chart=gap')
  await expect(page.getByText('GAS did not start. There is no gap to plot.')).toBeVisible()
  await expect(page.locator('[data-gap-lap]')).toHaveCount(0)
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page).toHaveURL(/chart=gap/)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Share view' }).click()
  await expect(page.getByText('Copied')).toBeVisible()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(link).toContain('chart=gap')
  await page.goto(link)
  await expect(page.getByRole('heading', { name: 'Gap' })).toBeVisible()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  expect(errors).toEqual([])
})

test('export image downloads a PNG of the current comparison', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export image' })).toBeEnabled()
  await expectHeaderFits(page)
  const italy = await readExportInput(page)
  expect(italy.race).toContain('Italian Grand Prix')
  expect(italy.drivers.map((driver) => driver.code)).toEqual(['LEC', 'PIA'])
  expect(italy.range).toBe('Laps 1–53')
  expect(italy.lapCounts).toBe('46 of 53 laps included')
  expect(italy.medians[0]).not.toBe('—')
  expect(italy.strategy).toContain('LEC')
  expect(italy.sourceLabel).toBe('Synthetic data')
  await expectPngDownload(page, await downloadExport(page), 'race-pace-italy-2024-lec-pia-laps-1-53.png')

  await choose(page, 'Race', 'Abu Dhabi Grand Prix 2024')
  await choose(page, 'Driver A', 'NOR · Lando Norris · McLaren')
  await choose(page, 'Last lap', '10')
  await expect(page.getByText('9 of 10 laps included')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export image' })).toBeEnabled()
  const partial = await readExportInput(page)
  expect(partial.range).toBe('Laps 1–10')
  expect(partial.lapCounts).toBe('9 of 10 laps included')
  expect(partial.sourceLabel).toBe('Synthetic data')
  await expectPngDownload(
    page,
    await downloadExport(page),
    `race-pace-abu-dhabi-2024-${partial.drivers[0].code.toLowerCase()}-${partial.drivers[1].code.toLowerCase()}-laps-1-10.png`
  )

  await choose(page, 'Race', 'British Grand Prix 2024')
  await choose(page, 'Driver A', 'GAS · Pierre Gasly · Alpine')
  await expect(page.getByText('No common laps')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Pace summary' })).toContainText('DNS')
  await expect(page.getByRole('button', { name: 'Export image' })).toBeEnabled()
  const empty = await readExportInput(page)
  expect(empty.lapCounts).toMatch(/^0 of \d+ laps included$/)
  expect(empty.medians).toEqual(['—', '—'])
  expect(empty.sourceLabel).toBe('Synthetic data')
  await expectPngDownload(
    page,
    await downloadExport(page),
    `race-pace-britain-2024-${empty.drivers[0].code.toLowerCase()}-${empty.drivers[1].code.toLowerCase()}-laps-1-52.png`
  )

  await choose(page, 'Race', 'Australian Grand Prix 2025')
  await choose(page, 'Driver A', 'LEC · Charles Leclerc · Ferrari')
  await expect(page.getByText('48 of 57 laps included')).toBeVisible()
  await expect(page.getByText('2 SC/VSC laps')).toBeVisible()
  const australia = await readExportInput(page)
  expect(australia.lapCounts).toBe('48 of 57 laps included')
  expect(australia.sourceLabel).toBe('Synthetic data')
  await expectPngDownload(
    page,
    await downloadExport(page),
    `race-pace-australia-2025-${australia.drivers[0].code.toLowerCase()}-${australia.drivers[1].code.toLowerCase()}-laps-1-57.png`
  )

  await choose(page, 'Race', 'Italian Grand Prix 2024')
  await choose(page, 'Driver A', 'VER · Max Verstappen · Red Bull Racing')
  await choose(page, 'Driver B', 'NOR · Lando Norris · McLaren')
  await choose(page, 'First lap', '10')
  await choose(page, 'Last lap', '35')
  await expect(page.getByText(/laps included/)).toBeVisible()
  const range = await readExportInput(page)
  expect(range.range).toBe('Laps 10–35')
  expect(range.drivers.map((driver) => driver.code)).toEqual(['VER', 'NOR'])
  expect(range.sourceLabel).toBe('Synthetic data')
  await expectPngDownload(
    page,
    await downloadExport(page),
    'race-pace-italy-2024-ver-nor-laps-10-35.png'
  )

  await page.goto('/?race=sao-paulo-2026&driverA=44&driverB=77')
  await expect(page.getByText(/laps included/)).toBeVisible()
  const longest = await readExportInput(page)
  expect(longest.race).toContain('São Paulo')
  expect(longest.drivers.map((driver) => driver.code)).toEqual(['HAM', 'BOT'])
  expect(longest.sourceLabel).toBe('Synthetic data')
  await expectPngDownload(
    page,
    await downloadExport(page),
    'race-pace-sao-paulo-2026-ham-bot-laps-1-71.png'
  )
  await expectHeaderFits(page)
  expect(errors).toEqual([])
})

test('export image stays the same while the Gap chart is shown', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  const laps = await readExportInput(page)
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Export image' })).toBeEnabled()
  const gap = await readExportInput(page)
  expect(gap).toEqual(laps)
  await expectPngDownload(page, await downloadExport(page), 'race-pace-italy-2024-lec-pia-laps-1-53.png')
  await expectHeaderFits(page)
  expect(errors).toEqual([])
})

test('race change keeps the selector and page layout still', async ({ page }) => {
  await installLayoutShiftProbe(page)
  let releaseHold = () => {}
  let hold = Promise.resolve()
  await page.route('**/api/races/**', async (route) => {
    if (!route.request().url().includes('/italy-2024/')) await hold
    await route.continue()
  })
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await waitForRaceReady(page)
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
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
  await page.route('**/api/races/**', async (route) => {
    if (!route.request().url().includes('/italy-2024/')) await hold
    await route.continue()
  })
  await page.goto('/?race=italy-2024&driverA=16&driverB=81')
  await waitForRaceReady(page)
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.locator('[data-chart="gap"]')).toBeVisible()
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
    await page.goto('/?race=italy-2024&driverA=16&driverB=81')
    await waitForRaceReady(page)
    await expect(page.getByText('46 of 53 laps included')).toBeVisible()
    await expect(page.getByRole('checkbox')).toBeChecked()
    await expect(page.getByText(/Saved example/)).toHaveCount(0)
    await choose(page, 'Race', 'British Grand Prix 2024')
    await waitForRaceReady(page)
    await expect(page.getByText(/Saved example/)).toHaveCount(0)
    const heldLaps = (await page.getByText(/laps included/).first().innerText()).trim()
    await page.route('**/api/races/**', async (route) => {
      if (route.request().url().includes('/italy-2024/')) await hold
      await route.continue()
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
      '46 of 53 laps included'
    )
  })
}
