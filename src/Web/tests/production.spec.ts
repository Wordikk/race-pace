import { expect, test, type Page } from '@playwright/test'
import { choose, picker } from './picker'
import { expectReadmeCaptionPair } from './readme-shot'

const origin = process.env.PRODUCTION_ORIGIN || 'https://race.mateuszkropidlowski.dev'
const liveApi = 'race-pace-x8ms.onrender.com'
const liveWait = { timeout: 90_000 }

const waitForApi = (page: Page, race: string, path: 'compare' | 'drivers') =>
  page.waitForResponse(
    (response) =>
      response.url().includes(`/${race}/${path}`) && response.url().includes(liveApi) && response.ok(),
    liveWait
  )

const waitForCompare = (page: Page, race: string) => waitForApi(page, race, 'compare')

test.describe.configure({ mode: 'serial' })

test('live dashboard loads the saved example then reaches the API', async ({ page }) => {
  const compare = waitForCompare(page, 'italy-2024')
  let compareReady = false
  void compare.then(() => {
    compareReady = true
  })
  await page.goto(`${origin}/`)
  await expect
    .poll(async () => {
      const text = await page.locator('body').innerText()
      if (/Saved example|Connecting to API/.test(text)) return true
      return compareReady && /46 of 53 laps included/.test(text)
    }, liveWait)
    .toBe(true)
  await compare
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  await expect(page.getByText('Simulated timing and tyre strategies, not race results.')).toBeVisible()
  await expect(page.getByText(/Saved example|API unavailable|Connecting to API/)).toHaveCount(0)
})

test('race list, pair change and share link restore', async ({ page, context }) => {
  const firstItaly = waitForCompare(page, 'italy-2024')
  await page.goto(`${origin}/`)
  await firstItaly
  await expect(page.getByText('46 of 53 laps included')).toBeVisible()
  const race = picker(page, 'Race')
  await race.click()
  await expect(page.getByRole('option')).toHaveCount(6)
  const britain = waitForCompare(page, 'britain-2024')
  await page.getByRole('option', { name: 'British Grand Prix 2024', exact: true }).click()
  await britain
  const britainGas = waitForCompare(page, 'britain-2024')
  await choose(page, 'Driver A', 'GAS · Pierre Gasly · Alpine')
  await britainGas
  await expect(page.getByText('No common laps', { exact: true })).toBeVisible()
  const abuDhabi = waitForCompare(page, 'abu-dhabi-2024')
  await choose(page, 'Race', 'Abu Dhabi Grand Prix 2024')
  await abuDhabi
  const abuDhabiNor = waitForCompare(page, 'abu-dhabi-2024')
  await choose(page, 'Driver A', 'NOR · Lando Norris · McLaren')
  await abuDhabiNor
  const abuDhabiRange = waitForCompare(page, 'abu-dhabi-2024')
  await choose(page, 'Last lap', '10')
  await abuDhabiRange
  await expect(page.getByText('9 of 10 laps included')).toBeVisible()
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Share view' }).click()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  const restored = waitForCompare(page, 'abu-dhabi-2024')
  await page.goto(link)
  await restored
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
  const firstItaly = waitForCompare(page, 'italy-2024')
  await page.goto(`${origin}/?race=italy-2024&driverA=1&driverB=4`)
  await firstItaly
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page.getByText(/laps included/)).toBeVisible()
  expect(otherRaceCalls).toEqual([])
  const belgium = waitForCompare(page, 'belgium-2026')
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await belgium
  await expect(picker(page, 'Driver A')).toContainText('Max Verstappen')
  await expect(picker(page, 'Driver B')).toContainText('Lando Norris')
  await expect(page).toHaveURL(/driverA=3/)
  await expect(page).toHaveURL(/driverB=1/)
  await expect(page.getByText(/of 44 laps included/)).toBeVisible()
  const tsuItaly = waitForApi(page, 'italy-2024', 'drivers')
  await page.goto(`${origin}/?race=italy-2024&driverA=22&driverB=4`)
  await tsuItaly
  const belgiumDrivers = waitForApi(page, 'belgium-2026', 'drivers')
  await choose(page, 'Race', 'Belgian Grand Prix 2026')
  await belgiumDrivers
  await expect(page.getByText('TSU is not in this race.')).toBeVisible()
  const gasItaly = waitForCompare(page, 'italy-2024')
  await page.goto(`${origin}/?race=italy-2024&driverA=10&driverB=16`)
  await gasItaly
  const britainGas = waitForCompare(page, 'britain-2024')
  await choose(page, 'Race', 'British Grand Prix 2024')
  await britainGas
  await expect(page.getByText('No common laps', { exact: true })).toBeVisible()
  const returnItaly = waitForCompare(page, 'italy-2024')
  await page.goto(`${origin}/?race=italy-2024&driverA=1&driverB=4`)
  await returnItaly
  await expect(page.getByText(/laps included/)).toBeVisible()
  otherRaceCalls.length = 0
  await page.getByText('Same pair in other races', { exact: true }).click()
  await expect(page.getByRole('list', { name: 'Same pair in other races' }).getByRole('button', { name: /Belgian Grand Prix/ })).toBeVisible()
  expect(otherRaceCalls.length).toBeGreaterThan(0)
})

const readmeShots = [
  {
    width: 1280,
    path: '',
    file: 'desktop.png',
    heading: 'Lap times',
    fullPage: true
  },
  {
    width: 360,
    path: '',
    file: 'mobile.png',
    heading: 'Lap times',
    fullPage: true
  },
  {
    width: 1280,
    path: '&chart=gap',
    file: 'desktop-gap.png',
    heading: 'Gap',
    fullPage: true
  },
  {
    width: 360,
    path: '&chart=gap',
    file: 'mobile-gap.png',
    heading: 'Gap',
    fullPage: true
  },
  {
    width: 1280,
    path: '',
    file: 'desktop-stints.png',
    region: 'stints-desktop',
    fullPage: false
  },
  {
    width: 360,
    path: '',
    file: 'mobile-stints.png',
    region: 'stints-mobile',
    fullPage: false
  }
] as const

test('screenshots for the README', async ({ page }) => {
  const pendingOrError = page.getByText(/Saved example|API unavailable|Connecting to API/)
  const italyLecPia = `${origin}/?race=italy-2024&driverA=16&driverB=81`
  const settleItaly = async () => {
    await expect(page.getByText('46 of 53 laps included')).toBeVisible()
    await expect(pendingOrError).toHaveCount(0)
    await expectReadmeCaptionPair(page)
  }

  for (const shot of readmeShots) {
    await page.setViewportSize({ width: shot.width, height: 800 })
    const compare = waitForCompare(page, 'italy-2024')
    await page.goto(`${italyLecPia}${shot.path}`)
    await compare
    await settleItaly()
    if ('heading' in shot) await expect(page.getByRole('heading', { name: shot.heading })).toBeVisible()
    if ('region' in shot && shot.region === 'stints-desktop') {
      await page.getByRole('heading', { name: 'Tyre strategy' }).scrollIntoViewIfNeeded()
      await expect(page.getByRole('region', { name: 'Stint analysis' })).toBeVisible()
    }
    if ('region' in shot && shot.region === 'stints-mobile') {
      await page.getByRole('region', { name: 'Stint analysis' }).scrollIntoViewIfNeeded()
      await expect(page.getByRole('region', { name: 'Stint analysis' })).toBeVisible()
    }
    await page.screenshot({ path: `../../docs/screenshots/${shot.file}`, fullPage: shot.fullPage })
  }
})