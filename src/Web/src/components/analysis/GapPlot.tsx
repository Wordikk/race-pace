import type { Comparison } from '../../data'
import { FinishMark } from './FinishMark'
import { lapPosition, type Cursor } from './cursor'
import { gapTrace, signedSeconds } from './gap'
import { retirementLap } from './laps'
import { NeutralizationBands } from './NeutralizationBands'
import { Scrubber } from './Scrubber'

export const GapPlot = ({
  value,
  source,
  lap,
  select,
  fullRace
}: Cursor & { source: Comparison; fullRace?: Comparison }) => {
  const trace = gapTrace(source.driverA, source.driverB, value.from, value.to)
  const dns = [value.driverA, value.driverB].find((driver) => driver.finishStatus === 'dns')
  const gaps = trace.points.map((point) => point.gapMs)
  const low = Math.min(0, ...gaps)
  const high = Math.max(0, ...gaps)
  const step = gaps.length ? Math.ceil(Math.max(400, high - low) / 400) * 100 : 400
  const top = gaps.length ? Math.floor(low / 100) * 100 - step / 2 : -step
  const y = (ms: number) => (1 - (ms - top) / (5 * step)) * 100
  const count = value.to - value.from + 1
  const ticks = Math.min(count, 9)
  const path = trace.points
    .map((point, index) => {
      const x = lapPosition(point.lap, value)
      const py = y(point.gapMs)
      const linked = trace.points[index - 1]?.lap === point.lap - 1
      return `${linked ? 'L' : 'M'}${x * 10} ${py * 3}`
    })
    .join(' ')
  const empty = dns
    ? `${dns.code} did not start. There is no gap to plot.`
    : trace.breakLap
      ? `The gap stops at lap ${trace.breakLap} because a lap time is missing.`
      : 'No gap. A missing lap time stops the line.'
  return (
    <>
      <div className="relative mt-6 mr-2 mb-10 ml-16 h-52 sm:ml-20 sm:h-64" data-chart="gap">
        <NeutralizationBands value={value} />
        {!!gaps.length &&
          Array.from({ length: 6 }, (_, i) => (
            <div
              key={i}
              className="absolute w-full border-t border-dashed border-edge"
              style={{ top: `${i * 20}%` }}
            >
              <span className="absolute -left-16 w-16 -translate-y-1/2 text-right text-[11px] text-muted sm:-left-20 sm:w-20">
                {signedSeconds(top + (5 - i) * step)}
              </span>
            </div>
          ))}
        {Array.from({ length: ticks }, (_, i) => {
          const tick = value.from + Math.round((i * (count - 1)) / Math.max(1, ticks - 1))
          return (
            <span
              key={tick}
              style={{ left: `${lapPosition(tick, value)}%` }}
              className={`absolute -bottom-6 -translate-x-1/2 text-[11px] text-muted ${i % 2 && ticks > 5 ? 'hidden sm:block' : ''}`}
            >
              {tick}
            </span>
          )
        })}
        <span className="label absolute -bottom-6 -left-16 sm:-left-20">Lap</span>
        {!!trace.points.length && (
          <div aria-hidden className="absolute inset-0 text-lime">
            <svg viewBox="0 0 1000 300" preserveAspectRatio="none" className="h-full w-full">
              <path
                d={path}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {trace.points.map((point) => (
              <span
                key={point.lap}
                data-gap-lap={point.lap}
                style={{ left: `${lapPosition(point.lap, value)}%`, top: `${y(point.gapMs)}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ${point.lap === lap ? 'size-3 border-2 border-white' : 'size-1.5'}`}
              />
            ))}
          </div>
        )}
        {[value.driverA, value.driverB].map((driver) => {
          const last = retirementLap(driver, value, fullRace)
          const point = last && trace.points.find((item) => item.lap === last.lap)
          if (!last || !point) return null
          return (
            <FinishMark
              key={`finish-${driver.number}`}
              status={driver.finishStatus}
              lap={last.lap}
              code={driver.code}
              x={lapPosition(last.lap, value)}
              y={y(point.gapMs)}
            />
          )
        })}
        {!trace.points.length && (
          <p className="absolute inset-0 grid place-items-center px-4 text-center text-sm text-muted">{empty}</p>
        )}
        <Scrubber value={value} lap={lap} select={select} label="Gap chart cursor" />
      </div>
      {!!trace.points.length && trace.breakLap && (
        <p className="text-xs leading-5 text-muted">
          The gap stops at lap {trace.breakLap} because a lap time is missing.
        </p>
      )}
    </>
  )
}
