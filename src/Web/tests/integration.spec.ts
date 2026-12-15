import { expect, test } from '@playwright/test'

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
  await expect(page.getByText(/Saved example|API unavailable/)).toHaveCount(0)
  const race = page.getByLabel('Race', { exact: true })
  const driver = page.getByLabel('Driver A')
  await expect(race.locator('option')).toHaveCount(3)
  await race.selectOption('britain-2024')
  await expect(driver.locator('option')).toHaveCount(20)
  await driver.selectOption('10')
  await expect(page.getByText('No common laps')).toBeVisible()
  await race.selectOption('abu-dhabi-2024')
  await driver.selectOption('4')
  await page.getByLabel('Last lap').selectOption('10')
  await expect(page.getByText('9 of 10 laps included')).toBeVisible()
  await page.reload()
  await expect(driver).toHaveValue('4')
  await expect(race).toHaveValue('abu-dhabi-2024')
  await expect(page.getByText('9 of 10 laps included')).toBeVisible()
  await expect(page.getByText(/Saved example|API unavailable/)).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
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

  const driverA = page.getByLabel('Driver A')
  const driverB = page.getByLabel('Driver B')
  await driverA.selectOption('4')
  await expect(page.getByRole('heading', { name: 'NOR', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'PIA', exact: true })).toBeVisible()
  await expect(page.getByText('solid')).toBeVisible()
  await expect(page.getByText('dashed')).toBeVisible()
  await driverA.selectOption('16')
  await page.goBack()
  await expect(driverA).toHaveValue('4')
  await page.goForward()
  await expect(driverA).toHaveValue('16')

  await driverB.selectOption('24')
  await page.getByText('Lap data', { exact: true }).click()
  await expect(page.getByRole('row', { name: /Lap 7/ })).toContainText('—')

  await page.getByLabel('First lap').selectOption('8')
  await page.getByLabel('Last lap').selectOption('8')
  await expect(page.getByText('1 of 1 laps included')).toBeVisible()
  await expect(page.getByText('API unavailable')).toHaveCount(0)

  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  expect(errors).toEqual([])
})
