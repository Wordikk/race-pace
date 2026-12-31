import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { events, roster } from './events.mjs'
import { createReader, historical, normalize, periodsFromControl } from './openf1.mjs'
import { synthetic } from './synthetic.mjs'

test('checked-in demo is reproducible and includes all race-specific entries', async () => {
  const file = await readFile(new URL('../../data/races.json', import.meta.url), 'utf8')
  const data = synthetic()
  assert.deepEqual(JSON.parse(file), data)
  assert.equal(data.version, 2)
  const [italy, britain, finale] = data.races
  assert.deepEqual(italy.neutralizations, [])
  assert.deepEqual(britain.neutralizations, [])
  assert.deepEqual(finale.neutralizations, [])
  assert.deepEqual(data.races.find(race => race.id === 'australia-2025').neutralizations, [
    { kind: 'vsc', from: 30, to: 31 }
  ])
  for (const race of data.races.filter(race => race.id !== 'australia-2025')) {
    assert.deepEqual(race.neutralizations, [])
  }
  assert.deepEqual(data.races.map(r => [r.id, r.totalLaps, r.drivers.length]), [
    ['italy-2024', 53, 20],
    ['britain-2024', 52, 20],
    ['abu-dhabi-2024', 58, 20],
    ['australia-2025', 57, 20],
    ['belgium-2026', 44, 22],
    ['sao-paulo-2026', 71, 22]
  ])
  assert.deepEqual(italy.drivers.slice(0, 2).map(d => [d.number, d.pits.length]), [[16, 1], [81, 2]])
  assert.equal(britain.drivers.find(d => d.code === 'GAS').laps.length, 0)
  assert.equal(britain.drivers.find(d => d.code === 'GAS').finishStatus, 'dns')
  assert.equal(britain.drivers.find(d => d.code === 'RUS').finishStatus, 'dnf')
  assert.equal(italy.drivers.find(d => d.code === 'TSU').finishStatus, 'dnf')
  assert.equal(italy.drivers.find(d => d.code === 'MAG').finishStatus, 'dsq')
  assert.equal(italy.drivers.find(d => d.code === 'LEC').finishStatus, 'finished')
  assert.equal(italy.drivers.find(d => d.code === 'PIA').finishStatus, 'finished')
  assert.ok(britain.drivers.some(d => d.code === 'SAR'))
  assert.ok(finale.drivers.some(d => d.code === 'DOO'))
  assert.ok(finale.drivers.some(d => d.code === 'LAW'))
  const melbourne = data.races.find(race => race.id === 'australia-2025')
  assert.equal(melbourne.drivers.find(d => d.code === 'DOO').number, 7)
  assert.equal(melbourne.drivers.find(d => d.code === 'ANT').team, 'Mercedes')
  const spa = data.races.find(race => race.id === 'belgium-2026')
  assert.equal(spa.drivers.find(d => d.code === 'NOR').number, 1)
  assert.equal(spa.drivers.find(d => d.code === 'VER').number, 3)
  assert.equal(spa.drivers.find(d => d.code === 'OCO').team, 'Haas')
  assert.equal(spa.drivers.find(d => d.code === 'LIN').team, 'Racing Bulls')
  const interlagos = data.races.find(race => race.id === 'sao-paulo-2026')
  assert.equal(interlagos.drivers.find(d => d.code === 'CAM').team, 'Haas')
  assert.equal(interlagos.drivers.find(d => d.code === 'OCO'), undefined)
  assert.ok(interlagos.drivers.some(d => d.team === 'Audi' && d.code === 'BOR'))
  assert.ok(interlagos.drivers.some(d => d.team === 'Cadillac' && d.code === 'PER'))
  for (const race of data.races) {
    assert.equal(race.source, 'synthetic')
    assert.equal(new Set(race.drivers.map(d => d.number)).size, race.drivers.length)
    for (const driver of race.drivers) {
      assert.match(driver.color, /^#[0-9a-f]{6}$/i)
      assert.ok(['finished', 'dnf', 'dns', 'dsq'].includes(driver.finishStatus))
      assert.deepEqual(driver.pits.map(p => p.lap + 1), driver.stints.slice(1).map(s => s.from))
      assert.equal(driver.stints.at(-1)?.to ?? 0, driver.laps.length)
      for (const [i, { lap, timeMs }] of driver.laps.entries()) {
        assert.equal(lap, i + 1)
        assert.ok(timeMs === null || Number.isSafeInteger(timeMs) && timeMs > 0)
      }
    }
  }
})

const event = { ...events[0], totalLaps: 3 }
const fixture = () => {
  const tables = { drivers: [], laps: [], pit: [], stints: [], session_result: [] }
  for (const { number, code } of roster(event)) {
    const id = { driver_number: number, session_key: event.key }
    tables.drivers.push({ ...id, name_acronym: code, first_name: 'First', last_name: 'Last', team_name: 'Team', team_colour: 'eeeeee' })
    tables.session_result.push({ ...id, dnf: number !== 16, dns: false, dsq: false })
    if (number === 10) continue
    tables.laps.push({ ...id, lap_number: 1, lap_duration: 80.123 })
    tables.stints.push({ ...id, stint_number: 1, lap_start: 1, lap_end: 1, compound: null })
    if (number !== 16) continue
    tables.pit.push({ ...id, lap_number: 1, lane_duration: 21.3, pit_duration: 22, stop_duration: 2.4 })
    tables.laps.push({ ...id, lap_number: 2, lap_duration: 100, is_pit_out_lap: true }, { ...id, lap_number: 3, lap_duration: null })
    tables.stints.push({ ...id, stint_number: 2, lap_start: 2, lap_end: 2, compound: 'hard' })
  }
  return tables
}

test('normalizes seconds, pit entry, nulls and incomplete runs without padding', () => {
  const tables = fixture()
  tables.session_result.find(row => row.driver_number === 10).dnf = false
  tables.session_result.find(row => row.driver_number === 10).dns = true
  const [first, second] = normalize(event, tables).drivers
  assert.deepEqual(first.pits, [{ lap: 1, laneMs: 21300, stopMs: 2400 }])
  assert.deepEqual(first.laps.map(l => l.timeMs), [80123, 100000, null])
  assert.deepEqual(first.stints.map(s => s.compound), [null, 'HARD'])
  assert.equal(first.finishStatus, 'finished')
  assert.equal(second.laps.length, 1)
  assert.equal(second.finishStatus, 'dnf')
  const dns = normalize(event, tables).drivers.find(driver => driver.number === 10)
  assert.equal(dns.finishStatus, 'dns')
  assert.equal(dns.laps.length, 0)
  delete tables.pit[0].lane_duration
  delete tables.pit[0].stop_duration
  assert.deepEqual(normalize(event, tables).drivers[0].pits, [{ lap: 1, laneMs: 22000, stopMs: null }])
})

test('rejects missing sessions, duplicate records, gaps and inconsistent out-laps', async () => {
  await assert.rejects(historical(async () => []), /session/)
  for (const key of ['drivers', 'laps', 'stints', 'pit', 'session_result']) {
    const tables = fixture()
    tables[key].push(tables[key][0])
    assert.throws(() => normalize(event, tables), /duplicate/)
  }
  const missing = fixture()
  missing.laps.splice(1, 1)
  assert.throws(() => normalize(event, missing), /missing/)
  const mismatch = fixture()
  mismatch.laps[1].is_pit_out_lap = false
  assert.throws(() => normalize(event, mismatch), /out-lap/)
  const flags = fixture()
  flags.session_result[0].dnf = true
  flags.session_result[0].dsq = true
  assert.throws(() => normalize(event, flags), /conflicting/)
})

test('spaces requests, honors Retry-After and fails on client errors', async () => {
  const waits = []
  const responses = [
    new Response(null, { status: 429, headers: { 'Retry-After': '8' } }),
    Response.json([1]),
    new Response(null, { status: 400 })
  ]
  const read = createReader(async () => responses.shift(), ms => waits.push(ms))
  assert.deepEqual(await read('laps'), [1])
  await assert.rejects(read('pit'), /HTTP 400/)
  assert.deepEqual(waits, [8000, 2100])
})

test('accepts an empty race-control table and still rejects empty lap tables', async () => {
  const waits = []
  const responses = [Response.json([]), Response.json([])]
  const read = createReader(async () => responses.shift(), ms => waits.push(ms))
  assert.deepEqual(await read('race_control?session_key=1', { allowEmpty: true }), [])
  await assert.rejects(read('laps'), /empty or invalid/)
})

const control = (date, message, lap, extra = {}) => ({
  date, message, lap_number: lap, category: extra.category ?? 'SafetyCar', scope: extra.scope ?? 'Track', ...extra
})

test('builds neutralization periods from the 2024 SafetyCar dictionary', () => {
  assert.deepEqual(periodsFromControl([
    control('2024-01-01T00:00:02Z', 'VIRTUAL SAFETY CAR DEPLOYED', 2),
    control('2024-01-01T00:00:03Z', 'VIRTUAL SAFETY CAR ENDING', 3),
    control('2024-01-01T00:00:04Z', 'TRACK CLEAR', 3, { category: 'Flag' })
  ], 10), [{ kind: 'vsc', from: 2, to: 3 }])

  assert.deepEqual(periodsFromControl([
    control('2024-01-01T00:00:01Z', 'SAFETY CAR DEPLOYED', 12),
    control('2024-01-01T00:00:02Z', 'SAFETY CAR THROUGH THE PIT LANE', 13),
    control('2024-01-01T00:00:03Z', 'SAFETY CAR IN THIS LAP', 15),
    control('2024-01-01T00:00:04Z', 'TRACK CLEAR', 15, { category: 'Flag' })
  ], 50), [{ kind: 'sc', from: 12, to: 15 }])

  assert.deepEqual(periodsFromControl([
    control('2024-01-01T00:00:01Z', 'VIRTUAL SAFETY CAR DEPLOYED', 22),
    control('2024-01-01T00:00:02Z', 'SAFETY CAR DEPLOYED', 23),
    control('2024-01-01T00:00:03Z', 'SAFETY CAR IN THIS LAP', 26)
  ], 56), [
    { kind: 'vsc', from: 22, to: 22 },
    { kind: 'sc', from: 23, to: 26 }
  ])

  assert.deepEqual(periodsFromControl([
    control('2024-01-01T00:00:01Z', 'VIRTUAL SAFETY CAR DEPLOYED', 40),
    control('2024-01-01T00:00:02Z', 'SAFETY CAR DEPLOYED', 40),
    control('2024-01-01T00:00:03Z', 'SAFETY CAR IN THIS LAP', 42)
  ], 57), [
    { kind: 'vsc', from: 40, to: 40 },
    { kind: 'sc', from: 40, to: 42 }
  ])

  assert.deepEqual(periodsFromControl([
    control('2024-01-01T00:00:01Z', 'VIRTUAL SAFETY CAR DEPLOYED', 58),
    control('2024-01-01T00:00:02Z', 'CHEQUERED FLAG', 58, { category: 'Flag' })
  ], 58), [{ kind: 'vsc', from: 58, to: 58 }])

  assert.deepEqual(periodsFromControl([
    control('2024-01-01T00:00:01Z', 'SAFETY CAR DEPLOYED', 30),
    control('2024-01-01T00:00:02Z', 'RED FLAG', 32, { category: 'Flag', scope: 'Track' }),
    control('2024-01-01T00:00:03Z', 'SESSION ABORTED', 32, { category: 'SessionStatus' })
  ], 71), [{ kind: 'sc', from: 30, to: 32 }])

  assert.deepEqual(periodsFromControl([
    control('2024-01-01T00:00:01Z', 'GREEN LIGHT', 1, { category: 'Flag' })
  ], 53), [])
})

test('rejects SafetyCar messages without a lap or outside the known dictionary', () => {
  assert.throws(() => periodsFromControl([
    control('2024-01-01T00:00:01Z', 'SAFETY CAR DEPLOYED', null)
  ], 10), /lap_number/)
  assert.throws(() => periodsFromControl([
    control('2024-01-01T00:00:01Z', 'SAFETY CAR STANDING BY', 4)
  ], 10), /unknown SafetyCar/)
})
