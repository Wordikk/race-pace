import { expect, test } from '@playwright/test'
import { choose, picker } from './picker'

const origin = process.env.PRODUCTION_ORIGIN || 'https://race.mateuszkropidlowski.dev'

test.describe.configure({ mode: 'serial' })

test('live dashboard loads the saved example then reaches the API', async ({ page }) => {
  const compare = page.waitForResponse(
    (response) =>
      response.url().includes('/italy-2024/compare?') &&
      response.url().includes('race-pace-x8ms.onrender.com') &&
      response.ok()
  )
  await page.goto(`${origin}/`)
  await expect(page.getByText(/Saved example|Connecting to API/)).toBeVisible()
  await compare
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await expect(page.getByText('Simulated timing and tyre strategies, not race results.')).toBeVisible()
  await expect(page.getByText(/Saved example|API unavailable/)).toHaveCount(0)
})

test('three races, pair change and share link restore', async ({ page, context }) => {
  await page.goto(`${origin}/`)
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  const race = picker(page, 'Race')
  await race.click()
  await expect(page.getByRole('option')).toHaveCount(3)
  await page.getByRole('option', { name: 'British Grand Prix 2024', exact: true }).click()
  await choose(page, 'Driver A', 'GAS · Pierre Gasly · Alpine')
  await expect(page.getByText('No common laps')).toBeVisible()
  await choose(page, 'Race', 'Abu Dhabi Grand Prix 2024')
  await choose(page, 'Driver A', 'NOR · Lando Norris · McLaren')
  await choose(page, 'Last lap', '10')
  await expect(page.getByText('9 of 10 laps included')).toBeVisible()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Share view' }).click()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  await page.goto(link)
  await expect(picker(page, 'Driver A')).toContainText('Lando Norris')
  await expect(race).toContainText('Abu Dhabi')
})

test('screenshots for the README', async ({ page }) => {
  const settled = page.getByText(/Saved example|API unavailable|Connecting to API/)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${origin}/?race=italy-2024&driverA=16&driverB=81`)
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await expect(settled).toHaveCount(0)
  await page.screenshot({ path: '../../docs/screenshots/desktop.png', fullPage: true })
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${origin}/?race=italy-2024&driverA=4&driverB=81`)
  await expect(page.getByText(/laps included/)).toBeVisible()
  await expect(settled).toHaveCount(0)
  await page.screenshot({ path: '../../docs/screenshots/mobile.png', fullPage: true })
})