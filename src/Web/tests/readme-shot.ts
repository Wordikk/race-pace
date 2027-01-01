import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { picker } from './picker'

export const readmeItalyLecPia = {
  race: 'italy-2024',
  driverA: 16,
  driverB: 81,
  captionPair: 'Leclerc vs Piastri'
} as const

export const expectReadmeCaptionPair = async (page: Page) => {
  const readme = readFileSync(new URL('../../../README.md', import.meta.url), 'utf8')
  expect(readme).toContain(readmeItalyLecPia.captionPair)
  await expect(page).toHaveURL(new RegExp(`race=${readmeItalyLecPia.race}`))
  await expect(page).toHaveURL(new RegExp(`driverA=${readmeItalyLecPia.driverA}`))
  await expect(page).toHaveURL(new RegExp(`driverB=${readmeItalyLecPia.driverB}`))
  await expect(picker(page, 'Race')).toContainText('Italian Grand Prix 2024')
  await expect(picker(page, 'Driver A')).toContainText('Charles Leclerc')
  await expect(picker(page, 'Driver B')).toContainText('Oscar Piastri')
  await expect(page.getByRole('heading', { name: 'LEC', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'PIA', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'NOR', exact: true })).toHaveCount(0)
}
