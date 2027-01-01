import { expect, type Page } from '@playwright/test'

const notes = [
  {
    button: 'About classification',
    text: 'Click a driver to set Driver B. The table is ordered by laps completed, then'
  },
  {
    button: 'About lap times',
    text: 'Laps timed for both drivers count toward the medians and the delta.'
  },
  {
    button: 'About stint analysis',
    text: "The table shows each stint's compound, lap range and median of included laps"
  }
] as const

const tipBoxOnScreen = async (page: Page, selector: string) => {
  const box = await page.locator(selector).boundingBox()
  const viewport = page.viewportSize()
  expect(box).toBeTruthy()
  expect(viewport).toBeTruthy()
  expect(box!.x).toBeGreaterThanOrEqual(0)
  expect(box!.y).toBeGreaterThanOrEqual(0)
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width + 1)
  expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height + 1)
}

export const expectSectionNotesInTips = async (page: Page, isMobile: boolean) => {
  for (const note of notes) {
    await expect(page.getByRole('button', { name: note.button })).toBeVisible()
    await expect(page.getByText(note.text)).toBeHidden()
  }
  await expect(page.getByText('Simulated order, not the race result.')).toBeHidden()
  await expect(page.locator('#method')).toHaveAttribute('role', 'tooltip')
  await expect(page.getByRole('button', { name: 'About lap times' })).toHaveAttribute('aria-describedby', 'method')
  await expect(page.getByRole('button', { name: 'About lap times' })).toHaveAttribute('aria-expanded', 'false')

  const heightBefore = await page.evaluate(() => document.documentElement.scrollHeight)
  const lapTip = page.getByRole('button', { name: 'About lap times' })
  await lapTip.scrollIntoViewIfNeeded()

  if (isMobile) await lapTip.tap()
  else await lapTip.hover()

  const method = page.locator('#method')
  await expect(method).toBeVisible()
  await expect(method).toContainText('Laps timed for both drivers count toward the medians and the delta.')
  await expect(lapTip).toHaveAttribute('aria-expanded', 'true')
  await tipBoxOnScreen(page, '#method')
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(heightBefore)

  if (isMobile) {
    await lapTip.tap()
    await expect(method).toBeHidden()
    await lapTip.tap()
    await expect(method).toBeVisible()
  } else {
    await page.mouse.move(0, 0)
    await expect(method).toBeHidden()
    await lapTip.click()
    await expect(method).toBeVisible()
    await lapTip.click()
    await expect(method).toBeHidden()
  }

  await lapTip.evaluate((element) => (element as HTMLButtonElement).blur())
  await lapTip.focus()
  await expect(method).toBeVisible()
  await expect(lapTip).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(method).toBeHidden()
  await expect(lapTip).toHaveAttribute('aria-expanded', 'false')

  if (isMobile) await lapTip.tap()
  else await lapTip.click()
  await expect(method).toBeVisible()
  await page.getByRole('heading', { name: 'Driver comparison' }).click()
  await expect(method).toBeHidden()

  const classTip = page.getByRole('button', { name: 'About classification' })
  await classTip.scrollIntoViewIfNeeded()
  if (isMobile) await classTip.tap()
  else await classTip.hover()
  await expect(page.getByRole('tooltip', { name: /Click a driver to set Driver B/ })).toBeVisible()
  await expect(page.getByText('Simulated order, not the race result.')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByText('Click a driver to set Driver B. The table is ordered by laps completed, then')).toBeHidden()

  const stintTip = page.getByRole('button', { name: 'About stint analysis' })
  await stintTip.scrollIntoViewIfNeeded()
  if (isMobile) await stintTip.tap()
  else await stintTip.hover()
  const stintNote = page.getByRole('tooltip', { name: /The table shows each stint's compound/ })
  await expect(stintNote).toBeVisible()
  const stintBox = await stintNote.boundingBox()
  const viewport = page.viewportSize()
  expect(stintBox).toBeTruthy()
  expect(viewport).toBeTruthy()
  expect(stintBox!.x).toBeGreaterThanOrEqual(0)
  expect(stintBox!.y).toBeGreaterThanOrEqual(0)
  expect(stintBox!.x + stintBox!.width).toBeLessThanOrEqual(viewport!.width + 1)
  expect(stintBox!.y + stintBox!.height).toBeLessThanOrEqual(viewport!.height + 1)
  await page.keyboard.press('Escape')

  if (!isMobile) {
    const classTip = page.getByRole('button', { name: 'About classification' })
    await classTip.scrollIntoViewIfNeeded()
    await classTip.click()
    await expect(page.getByRole('tooltip', { name: /Click a driver to set Driver B/ })).toBeVisible()
    await page.getByRole('button', { name: 'About lap times' }).hover()
    await expect(page.locator('#method')).toBeVisible()
    await expect(page.getByText('Click a driver to set Driver B. The table is ordered by laps completed, then')).toBeHidden()
    await page.keyboard.press('Escape')
  }

  await page.getByRole('button', { name: 'Gap', exact: true }).click()
  await expect(page.getByRole('button', { name: 'About the gap chart' })).toBeVisible()
  await expect(page.getByText('Gap is the running sum of Driver A minus Driver B lap times')).toBeHidden()
  const gapTip = page.getByRole('button', { name: 'About the gap chart' })
  if (isMobile) await gapTip.tap()
  else await gapTip.hover()
  await expect(page.locator('#method')).toBeVisible()
  await expect(page.locator('#method')).toContainText('Gap is the running sum of Driver A minus Driver B lap times')
  await page.keyboard.press('Escape')
}
