import { time, type Comparison, type Series } from '../../data'
import { ClickableRow } from '../layout/ClickableRow'
import { Compound } from '../tyres/Compound'
import {
  formatLapTimeChange,
  lapRangeLabel,
  lapTimeChangeMs,
  medianMs,
  stintIncludedLaps
} from './stints'

const StintRows = ({
  driver,
  stats,
  from,
  to,
  onSelect
}: {
  driver: Series
  stats?: Series
  from: number
  to: number
  onSelect: (from: number, to: number) => void
}) => {
  if (!driver.stints.length)
    return (
      <p className="px-3 py-3 text-sm text-muted">
        {driver.finishStatus === 'dns' ? 'No stints · Did not start' : 'No stints'}
      </p>
    )
  return (
    <table className="w-full text-left text-xs sm:text-sm">
      <caption className="sr-only">
        {driver.code} stints: compound, laps, median of included laps and lap-time change
      </caption>
      <thead className="text-muted">
        <tr>
          {['Compound', 'Laps', 'Median', 'Lap-time change'].map((name) => (
            <th className="px-2 py-2 font-medium sm:px-3" scope="col" key={name}>
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {driver.stints.map((stint) => {
          const name = stint.compound || 'Unknown'
          const included = stats ? stintIncludedLaps(stats, stint) : []
          const median = stats ? medianMs(included.map((lap) => lap.timeMs)) : null
          const change = stats ? lapTimeChangeMs(included) : null
          const selected = from === stint.from && to === stint.to
          const choose = () => onSelect(stint.from, stint.to)
          return (
            <ClickableRow key={stint.from} selected={selected} onActivate={choose}>
              <td className="px-2 py-2 sm:px-3">
                <Compound
                  name={name}
                  label={name === 'Unknown' ? 'Unknown' : name.toLowerCase()}
                  className="capitalize"
                />
              </td>
              <td className="px-2 py-2 sm:px-3">
                <button
                  className="text-lime underline"
                  aria-pressed={selected}
                  onClick={(event) => {
                    event.stopPropagation()
                    choose()
                  }}
                >
                  {lapRangeLabel(stint.from, stint.to)} {driver.code}
                </button>
              </td>
              <td className="px-2 py-2 sm:px-3">{stats ? time(median) : '—'}</td>
              <td className="px-2 py-2 sm:px-3">{change === null ? '—' : formatLapTimeChange(change)}</td>
            </ClickableRow>
          )
        })}
      </tbody>
    </table>
  )
}

export const StintTable = ({
  value,
  fullRace,
  failed,
  onSelect
}: {
  value: Comparison
  fullRace?: Comparison
  failed?: boolean
  onSelect: (from: number, to: number) => void
}) => {
  const statsFor = (driver: Series) => {
    if (!fullRace) return undefined
    if (fullRace.driverA.number === driver.number) return fullRace.driverA
    if (fullRace.driverB.number === driver.number) return fullRace.driverB
    return undefined
  }
  const choose = (from: number, to: number) => {
    if (value.from === from && value.to === to) onSelect(1, value.race.totalLaps)
    else onSelect(from, to)
  }
  return (
    <section className="mt-5" aria-label="Stint analysis">
      <h2 className="heading">Stint analysis</h2>
      <p className="mt-2 text-xs leading-5 text-muted">
        Each stint lists the compound, lap range, median of included laps and the linear lap-time change in
        milliseconds per lap when at least three included laps remain. Those figures use the full race with the
        current Clean laps setting, so they stay the same when the From–To range is cut. Choose a stint to set
        that range. Choose the selected stint again to restore the full race.
      </p>
      {failed && (
        <p role="status" className="mt-2 text-xs text-muted">
          Stint stats unavailable.
        </p>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {[value.driverA, value.driverB].map((driver) => (
          <div key={driver.number} className="min-w-0 overflow-hidden rounded-lg bg-ink/60">
            <h3 className="px-3 pt-3 text-sm font-semibold">{driver.code} · Stints</h3>
            <StintRows
              driver={driver}
              stats={statsFor(driver)}
              from={value.from}
              to={value.to}
              onSelect={choose}
            />
          </div>
        ))}
      </div>
    </section>
  )
}
