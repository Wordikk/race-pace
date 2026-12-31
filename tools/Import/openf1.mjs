import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { events, roster } from './events.mjs'

const SAFETY_MESSAGES = new Set([
  'SAFETY CAR DEPLOYED',
  'SAFETY CAR IN THIS LAP',
  'SAFETY CAR THROUGH THE PIT LANE',
  'VIRTUAL SAFETY CAR DEPLOYED',
  'VIRTUAL SAFETY CAR ENDING'
])

// All calls in a run are sequential, including retries.
export const createReader = (request = fetch, wait = delay) => {
  let nextDelay = 0
  return async (path, { allowEmpty = false } = {}) => {
    for (let attempt = 0; ; attempt++) {
      if (nextDelay) await wait(nextDelay)
      nextDelay = 2100
      const response = await request(`https://api.openf1.org/v1/${path}`, {
        signal: AbortSignal.timeout(30000)
      })
      if (response.ok) {
        const rows = await response.json()
        assert(Array.isArray(rows) && (allowEmpty || rows.length), `${path}: empty or invalid response`)
        return rows
      }
      if (attempt >= 3 || (response.status !== 429 && response.status < 500)) {
        throw new Error(`${path}: HTTP ${response.status}`)
      }
      const retry = response.headers.get('retry-after')
      const retryMs = Number(retry) * 1000 || Date.parse(retry) - Date.now() || 0
      nextDelay = Math.max(3000 * 2 ** attempt, retryMs)
    }
  }
}

const milliseconds = seconds => {
  if (seconds == null) return null
  const value = Math.round(seconds * 1000)
  assert(Number.isFinite(seconds) && Number.isSafeInteger(value) && value > 0, `Invalid duration ${seconds}`)
  return value
}

const unique = (rows, field, label) => {
  const keys = rows.map(row => row[field])
  assert(keys.every(key => Number.isInteger(key) && key > 0), `${label}: invalid ${field}`)
  assert(new Set(keys).size === rows.length, `${label}: duplicate ${field}`)
  return rows.sort((a, b) => a[field] - b[field])
}

const lapOf = (row, fallback) => (Number.isInteger(row.lap_number) && row.lap_number > 0 ? row.lap_number : fallback)

export const periodsFromControl = (rows, totalLaps, label = 'race') => {
  const messages = [...rows].sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
  let open = null
  const periods = []
  const close = lap => {
    if (!open) return
    assert(Number.isInteger(lap) && lap >= open.from, `${label}: neutralization closed before it started`)
    const to = Math.min(lap, totalLaps)
    assert(open.from >= 1 && open.from <= to && to <= totalLaps, `${label}: neutralization outside 1..${totalLaps}`)
    periods.push({ kind: open.kind, from: open.from, to })
    open = null
  }

  for (const row of messages) {
    const message = row.message
    if (row.category === 'SafetyCar') {
      assert(SAFETY_MESSAGES.has(message), `${label}: unknown SafetyCar message ${message}`)
      assert(Number.isInteger(row.lap_number) && row.lap_number > 0, `${label}: SafetyCar message missing lap_number`)
    }

    if (message === 'VIRTUAL SAFETY CAR DEPLOYED') {
      if (open?.kind === 'sc') close(row.lap_number - 1 >= open.from ? row.lap_number - 1 : row.lap_number)
      if (open?.kind !== 'vsc') open = { kind: 'vsc', from: row.lap_number }
    } else if (message === 'VIRTUAL SAFETY CAR ENDING') {
      if (open?.kind === 'vsc') close(row.lap_number)
    } else if (message === 'SAFETY CAR DEPLOYED') {
      if (open?.kind === 'vsc') {
        close(row.lap_number > open.from ? row.lap_number - 1 : row.lap_number)
      }
      if (open?.kind !== 'sc') open = { kind: 'sc', from: row.lap_number }
    } else if (message === 'SAFETY CAR THROUGH THE PIT LANE') {
      if (!open) open = { kind: 'sc', from: row.lap_number }
    } else if (message === 'SAFETY CAR IN THIS LAP') {
      if (open?.kind === 'sc') close(row.lap_number)
    } else if ((message === 'RED FLAG' && row.scope === 'Track') || message === 'SESSION ABORTED') {
      close(lapOf(row, totalLaps))
    } else if (message === 'CHEQUERED FLAG' || message === 'SESSION FINISHED') {
      close(lapOf(row, totalLaps))
    }
  }
  if (open) close(totalLaps)

  const merged = []
  for (const period of periods) {
    const last = merged.at(-1)
    if (last && last.kind === period.kind && period.from <= last.to + 1) last.to = Math.max(last.to, period.to)
    else merged.push({ ...period })
  }
  return merged
}

