import { expect, type Download, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const EXPORT_WIDTH = 1200
const EXPORT_HEIGHT = 1400
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export const readPng = (path: string) => {
  const bytes = readFileSync(path)
  expect(bytes.subarray(0, 8).equals(pngSignature)).toBe(true)
  expect(bytes.toString('ascii', 12, 16)).toBe('IHDR')
  return { bytes, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

export const readExportInput = async (page: Page) => {
  const raw = await page.getByRole('button', { name: 'Export image' }).getAttribute('data-export-input')
  expect(raw).toBeTruthy()
  return JSON.parse(raw!) as {
    race: string
    drivers: { code: string; name: string }[]
    range: string
    medians: [string, string]
    lapCounts: string
    strategy: string
    sourceLabel: string
  }
}

export const expectHeaderFits = async (page: Page) => {
  const exportButton = page.getByRole('button', { name: 'Export image' })
  const shareButton = page.getByRole('button', { name: /Share view|Copied/ })
  await expect(exportButton).toBeVisible()
  await expect(shareButton).toBeVisible()
  const viewport = page.viewportSize()!
  for (const button of [exportButton, shareButton]) {
    const box = await button.boundingBox()
    expect(box).toBeTruthy()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(viewport.width + 1)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
}

export const downloadExport = async (page: Page) => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export image' }).click()
  ])
  return download
}

export const expectPngDownload = async (
  page: Page,
  download: Download,
  filename: string
) => {
  expect(download.suggestedFilename()).toBe(filename)
  const path = await download.path()
  expect(path).toBeTruthy()
  const png = readPng(path!)
  expect(png.width).toBe(EXPORT_WIDTH)
  expect(png.height).toBe(EXPORT_HEIGHT)
  const visible = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, image.height - 140, image.width, 140).data
    let amber = 0
    let ink = 0
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
      if (r > 220 && g > 170 && b < 120) amber += 1
      if (r + g + b > 80) ink += 1
    }
    return { amber, ink, width: image.width, height: image.height }
  }, png.bytes.toString('base64'))
  expect(visible.width).toBe(EXPORT_WIDTH)
  expect(visible.height).toBe(EXPORT_HEIGHT)
  expect(visible.ink).toBeGreaterThan(200)
  expect(visible.amber).toBeGreaterThan(40)
  return png
}
