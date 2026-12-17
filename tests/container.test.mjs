import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'

const origin = process.env.API_ORIGIN ?? 'http://127.0.0.1:15050'
const dashboard = 'https://race.mateuszkropidlowski.dev'

test('container serves the same synthetic race and comparison as the web preview', async () => {
  const demo = JSON.parse(await readFile(new URL('../src/Web/public/demo.json', import.meta.url), 'utf8'))
  for (let attempt = 0; attempt < 30; attempt++) {
    const health = await fetch(`${origin}/health`, { signal: AbortSignal.timeout(1000) }).catch(() => null)
    if (health?.ok) break
    if (attempt === 29) assert.fail('Container did not become healthy')
    await delay(500)
  }

  const get = async path => {
    const response = await fetch(`${origin}${path}`, { headers: { Origin: dashboard } })
    assert.equal(response.status, 200, path)
    assert.equal(response.headers.get('access-control-allow-origin'), dashboard)
    return response.json()
  }
  const races = await get('/api/races')
  assert.deepEqual(races, demo.races)
  assert.equal(races.length, 6)
  for (const race of races) {
    assert.equal(race.source, 'synthetic')
    const drivers = await get(`/api/races/${race.id}/drivers`)
    assert.equal(new Set(drivers.map(driver => driver.number)).size, race.year === 2026 ? 22 : 20)
    if (race.id === 'italy-2024') assert.deepEqual(drivers, demo.drivers)
  }
  const result = await get('/api/races/italy-2024/compare?driverA=16&driverB=81')
  assert.deepEqual(result, demo.comparison)
})
