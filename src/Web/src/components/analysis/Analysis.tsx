import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { neutralizationLabel, time, type Comparison } from '../../data'
import { Compound } from '../tyres/Compound'
import { LapTable } from './LapTable'
import { Plot } from './Plot'
import { Strategy } from './Strategy'
import { compoundAt } from '../tyres/tyres'

export const Analysis = ({
  value,
  fullRace,
  fullRaceFailed,
  onSelectStint
}: {
  value: Comparison
  fullRace?: Comparison
  fullRaceFailed?: boolean
  onSelectStint: (from: number, to: number) => void
}) => {
  const { driverA, driverB, from, to } = value
  const [lap, select] = useState(() => driverA.laps.find((item) => item.included)?.lap ?? from)
  const cursor = { value, lap, select }
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm sm:gap-6">
        <div className="flex items-center rounded-lg border border-edge bg-ink">
          <button
            className="p-2 disabled:text-zinc-600"
            aria-label="Previous lap"
            disabled={lap === from}
            onClick={() => select(lap - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span className="w-14 text-center font-bold text-lime">Lap {lap}</span>
          <button
            className="p-2 disabled:text-zinc-600"
            aria-label="Next lap"
            disabled={lap === to}
            onClick={() => select(lap + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <span className="min-w-28 text-xs text-muted">
          {[
            !driverA.laps[lap - from].included && 'Excluded',
            neutralizationLabel(driverA.laps[lap - from].neutralized)
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <div className="flex w-full flex-wrap gap-4 md:w-auto md:gap-6" aria-live="polite">
          {[driverA, driverB].map((driver, index) => {
            const compound = compoundAt(driver, lap)
            return (
              <span key={driver.number} className="flex flex-wrap items-center gap-2">
                <span
                  aria-hidden
                  className={`w-5 border-t-[3px] ${index ? 'border-dashed' : ''}`}
                  style={{ borderColor: driver.color }}
                />
                <b>{driver.code}</b>
                <span className="text-xs text-muted">{index ? 'dashed' : 'solid'}</span>
                {time(driver.laps[lap - from].timeMs)}
                <Compound name={compound} label={compound.toLowerCase()} className="text-xs capitalize" />
              </span>
            )
          })}
        </div>
      </div>
      <Plot {...cursor} />
      <p className="text-xs leading-5 text-muted" id="method">
        Only laps timed for both drivers count toward the chart and medians. The Clean laps filter also
        excludes lap 1, both drivers’ pit entry and exit laps, and safety-car and virtual-safety-car laps.
        Those neutralized laps stay marked on the chart. A missing time still drops that lap even when a
        driver did not finish or was disqualified. Delta compares median times, not race position.
        Neutralization uses the race-control lap number, not each driver’s lap start.
      </p>
      <Strategy {...cursor} fullRace={fullRace} fullRaceFailed={fullRaceFailed} onSelectStint={onSelectStint} />
      <div className="mt-4">
        <LapTable {...cursor} />
      </div>
    </>
  )
}
