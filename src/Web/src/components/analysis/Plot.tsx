import { time, type Series } from '../../data'
import { lapPosition, type Cursor } from './cursor'
import { NeutralizationBands } from './NeutralizationBands'
import { Scrubber } from './Scrubber'

export const Plot = ({ value, lap, select }: Cursor) => {
  const drivers = [value.driverA, value.driverB]
  const times = drivers.flatMap((driver) =>
    driver.laps.flatMap((item) => (item.included && item.timeMs !== null ? [item.timeMs] : []))
  )
  const step = times.length
    ? Math.ceil(Math.max(400, Math.max(...times) - Math.min(...times)) / 400) * 100
    : 400
  const top = times.length ? Math.floor(Math.min(...times) / 100) * 100 - step / 2 : 0
  const y = (ms: number) => ((ms - top) / (5 * step)) * 100
  const clamp = (ms: number) => Math.min(100, Math.max(0, y(ms)))
  const points = (series: Series) =>
    series.laps.flatMap((item) =>
      item.included && item.timeMs !== null
        ? [{ lap: item.lap, x: lapPosition(item.lap, value), y: y(item.timeMs) }]
        : []
    )
  const hollow = (series: Series) =>
    series.laps.flatMap((item) =>
      item.neutralized && !item.included && item.timeMs !== null
        ? [{ lap: item.lap, x: lapPosition(item.lap, value), y: clamp(item.timeMs) }]
        : []
    )
  const count = value.to - value.from + 1
  const ticks = Math.min(count, 9)
  return (
    <div className="relative mt-6 mr-2 mb-10 ml-16 h-52 sm:h-64">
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
        const dots = points(driver)
        const marks = hollow(driver)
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
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 bg-current ${index ? 'rotate-45' : 'rounded-full'} ${point.lap === lap ? 'size-3 border-2 border-white' : 'size-1.5'}`}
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
