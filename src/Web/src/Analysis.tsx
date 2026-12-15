import { useState, type MouseEvent } from 'react'
import { ChevronLeft, ChevronRight, Table2 } from 'lucide-react'
import { seconds, time, type Comparison, type Series } from './data'

type FilterProps = {
  value: Pick<Comparison, 'race' | 'from' | 'to' | 'filtered'>
  navigate: (changes: Partial<Pick<Comparison, 'from' | 'to' | 'filtered'>>) => void
}
type Cursor = {
  value: Comparison
  lap: number
  select: (lap: number) => void
}

const tyres: Record<string, string> = {
  HARD: '#f1f4fa',
  MEDIUM: '#ffd354',
  SOFT: '#ff636b',
  INTERMEDIATE: '#60d893',
  WET: '#65b4ff'
}
const compoundAt = (series: Series, lap: number) =>
  series.stints.find((stint) => stint.from <= lap && stint.to >= lap)?.compound || 'Unknown'
const pitTime = (pit: Series['pits'][number]) =>
  [
    pit.laneMs !== null && `Lane ${seconds(pit.laneMs)}`,
    pit.stopMs !== null && `Stationary ${seconds(pit.stopMs)}`
  ]
    .filter(Boolean)
    .join(' · ') || 'Time unavailable'

export const Filters = ({ value, navigate }: FilterProps) => {
  const { from, to, race, filtered } = value
  const picker = (key: 'from' | 'to') => (
    <label className="flex items-center gap-2">
      {key === 'from' ? 'From' : 'To'}
      <select
        className="rounded-md border border-edge bg-ink px-2 py-2 text-zinc-100"
        aria-label={`${key === 'from' ? 'First' : 'Last'} lap`}
        value={value[key]}
        onChange={(event) => navigate({ [key]: Number(event.target.value) })}
      >
        {Array.from({ length: race.totalLaps }, (_, i) => i + 1).map((lap) => (
          <option key={lap} disabled={key === 'from' ? lap > to : lap < from}>
            {lap}
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
      {picker('from')}
      {picker('to')}
      {(from > 1 || to < race.totalLaps) && (
        <button className="text-lime underline" onClick={() => navigate({ from: 1, to: race.totalLaps })}>
          Full race
        </button>
      )}
      <label className="flex cursor-pointer items-center gap-2 py-2 font-medium text-zinc-100">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={filtered}
          aria-describedby="method"
          onChange={() => navigate({ filtered: !filtered })}
        />
        <span className="flex h-5 w-9 items-center rounded-full bg-zinc-500 px-0.5 after:size-4 after:rounded-full after:bg-ink after:transition-transform peer-checked:bg-lime peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-lime" />
        Clean laps
      </label>
    </div>
  )
}

const x = (lap: number, { from, to }: Comparison) => ((lap - from + 0.5) / (to - from + 1)) * 100
const Scrubber = ({ value, lap, select, label }: Cursor & { label: string }) => {
  const handleMouseMove = (event: MouseEvent<HTMLInputElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - left) / width) * (value.to - value.from + 1))
    select(Math.max(value.from, Math.min(value.to, value.from + index)))
  }
  return (
    <>
      <div
        className="pointer-events-none absolute inset-y-0 w-px bg-lime shadow-[0_0_0_1px_#0d0f1380]"
        style={{ left: `${x(lap, value)}%` }}
      />
      <input
        type="range"
        min={value.from}
        max={value.to}
        value={lap}
        aria-label={label}
        aria-valuetext={`Lap ${lap}`}
        onMouseMove={handleMouseMove}
        onChange={(event) => select(Number(event.target.value))}
        className="absolute inset-0 h-full w-full cursor-crosshair appearance-none bg-transparent [&::-moz-range-thumb]:opacity-0 [&::-webkit-slider-thumb]:opacity-0"
      />
    </>
  )
}

