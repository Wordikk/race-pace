import { useLayoutEffect, useRef, useState } from 'react'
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
    drivers.flatMap((driver) => visible(driver).map((stint) => stint.compound || 'Unknown'))
  )
  const header = useRef<HTMLDivElement>(null)
  const legend = useRef<HTMLDivElement>(null)
  const pitList = useRef<HTMLDivElement>(null)
  const [headerMin, setHeaderMin] = useState(0)
  const [legendMin, setLegendMin] = useState(0)
  const [pitsMin, setPitsMin] = useState(0)
  const [pitCardMin, setPitCardMin] = useState(0)
  useLayoutEffect(() => {
    const headerHeight = header.current?.getBoundingClientRect().height ?? 0
    const legendHeight = legend.current?.getBoundingClientRect().height ?? 0
    const pitsHeight = pitList.current?.getBoundingClientRect().height ?? 0
    const cardHeights = [...(pitList.current?.children ?? [])].map(
      (card) => (card as HTMLElement).getBoundingClientRect().height
    )
    setHeaderMin((current) => Math.max(current, headerHeight))
    setLegendMin((current) => Math.max(current, legendHeight))
    setPitsMin((current) => Math.max(current, pitsHeight))
    setPitCardMin((current) => Math.max(current, 0, ...cardHeights))
  }, [compounds.size, from, to])
  return (
    <section className="mt-5 border-t border-edge pt-5">
      <div
        ref={header}
        className="flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
        style={headerMin ? { minHeight: headerMin } : undefined}
      >
        <h2 className="heading">Tyre strategy</h2>
        <div
          ref={legend}
          className="flex flex-wrap gap-4 text-xs text-muted"
          style={legendMin ? { minHeight: legendMin } : undefined}
        >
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
      <div
        ref={pitList}
        className="mt-5 grid gap-3 text-xs sm:grid-cols-2"
        style={pitsMin ? { minHeight: pitsMin } : undefined}
      >
        {drivers.map((driver) => {
          const pits = driver.pits.filter((pit) => pit.lap >= from && pit.lap <= to)
          return (
            <div
              key={driver.number}
              className="rounded-lg bg-ink/60 p-3"
              style={pitCardMin ? { minHeight: pitCardMin } : undefined}
            >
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
