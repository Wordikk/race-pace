import { mkdir, writeFile } from 'node:fs/promises'
import { historical } from './openf1.mjs'
import { synthetic } from './synthetic.mjs'

const mode = process.argv[2]
if (!['synthetic', 'openf1'].includes(mode)) {
  throw new Error('Usage: node tools/Import/index.mjs synthetic|openf1')
}
const real = mode === 'openf1'
const data = real ? await historical() : synthetic()
for (const race of data.races) {
  const laps = race.drivers.flatMap(d => d.laps)
  const pits = race.drivers.flatMap(d => d.pits)
  const stints = race.drivers.flatMap(d => d.stints)
  console.log(race.id, {
    drivers: race.drivers.length, laps: laps.length, stints: stints.length, pits: pits.length,
    shortRuns: race.drivers.filter(d => d.laps.length < race.totalLaps).map(d => `${d.code}:${d.laps.length}`),
    finish: race.drivers.filter(d => d.finishStatus !== 'finished').map(d => `${d.code}:${d.finishStatus}`),
    missingTimes: laps.filter(l => l.timeMs === null).length,
    missingCompounds: stints.filter(s => s.compound === null).length,
    missingLane: pits.filter(p => p.laneMs === null).length,
    missingStop: pits.filter(p => p.stopMs === null).length,
    neutralizations: race.neutralizations
  })
}
const dir = new URL(real ? '../../data/local/' : '../../data/', import.meta.url)
await mkdir(dir, { recursive: true })
await writeFile(new URL('races.json', dir), `${JSON.stringify(data)}\n`)
console.log(`Wrote ${mode} data to ${dir.pathname}races.json`)