const Plot = ({ value, lap, select }: Cursor) => {
  const drivers = [value.driverA, value.driverB]
  const times = drivers.flatMap((driver) =>
    driver.laps.flatMap((item) => (item.included && item.timeMs !== null ? [item.timeMs] : []))
  )
  const step = Math.ceil(Math.max(400, Math.max(...times) - Math.min(...times)) / 400) * 100
  const top = Math.floor(Math.min(...times) / 100) * 100 - step / 2
  const y = (ms: number) => ((ms - top) / (5 * step)) * 100
  const points = (series: Series) =>
    series.laps.flatMap((item) =>
      item.included && item.timeMs !== null
        ? [{ lap: item.lap, x: x(item.lap, value), y: y(item.timeMs) }]
        : []
    )
  const count = value.to - value.from + 1
  const ticks = Math.min(count, 9)
  return (
    <div className="relative mt-6 mr-2 mb-10 ml-16 h-52 sm:h-64">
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
            style={{ left: `${x(tick, value)}%` }}
            className={`absolute -bottom-6 -translate-x-1/2 text-[11px] text-muted ${i % 2 && ticks > 5 ? 'hidden sm:block' : ''}`}
          >
            {tick}
          </span>
        )
      })}
      <span className="label absolute -bottom-6 -left-16">Lap</span>
      {drivers.map((driver, index) => {
        const dots = points(driver)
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
          </div>
        )
      })}
      {!times.length && (
        <p className="absolute inset-0 grid place-items-center text-center text-sm text-muted">
          No shared times. Expand the range or turn off Clean laps.
        </p>
      )}
      <Scrubber value={value} lap={lap} select={select} label="Lap chart cursor" />
    </div>
  )
}

const Strategy = ({ value, lap, select }: Cursor) => {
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
            <span key={name} className="flex items-center gap-1.5 capitalize">
              <span
                className="size-3 rounded-full border-[3px]"
                style={{ borderColor: tyres[name] ?? '#99a1af' }}
              />
              {name.toLowerCase()}
            </span>
          ))}
          <span>◆ Pit entry</span>
        </div>
      </div>
      <div className="relative mt-5 mr-2 ml-16 grid gap-3">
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
                    background: tyres[name] ?? '#99a1af',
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
                  style={{ left: `${x(pit.lap, value)}%` }}
                />
              ))}
          </div>
        ))}
        <Scrubber value={value} lap={lap} select={select} label="Tyre strategy cursor" />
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

const LapTable = ({ value, lap, select }: Cursor) => (
  <details className="panel">
    <summary className="px-5 py-4 text-sm font-semibold">
      <Table2 size={16} className="mx-2 inline" />
      Lap data
    </summary>
    <div tabIndex={0} role="region" aria-label="Lap times" className="max-h-96 overflow-auto rounded-b-xl">
      <table className="w-full text-left text-sm whitespace-nowrap">
        <caption className="sr-only">Recorded lap times, tyre compounds and inclusion in median pace</caption>
        <thead className="sticky top-0 bg-ink text-muted">
          <tr>
            {['Lap', value.driverA.code, value.driverB.code, 'Sample'].map((name) => (
              <th className="px-5 py-3" scope="col" key={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {value.driverA.laps.map((item, index) => (
            <tr key={item.lap} className={`border-t border-edge ${item.lap === lap ? 'bg-lime/10' : ''}`}>
              <th scope="row" className="px-5">
                <button
                  onClick={() => select(item.lap)}
                  aria-pressed={lap === item.lap}
                  className="py-3 text-lime underline"
                >
                  Lap {item.lap}
                </button>
              </th>
              {[value.driverA, value.driverB].map((driver) => (
                <td className="px-5" key={driver.number}>
                  {time(driver.laps[index].timeMs)}{' '}
                  <span className="ml-2 text-xs text-muted">{compoundAt(driver, item.lap)}</span>
                </td>
              ))}
              <td className="px-5">{item.included ? 'Included' : 'Excluded'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </details>
)

export const Analysis = ({ value }: { value: Comparison }) => {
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
        <span className="w-14 text-xs text-muted">{!driverA.laps[lap - from].included && 'Excluded'}</span>
        <div className="flex w-full flex-wrap gap-4 md:w-auto md:gap-6" aria-live="polite">
          {[driverA, driverB].map((driver, index) => (
            <span key={driver.number} className="flex flex-wrap items-center gap-2">
              <span
                aria-hidden
                className={`w-5 border-t-[3px] ${index ? 'border-dashed' : ''}`}
                style={{ borderColor: driver.color }}
              />
              <b>{driver.code}</b>
              <span className="text-xs text-muted">{index ? 'dashed' : 'solid'}</span>
              {time(driver.laps[lap - from].timeMs)}
              <span className="text-xs text-muted capitalize">{compoundAt(driver, lap).toLowerCase()}</span>
            </span>
          ))}
        </div>
      </div>
      <Plot {...cursor} />
      <p className="text-xs leading-5 text-muted" id="method">
        Only laps timed for both drivers count toward the chart and medians. The Clean laps filter also
        excludes lap 1 and both drivers’ pit entry and exit laps. Delta compares median times, not race
        position.
      </p>
      <Strategy {...cursor} />
      <div className="mt-4">
        <LapTable {...cursor} />
      </div>
    </>
  )
}
