#!/usr/bin/env node
import { createRequire } from 'node:module'
import { createServer } from 'node:net'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const repo = process.env.RACEPACE_REPO
const socketPath = process.env.RACEPACE_BROWSER_SOCKET
const endpointFile = process.env.RACEPACE_BROWSER_READY
if (!repo || !socketPath || !endpointFile) {
  console.error('browser-host needs RACEPACE_REPO, RACEPACE_BROWSER_SOCKET, RACEPACE_BROWSER_READY')
  process.exit(1)
}

const require = createRequire(join(repo, 'src/Web/package.json'))
const { chromium } = require('playwright')

const browser = await chromium.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
})
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  permissions: ['clipboard-read', 'clipboard-write']
})
const page = await context.newPage()
const consoleErrors = []
page.on('pageerror', (error) => consoleErrors.push(error.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
})

const locator = (msg) => {
  if (msg.role) {
    const options = {}
    if (msg.name) options.name = msg.exact ? msg.name : new RegExp(msg.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    if (msg.exact && msg.name) options.name = msg.name
    return page.getByRole(msg.role, options)
  }
  if (msg.label) return page.getByLabel(msg.label, { exact: Boolean(msg.exact) })
  if (msg.text) return page.getByText(msg.text, { exact: Boolean(msg.exact) })
  throw new Error('Need role, label, or text')
}

const handle = async (msg) => {
  switch (msg.cmd) {
    case 'viewport':
      await page.setViewportSize({ width: Number(msg.width), height: Number(msg.height) })
      return { ok: true }
    case 'goto':
      await page.goto(msg.url, { waitUntil: 'domcontentloaded', timeout: 120000 })
      return { ok: true, url: page.url() }
    case 'click':
      await locator(msg).first().click({ timeout: 30000 })
      return { ok: true }
    case 'fill':
      await locator(msg).first().fill(String(msg.value ?? ''), { timeout: 30000 })
      return { ok: true }
    case 'press':
      if (msg.role || msg.label || msg.text) await locator(msg).first().press(msg.key)
      else await page.keyboard.press(msg.key)
      return { ok: true }
    case 'waitText':
      await page.getByText(msg.text, { exact: Boolean(msg.exact) }).first().waitFor({ timeout: Number(msg.timeout) || 90000 })
      return { ok: true }
    case 'waitGone':
      await page.getByText(msg.text).first().waitFor({ state: 'hidden', timeout: Number(msg.timeout) || 90000 }).catch(async () => {
        const count = await page.getByText(msg.text).count()
        if (count !== 0) throw new Error(`still visible: ${msg.text}`)
      })
      return { ok: true }
    case 'text':
      return { ok: true, text: await page.locator('body').innerText() }
    case 'count':
      return { ok: true, count: await locator(msg).count() }
    case 'screenshot':
      mkdirSync(dirname(msg.path), { recursive: true })
      await page.screenshot({ path: msg.path, fullPage: msg.fullPage !== false })
      return { ok: true, path: msg.path }
    case 'snapshot': {
      mkdirSync(dirname(msg.path), { recursive: true })
      const aria = await page.locator('body').ariaSnapshot()
      writeFileSync(msg.path, aria)
      return { ok: true, path: msg.path }
    }
    case 'errors':
      return { ok: true, errors: [...consoleErrors] }
    case 'clearErrors':
      consoleErrors.length = 0
      return { ok: true }
    case 'url':
      return { ok: true, url: page.url() }
    case 'comboboxLabel': {
      const name = String(msg.name || '')
      const box = page.getByRole('combobox', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`) })
      const label = await box.first().getAttribute('aria-label')
      return { ok: true, label }
    }
    case 'clipboard':
      return { ok: true, text: await page.evaluate(() => navigator.clipboard.readText()) }
    case 'inputValue':
      return { ok: true, value: await locator(msg).first().inputValue() }
    case 'rootEmpty': {
      const html = await page.locator('#root').innerHTML()
      return { ok: true, empty: html.trim().length === 0 }
    }
    case 'scroll':
      await locator(msg).first().scrollIntoViewIfNeeded()
      return { ok: true }
    case 'revealLapTable': {
      await page.locator('[aria-label="Lap times"]').evaluate((region) => {
        let node = region
        while (node) {
          node.style.overflow = 'visible'
          node.style.maxHeight = 'none'
          node = node.parentElement
        }
        region.scrollTop = 0
        region.scrollLeft = 0
      })
      await page.getByRole('button', { name: msg.name || 'Lap 30', exact: true }).scrollIntoViewIfNeeded()
      return { ok: true }
    }
    case 'close':
      await browser.close()
      process.exit(0)
    default:
      throw new Error(`unknown cmd ${msg.cmd}`)
  }
}

mkdirSync(dirname(socketPath), { recursive: true })
const server = createServer((socket) => {
  let buffer = ''
  socket.on('data', async (chunk) => {
    buffer += chunk.toString('utf8')
    const idx = buffer.indexOf('\n')
    if (idx < 0) return
    const line = buffer.slice(0, idx)
    buffer = buffer.slice(idx + 1)
    try {
      const result = await handle(JSON.parse(line))
      socket.end(`${JSON.stringify(result)}\n`)
    } catch (error) {
      socket.end(`${JSON.stringify({ ok: false, error: String(error?.message || error) })}\n`)
    }
  })
})

await new Promise((resolve) => server.listen(socketPath, resolve))
writeFileSync(endpointFile, 'ready\n')
writeFileSync(join(dirname(endpointFile), 'browser-host.pid'), `${process.pid}\n`)

const shutdown = async () => {
  try { await browser.close() } catch {}
  process.exit(0)
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
