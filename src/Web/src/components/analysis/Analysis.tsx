import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { neutralizationLabel, time, type Comparison } from '../../data'
import { FinishStatus } from '../classification/FinishStatus'
import { Compound } from '../tyres/Compound'
import { ChartToggle } from './ChartToggle'
import { GapPlot } from './GapPlot'
import { gapTrace, signedSeconds, type Chart } from './gap'
import { LapTable } from './LapTable'
import { Plot } from './Plot'
import { Strategy } from './Strategy'
import { compoundAt } from '../tyres/tyres'

export const Analysis = ({
  value,
  fullRace,
  fullRaceFailed,
  onSelectStint,
  chart,
  gapSource,
  gapFrom,
  gapTo,
  onChart
}: {
  value: Comparison
  fullRace?: Comparison
  fullRaceFailed?: boolean
  onSelectStint: (from: number, to: number) => void
  chart: Chart
  gapSource?: Comparison
  gapFrom?: number
  gapTo?: number
  onChart: (chart: Chart) => void
}) => {
  const { driverA, driverB, from, to } = value
  const startLap = driverA.laps.find((item) => item.included)?.lap ?? from
  const rangeKey = `${from}:${to}:${value.filtered}`
  const [lap, select] = useState(startLap)
  const [seenRange, setSeenRange] = useState(rangeKey)
  const shownLap = seenRange === rangeKey ? lap : startLap
  if (seenRange !== rangeKey) {
    setSeenRange(rangeKey)
    select(startLap)
  }
  const cursor = { value, lap: shownLap, select }
  const chartFrom = gapFrom ?? from
  const chartTo = gapTo ?? to
  const gapValue = chartFrom === from && chartTo === to ? value : { ...value, from: chartFrom, to: chartTo }
  const gap = chart === 'gap' && gapSource ? gapTrace(gapSource.driverA, gapSource.driverB, chartFrom, chartTo) : undefined
  const gapAtLap = gap?.points.find((point) => point.lap === shownLap)?.gapMs
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <ChartToggle chart={chart} onChange={onChart} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm sm:gap-6">
        <div className="flex items-center rounded-lg border border-edge bg-ink">
          <button
            className="p-2 disabled:text-zinc-600"
            aria-label="Previous lap"
            disabled={shownLap === from}
            onClick={() => select(shownLap - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span className="w-14 text-center font-bold text-lime">Lap {shownLap}</span>
          <button
            className="p-2 disabled:text-zinc-600"
            aria-label="Next lap"
            disabled={shownLap === to}
            onClick={() => select(shownLap + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <span className="min-w-28 text-xs text-muted">
          {[
            !driverA.laps[shownLap - from].included && 'Excluded',
            neutralizationLabel(driverA.laps[shownLap - from].neutralized)
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
        <div className="flex w-full flex-wrap gap-4 md:w-auto md:gap-6" aria-live="polite">
          {chart === 'gap' ? (
            <span>
              Gap {gapAtLap === undefined ? '—' : signedSeconds(gapAtLap)}
              <span className="ml-2 text-xs text-muted">
                {driverA.code} minus {driverB.code} from lap 1
              </span>
            </span>
          ) : (
            [driverA, driverB].map((driver, index) => {
              const compound = compoundAt(driver, shownLap)
              return (
                <span key={driver.number} className="flex flex-wrap items-center gap-2">
                  <span
                    aria-hidden
                    className={`w-5 border-t-[3px] ${index ? 'border-dashed' : ''}`}
                    style={{ borderColor: driver.color }}
                  />
                  <b>{driver.code}</b>
                  <FinishStatus status={driver.finishStatus} />
                  <span className="text-xs text-muted">{index ? 'dashed' : 'solid'}</span>
                  {time(driver.laps[shownLap - from].timeMs)}
                  <Compound name={compound} label={compound.toLowerCase()} className="text-xs capitalize" />
                </span>
              )
            })
          )}
        </div>
      </div>
      {chart === 'gap' ? (
        gapSource ? (
          <GapPlot {...cursor} value={gapValue} source={gapSource} fullRace={fullRace} />
        ) : (
          <p className="mt-6 text-sm text-muted">Loading lap times from lap 1…</p>
        )
      ) : (
        <Plot {...cursor} fullRace={fullRace} />
      )}
      <p className="text-xs leading-5 text-muted" id="method">
        {chart === 'gap'
          ? 'Gap is the running sum of Driver A minus Driver B lap times, counted from lap 1. Pit stops and safety-car laps stay in the gap. The selected range only changes which laps are shown. The line stops after the first missing lap time. A driver who did not finish or was disqualified is marked on the last lap that still has a time. Clean laps does not change this chart.'
          : 'Laps timed for both drivers count toward the medians and the delta. A lap timed for only one driver stays on the chart, drawn fainter, and does not count. A driver who did not finish or was disqualified is marked on the last lap that still has a time. The Clean laps filter also excludes lap 1, both drivers’ pit entry and exit laps, and safety-car and virtual-safety-car laps. Those neutralized laps stay marked on the chart. Delta compares median times, not race position. Neutralization uses the race-control lap number, not each driver’s lap start.'}
      </p>
      <Strategy {...cursor} fullRace={fullRace} fullRaceFailed={fullRaceFailed} onSelectStint={onSelectStint} />
      <div className="mt-4">
        <LapTable {...cursor} />
      </div>
    </>
  )
}
