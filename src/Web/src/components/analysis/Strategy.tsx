import { seconds, type Series } from '../../data'
import { Compound } from '../tyres/Compound'
import { lapPosition, type Cursor } from './cursor'
import { NeutralizationBands } from './NeutralizationBands'
import { Scrubber } from './Scrubber'
import { tyreColors } from '../tyres/tyres'

const pitTime = (pit: Series['pits'][number]) =>
  [
    pit.laneMs !== null && `Lane ${seconds(pit.laneMs)}`,
    pit.stopMs !== null && `Stationary ${seconds(pit.stopMs)}`
  ]
    .filter(Boolean)
    .join(' · ') || 'Time unavailable'

export const Strategy = ({ value, lap, select }: Cursor) => {
  const { from, to, driverA, driverB } = value
  const drivers = [driverA, driverB]
  const width = 100 / (to - from + 1)
  const visible = (series: Series) => series.stints.filter((stint) => stint.to >= from && stint.from <= to)
  const compounds = new Set(
    drivers.flatMap((driver) => visible(driver).map((stint) => stint.compound || 'Unknown'))
  )
  return (
    <section className="mt-5 border-t border-edge pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="heading">Tyre strategy</h2>
        <div className="flex flex-wrap gap-4 text-xs text-muted">
          {[...compounds].map((name) => (
            <Compound key={name} name={name} label={name.toLowerCase()} className="text-xs capitalize" />
          ))}
          <span>◆ Pit entry</span>
        </div>
      </div>
      <div className="relative mt-5 mr-2 ml-16">
        <NeutralizationBands value={value} />
        <div className="relative grid gap-3">
          {drivers.map((driver) => (
            <div key={driver.number} className="relative h-8 rounded bg-ink">
              <span className="absolute top-1 -left-16 text-sm font-bold">{driver.code}</span>
              {visible(driver).map((stint) => {
                const start = Math.max(stint.from, from)
                const length = Math.min(stint.to, to) - start + 1
                const name = stint.compound || 'Unknown'
                return (
                  <div
                    key={start}
                    className="absolute grid h-full place-items-center overflow-hidden rounded-sm border-x border-panel text-xs font-bold text-ink"
                    style={{
                      background: tyreColors[name] ?? '#99a1af',
                      left: `${(start - from) * width}%`,
                      width: `${length * width}%`
                    }}
                  >
                    {length * width >= 8 && (
                      <span>
                        {name === 'Unknown' ? '?' : name[0]}
                        {length * width > 16 && (
                          <span className="hidden sm:inline">
                            {' '}
                            · {length} {length === 1 ? 'lap' : 'laps'}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                )
              })}
              {driver.pits
                .filter((pit) => pit.lap >= from && pit.lap <= to)
                .map((pit) => (
                  <span
                    key={pit.lap}
                    className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-white bg-ink"
                    style={{ left: `${lapPosition(pit.lap, value)}%` }}
                  />
                ))}
            </div>
          ))}
          <Scrubber value={value} lap={lap} select={select} label="Tyre strategy cursor" />
        </div>
      </div>
      <div className="mt-5 grid gap-3 text-xs sm:grid-cols-2">
        {drivers.map((driver) => {
          const pits = driver.pits.filter((pit) => pit.lap >= from && pit.lap <= to)
          return (
            <div key={driver.number} className="rounded-lg bg-ink/60 p-3">
              <h3 className="mb-1 font-semibold">{driver.code} · Pit stops</h3>
              {!pits.length && <p className="py-2 text-muted">No stops in range</p>}
              {pits.map((pit) => (
                <button
                  key={pit.lap}
                  className="flex w-full flex-wrap justify-between gap-2 py-2 text-muted hover:text-lime"
                  onClick={() => select(pit.lap)}
                >
                  <span className="font-semibold text-lime underline">Lap {pit.lap}</span>
                  {pitTime(pit)}
                </button>
              ))}
            </div>
          )
        })}
      </div>
    </section>
  )
}
