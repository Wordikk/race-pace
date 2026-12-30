import { catalog, roster } from './events.mjs'

// Invented pace, distances, strategies and finish statuses. Short runs exercise retirement handling.
const scenarios = {
  'italy-2024': { pace: 84200, shortRuns: { 22: 9 }, statuses: { 20: 'dsq' } },
  'britain-2024': { pace: 90600, shortRuns: { 10: 0, 63: 32 } },
  'abu-dhabi-2024': { pace: 89400, shortRuns: { 11: 1, 30: 54, 43: 24, 77: 29 } },
  'australia-2025': { pace: 81200, shortRuns: { 18: 44 } },
  'belgium-2026': { pace: 106800, shortRuns: { 23: 18 } },
  'sao-paulo-2026': { pace: 73200, shortRuns: { 77: 40 } }
}

const finishStatus = (event, number, distance) => {
  const assigned = scenarios[event.id].statuses?.[number]
  if (assigned) return assigned
  if (distance === 0) return 'dns'
  if (distance < event.totalLaps) return 'dnf'
  return 'finished'
}

const simulate = (event, driver, index) => {
  const { pace, shortRuns } = scenarios[event.id]
  const { number } = driver
  const distance = shortRuns[number] ?? event.totalLaps
  const wet = event.id === 'britain-2024'
  const stops = wet ? [24 + number % 4, 38 + index % 4]
    : index % 2 ? [13 + number % 6, 33 + index % 5] : [18 + number % 10]
  const compounds = wet ? ['MEDIUM', 'INTERMEDIATE', 'SOFT'] : ['MEDIUM', 'HARD', 'HARD']
  const pits = stops.filter(lap => lap < distance).map(lap => ({
    lap,
    laneMs: 21000 + (lap * number * 13) % 3200,
    stopMs: event.id === 'abu-dhabi-2024' || event.year >= 2025 ? 2100 + (lap * number) % 800 : null
  }))
  const stints = distance ? [...pits.map(pit => pit.lap), distance].map((to, i) => ({
    from: i ? pits[i - 1].lap + 1 : 1,
    to,
    compound: event.year === 2024 && number === 77 && i === 0 ? null : compounds[i]
  })) : []

  let seed = (event.key ?? event.seed) * number
  const laps = stints.flatMap(({ from, to, compound }) =>
    Array.from({ length: to - from + 1 }, (_, offset) => {
      const lap = from + offset
      seed = seed * 16807 % 2147483647
      const pitLoss = lap === to && to < distance ? 4600 : lap === from ? (lap === 1 ? 5800 : 15600) : 0
      const weather = compound === 'INTERMEDIATE' ? 12100 : 0
      const base = pace + index * 93 - lap * 57 + offset * 78
      const vsc = event.id === 'australia-2025' && (lap === 30 || lap === 31) ? 12000 + seed % 6001 : 0
      const timeMs = base + weather + pitLoss + seed % 851 - 425 + vsc
      return { lap, timeMs: event.year === 2024 && number === 24 && lap === 7 ? null : timeMs }
    })
  )
  return { ...driver, finishStatus: finishStatus(event, number, distance), laps, stints, pits }
}

export const synthetic = () => ({
  version: 2,
  races: catalog.map(({ key, seed, ...race }) => ({
    ...race,
    source: 'synthetic',
    neutralizations: race.id === 'australia-2025' ? [{ kind: 'vsc', from: 30, to: 31 }] : [],
    drivers: roster(race).map((driver, index) => simulate({ ...race, key, seed }, driver, index))
  }))
})
