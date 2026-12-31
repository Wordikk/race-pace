import { time, type Comparison, type Series } from '../../data'
import { FinishMark } from './FinishMark'
import { lapPosition, type Cursor } from './cursor'
import { lapTime, otherSeries, retirementLap } from './laps'
import { NeutralizationBands } from './NeutralizationBands'
import { Scrubber } from './Scrubber'

type DrawnLap = {
  lap: number
  timeMs: number
  counted: boolean
  hollow: boolean
}

export const Plot = ({
  value,
  lap,
  select,
  fullRace
}: Cursor & { fullRace?: Comparison }) => {
  const drivers = [value.driverA, value.driverB]
  const drawn = (series: Series): DrawnLap[] => {
    const other = otherSeries(value, series)
    return series.laps.flatMap((item) => {
      if (item.timeMs === null) return []
      const otherTime = lapTime(other, item.lap)
      const solo = otherTime === null
      const hollow = Boolean(item.neutralized && !item.included && otherTime !== null)
      if (!item.included && !solo && !hollow) return []
      return [{ lap: item.lap, timeMs: item.timeMs, counted: item.included, hollow }]
    })
  }
  const seriesLaps = drivers.map(drawn)
  const times = seriesLaps.flatMap((laps) =>
    laps.flatMap((item) => (item.hollow ? [] : [item.timeMs]))
  )
  const step = times.length
    ? Math.ceil(Math.max(400, Math.max(...times) - Math.min(...times)) / 400) * 100
    : 400
  const top = times.length ? Math.floor(Math.min(...times) / 100) * 100 - step / 2 : 0
  const y = (ms: number) => ((ms - top) / (5 * step)) * 100
  const clamp = (ms: number) => Math.min(100, Math.max(0, y(ms)))
  const count = value.to - value.from + 1
  const ticks = Math.min(count, 9)
  return (
    <div className="relative mt-6 mr-2 mb-10 ml-16 h-52 sm:h-64" data-chart="laps">
      <NeutralizationBands value={value} />
      {!!times.length &&
        Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="absolute w-full border-t border-dashed border-edge"
            style={{ top: `${i * 20}%` }}
          >
            <span className="absolute -left-16 -translate-y-1/2 text-[11px] text-muted">
              {time(top + i * step)}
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
      <span className="label absolute -bottom-6 -left-16">Lap</span>
      {drivers.map((driver, index) => {
        const points = seriesLaps[index].map((item) => ({
          ...item,
          x: lapPosition(item.lap, value),
          y: item.hollow ? clamp(item.timeMs) : y(item.timeMs)
        }))
        const dots = points.filter((point) => !point.hollow)
        const marks = points.filter((point) => point.hollow)
        const path = dots
          .map(
            (point, i) => `${dots[i - 1]?.lap === point.lap - 1 ? 'L' : 'M'}${point.x * 10} ${point.y * 3}`
          )
          .join(' ')
        return (
          <div key={driver.number} aria-hidden className="absolute inset-0" style={{ color: driver.color }}>
            <svg viewBox="0 0 1000 300" preserveAspectRatio="none" className="h-full w-full">
              <path
                d={path}
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray={index ? '6 4' : undefined}
                strokeLinejoin="round"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {dots.map((point) => (
              <span
                key={point.lap}
                data-driver={driver.code}
                data-lap={point.lap}
                data-counted={point.counted ? 'true' : 'false'}
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 bg-current ${index ? 'rotate-45' : 'rounded-full'} ${point.counted ? '' : 'opacity-40'} ${point.lap === lap ? 'size-3 border-2 border-white' : 'size-1.5'}`}
              />
            ))}
            {marks.map((point) => (
              <span
                key={`hollow-${point.lap}`}
                data-marker="hollow"
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 border-2 border-current bg-transparent ${index ? 'rotate-45' : 'rounded-full'} ${point.lap === lap ? 'size-3' : 'size-2'}`}
              />
            ))}
          </div>
        )
      })}
      {drivers.map((driver) => {
        const last = retirementLap(driver, value, fullRace)
        if (!last || last.timeMs === null) return null
        return (
          <FinishMark
            key={`finish-${driver.number}`}
            status={driver.finishStatus}
            lap={last.lap}
            code={driver.code}
            x={lapPosition(last.lap, value)}
            y={clamp(last.timeMs)}
          />
        )
      })}
      {!times.length && (
        <p className="absolute inset-0 grid place-items-center text-center text-sm text-muted">
          No shared times. Expand the range or turn off Clean laps. Clean laps also sets aside safety-car and
          virtual-safety-car laps.
        </p>
      )}
      <Scrubber value={value} lap={lap} select={select} label="Lap chart cursor" />
    </div>
  )
}
