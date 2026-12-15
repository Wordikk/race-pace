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
