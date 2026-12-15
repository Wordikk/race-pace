import { type Page } from '@playwright/test'

export const picker = (page: Page, name: string) =>
  page.getByRole('combobox', { name: new RegExp(`^${name}\\b`) })

export const choose = async (page: Page, name: string, option: string) => {
  await picker(page, name).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}
