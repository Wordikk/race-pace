import { seconds, type Comparison, type Series } from '../../data'
import { Compound } from '../tyres/Compound'
import { StintBar } from '../tyres/StintBar'
import { lapPosition, type Cursor } from './cursor'
import { NeutralizationBands } from './NeutralizationBands'
import { Scrubber } from './Scrubber'
import { StintTable } from './StintTable'

const pitTime = (pit: Series['pits'][number]) =>
  [
    pit.laneMs !== null && `Lane ${seconds(pit.laneMs)}`,
    pit.stopMs !== null && `Stationary ${seconds(pit.stopMs)}`
  ]
    .filter(Boolean)
    .join(' · ') || 'Time unavailable'

export const Strategy = ({
  value,
  lap,
  select,
  fullRace,
  fullRaceFailed,
  onSelectStint
}: Cursor & {
  fullRace?: Comparison
  fullRaceFailed?: boolean
  onSelectStint: (from: number, to: number) => void
}) => {
  const { from, to, driverA, driverB } = value
  const drivers = [driverA, driverB]
  const visible = (series: Series) => series.stints.filter((stint) => stint.to >= from && stint.from <= to)
  const compounds = new Set(
    drivers.flatMap((driver) => driver.stints.map((stint) => stint.compound || 'Unknown'))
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
              {visible(driver).map((stint) => (
                <StintBar key={stint.from} stint={stint} from={from} to={to} />
              ))}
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
      <StintTable value={value} fullRace={fullRace} failed={fullRaceFailed} onSelect={onSelectStint} />
      <div className="mt-5 grid gap-3 text-xs sm:grid-cols-2">
        {drivers.map((driver) => {
          const pits = driver.pits.filter((pit) => pit.lap >= from && pit.lap <= to)
          return (
            <div key={driver.number} className="rounded-lg bg-ink/60 p-3">
              <h3 className="mb-1 font-semibold">{driver.code} · Pit stops</h3>
              <div className="relative">
                {!pits.length && (
                  <p className={`py-2 text-muted ${driver.pits.length ? 'absolute inset-x-0 top-0' : ''}`}>
                    No stops in range
                  </p>
                )}
                {driver.pits.map((pit) => {
                  const inRange = pit.lap >= from && pit.lap <= to
                  return (
                    <button
                      key={pit.lap}
                      className={`flex w-full flex-wrap justify-between gap-2 py-2 text-muted hover:text-lime ${inRange ? '' : 'invisible'}`}
                      disabled={!inRange}
                      aria-hidden={!inRange}
                      tabIndex={inRange ? 0 : -1}
                      onClick={() => select(pit.lap)}
                    >
                      <span className="font-semibold text-lime underline">Lap {pit.lap}</span>
                      {pitTime(pit)}
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
