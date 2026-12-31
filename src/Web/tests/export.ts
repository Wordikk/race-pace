import { expect, type Download, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const EXPORT_WIDTH = 1200
const EXPORT_PAD = 36
const EXPORT_MAX_HEIGHT = 1200
const EXPORT_MIN_HEIGHT = 900
const EMPTY_BAND_LIMIT = 80
const BOTTOM_MARGIN_MIN = 30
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
  expect(png.height).toBeGreaterThanOrEqual(EXPORT_MIN_HEIGHT)
  expect(png.height).toBeLessThan(EXPORT_MAX_HEIGHT)
  const visible = await page.evaluate(
    async ({ base64, emptyLimit, pad, bottomMin }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${base64}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      const pixels = context.getImageData(0, 0, image.width, image.height).data
      const rowInk = (y: number, minX = 72, maxX = image.width - 72) => {
        let bright = 0
        for (let x = minX; x < maxX; x += 2) {
          const i = (y * image.width + x) * 4
          if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 90) bright += 1
        }
        return bright
      }
      const isEmpty = (y: number) => rowInk(y) < 8
      let streak = 0
      let maxEmpty = 0
      for (let y = 80; y < image.height - 40; y += 1) {
        if (isEmpty(y)) {
          streak += 1
          maxEmpty = Math.max(maxEmpty, streak)
        } else streak = 0
      }
      // Bottom frame stroke sits near height - pad; pick the densest edge-colored row there.
      let frameY = image.height - pad
      let best = 0
      for (let y = image.height - pad - 4; y <= image.height - pad + 4; y += 1) {
        if (y < 0 || y >= image.height) continue
        let edge = 0
        for (let x = pad; x < image.width - pad; x += 3) {
          const i = (y * image.width + x) * 4
          const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
          if (r > 40 && r < 70 && g > 45 && g < 80 && b > 50 && b < 90) edge += 1
        }
        if (edge > best) {
          best = edge
          frameY = y
        }
      }
      // Only count content above the frame so the stroke itself is not treated as text.
      let lastTextY = -1
      for (let y = frameY - 2; y >= 0; y -= 1) {
        if (rowInk(y, pad + 8, image.width - pad - 8) >= 8) {
          lastTextY = y
          break
        }
      }
      let amber = 0
      let ink = 0
      for (let i = 0; i < pixels.length; i += 4) {
        const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
        // Synthetic label is drawn as #fcd34d; allow antialiased neighbors.
        if (r > 180 && g > 140 && b < 160 && r - b > 30 && g - b > 20) amber += 1
        if (r + g + b > 80) ink += 1
      }
      return {
        amber,
        ink,
        width: image.width,
        height: image.height,
        maxEmpty,
        emptyLimit,
        lastTextY,
        frameY,
        bottomMargin: frameY - lastTextY,
        bottomMin
      }
    },
    {
      base64: png.bytes.toString('base64'),
      emptyLimit: EMPTY_BAND_LIMIT,
      pad: EXPORT_PAD,
      bottomMin: BOTTOM_MARGIN_MIN
    }
  )
  expect(visible.width).toBe(EXPORT_WIDTH)
  expect(visible.height).toBe(png.height)
  expect(visible.height).toBeLessThan(EXPORT_MAX_HEIGHT)
  expect(visible.maxEmpty).toBeLessThanOrEqual(EMPTY_BAND_LIMIT)
  expect(visible.ink).toBeGreaterThan(200)
  expect(visible.amber).toBeGreaterThan(10)
  expect(visible.lastTextY).toBeGreaterThan(0)
  expect(visible.lastTextY).toBeLessThan(visible.frameY)
  expect(visible.bottomMargin).toBeGreaterThanOrEqual(BOTTOM_MARGIN_MIN)
  expect(visible.frameY).toBeLessThan(png.height)
  return { ...png, ...visible }
}
