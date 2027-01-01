import { expect, test } from '@playwright/test'
import { choose, picker } from './picker'
import { expectReadmeCaptionPair } from './readme-shot'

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

test('race list, pair change and share link restore', async ({ page, context }) => {
  await page.goto(`${origin}/`)
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  const race = picker(page, 'Race')
  await race.click()
  await expect(page.getByRole('option')).toHaveCount(6)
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

test('keeps the pair by code, reports a missing driver, and lists other races on expand', async ({ page }) => {
  const otherRaceCalls: string[] = []
  page.on('request', (request) => {
    const url = request.url()
    if (url.includes('race-pace-x8ms.onrender.com') && /\/api\/races\/(?!italy-2024)/.test(url) && /\/(drivers|compare)/.test(url))
      otherRaceCalls.push(url)
  })
  await page.goto(`${origin}/?race=italy-2024&driverA=1&driverB=4`)
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page.getByText(/laps included/)).toBeVisible()
  expect(otherRaceCalls).toEqual([])
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page).toHaveURL(/driverA=3/)
  await expect(page).toHaveURL(/driverB=1/)
  await expect(page.getByText(/of 44 laps included/)).toBeVisible()
  await page.goto(`${origin}/?race=italy-2024&driverA=22&driverB=4`)
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await expect(page.getByText('TSU is not in this race.')).toBeVisible()
  await page.goto(`${origin}/?race=italy-2024&driverA=10&driverB=16`)
  await choose(page, 'Race', 'British Grand Prix 2024')
  await expect(page.getByText('No common laps')).toBeVisible()
  await page.goto(`${origin}/?race=italy-2024&driverA=1&driverB=4`)
  await expect(page.getByText(/laps included/)).toBeVisible()
  otherRaceCalls.length = 0
  await page.getByText('Same pair in other races', { exact: true }).click()
  await expect(page.getByRole('list', { name: 'Same pair in other races' }).getByRole('button', { name: /Belgian Grand Prix/ })).toBeVisible()
  expect(otherRaceCalls.length).toBeGreaterThan(0)
})

test('screenshots for the README', async ({ page }) => {
  const settled = page.getByText(/Saved example|API unavailable|Connecting to API/)
  const italyLecPia = `${origin}/?race=italy-2024&driverA=16&driverB=81`
  const settleItaly = async () => {
    await expect(page.getByText('46 of 53 laps included')).toBeVisible()
    await expect(settled).toHaveCount(0)
    await expectReadmeCaptionPair(page)
  }

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(italyLecPia)
  await settleItaly()
  await expect(page.getByRole('heading', { name: 'Lap times' })).toBeVisible()
  await page.screenshot({ path: '../../docs/screenshots/desktop.png', fullPage: true })

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(italyLecPia)
  await settleItaly()
  await expect(page.getByRole('heading', { name: 'Lap times' })).toBeVisible()
  await page.screenshot({ path: '../../docs/screenshots/mobile.png', fullPage: true })

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(`${italyLecPia}&chart=gap`)
  await settleItaly()
  await expect(page.getByRole('heading', { name: 'Gap' })).toBeVisible()
  await page.screenshot({ path: '../../docs/screenshots/desktop-gap.png', fullPage: true })

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`${italyLecPia}&chart=gap`)
  await settleItaly()
  await expect(page.getByRole('heading', { name: 'Gap' })).toBeVisible()
  await page.screenshot({ path: '../../docs/screenshots/mobile-gap.png', fullPage: true })

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(italyLecPia)
  await settleItaly()
  await page.getByRole('heading', { name: 'Tyre strategy' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('region', { name: 'Stint analysis' })).toBeVisible()
  await page.screenshot({ path: '../../docs/screenshots/desktop-stints.png', fullPage: false })

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(italyLecPia)
  await settleItaly()
  await page.getByRole('region', { name: 'Stint analysis' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('region', { name: 'Stint analysis' })).toBeVisible()
  await page.screenshot({ path: '../../docs/screenshots/mobile-stints.png', fullPage: false })
})