export const normalize = ({ key, ...race }, tables) => {
  const participants = roster(race)
  for (const [table, rows] of Object.entries(tables)) {
    if (table === 'race_control') continue
    for (const row of rows) {
      assert(row.session_key === key, `${table}: unexpected session`)
      assert(participants.some(d => d.number === row.driver_number), `${table}: unknown driver ${row.driver_number}`)
    }
  }
  unique(tables.drivers, 'driver_number', race.id)
  unique(tables.session_result, 'driver_number', `${race.id} session_result`)
  const drivers = participants.map(({ number, code }) => {
    const label = `${race.id} #${number}`
    const rows = table => tables[table].filter(row => row.driver_number === number)
    const [driver] = rows('drivers')
    assert(driver?.name_acronym === code, `${label}: missing or mismatched driver`)
    assert([driver.first_name, driver.last_name, driver.team_name].every(value => value?.trim()), `${label}: missing metadata`)
    assert(/^[\da-f]{6}$/i.test(driver.team_colour), `${label}: invalid colour`)

    const rawLaps = unique(rows('laps'), 'lap_number', label)
    const laps = rawLaps.map(({ lap_number: lap, lap_duration }, i) => {
      assert(lap === i + 1 && lap <= race.totalLaps, `${label}: missing or invalid lap before ${lap}`)
      return { lap, timeMs: milliseconds(lap_duration) }
    })
    const stints = unique(rows('stints'), 'stint_number', label).map(row => ({
      from: row.lap_start,
      to: row.lap_end,
      compound: row.compound?.trim().toUpperCase() || null
    }))
    const pits = unique(rows('pit'), 'lap_number', label).map(row => ({
      lap: row.lap_number,
      laneMs: milliseconds(row.lane_duration ?? row.pit_duration),
      stopMs: milliseconds(row.stop_duration)
    }))
    const [result] = rows('session_result')
    assert(result, `${label}: missing session result`)
    const flags = ['dnf', 'dns', 'dsq'].filter(flag => result[flag] === true)
    assert(flags.length <= 1, `${label}: conflicting finish flags`)
    assert(['dnf', 'dns', 'dsq'].every(flag => result[flag] === true || result[flag] === false), `${label}: invalid finish flags`)
    const status = result.dsq ? 'dsq' : result.dns ? 'dns' : result.dnf ? 'dnf' : 'finished'
    if (status === 'dns' && !laps.length && !stints.length && !pits.length) {
      return {
        number, code, name: `${driver.first_name} ${driver.last_name}`,
        team: driver.team_name, color: `#${driver.team_colour}`, finishStatus: status, laps, stints, pits
      }
    }
    assert(laps.length && stints.length, `${label}: missing laps or stints`)
    let last = 0
    for (const { from, to } of stints) {
      assert(from === last + 1 && Number.isInteger(to) && to >= from && to <= laps.length, `${label}: invalid stint range`)
      last = to
    }
    // Retirements may include a final untimed lap beyond the last completed stint.
    assert(last === laps.length || (last === laps.length - 1 && laps.at(-1).timeMs === null), `${label}: missing final stint`)
    const entries = pits.map(p => p.lap)
    assert.deepEqual(entries, stints.slice(1).map(s => s.from - 1), `${label}: pit/stint mismatch`)
    assert.deepEqual(entries, rawLaps.filter(l => l.is_pit_out_lap).map(l => l.lap_number - 1), `${label}: pit/out-lap mismatch`)
    return {
      number, code, name: `${driver.first_name} ${driver.last_name}`,
      team: driver.team_name, color: `#${driver.team_colour}`, finishStatus: status, laps, stints, pits
    }
  })
  assert(drivers.some(d => d.laps.length === race.totalLaps), `${race.id}: incomplete race`)
  const raceControl = tables.race_control ?? []
  for (const row of raceControl) {
    assert(row.session_key === key, `race_control: unexpected session`)
  }
  return {
    ...race,
    source: 'openf1',
    drivers,
    neutralizations: periodsFromControl(raceControl, race.totalLaps, race.id)
  }
}

export const historical = async (read = createReader()) => {
  const sessions = await read('sessions?year=2024&session_name=Race')
  const races = []
  for (const event of events) {
    const matches = sessions.filter(s => s.session_key === event.key)
    assert(matches.length === 1 && matches[0].year === event.year && matches[0].session_name === 'Race',
      `${event.id}: missing, duplicate or incorrect session`)
    const tables = {}
    for (const table of ['drivers', 'laps', 'stints', 'pit', 'session_result']) {
      tables[table] = await read(`${table}?session_key=${event.key}`)
    }
    tables.race_control = await read(`race_control?session_key=${event.key}`, { allowEmpty: true })
    races.push(normalize(event, tables))
  }
  return { version: 2, races }
}
