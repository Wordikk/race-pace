import { Timer } from 'lucide-react'
import { seconds, time, type Comparison, type Series } from '../../data'
import { FinishStatus } from '../classification/FinishStatus'

const DriverSummary = ({
  series,
  from,
  to,
  dashed
}: {
  series: Series
  from: number
  to: number
  dashed?: boolean
}) => {
  const stops = series.pits.filter((pit) => pit.lap >= from && pit.lap <= to).length
  return (
    <div className="panel @container relative isolate overflow-hidden px-3 py-4 sm:px-6 sm:py-5">
      <div
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{
          background: dashed
            ? `repeating-linear-gradient(to right, ${series.color} 0 8px, transparent 8px 12px)`
            : series.color
        }}
      />
      <span
        aria-hidden
        className="absolute -right-1 -bottom-6 -z-10 hidden -skew-x-12 font-display text-9xl font-bold opacity-10 lg:block"
        style={{ color: series.color }}
      >
        {series.number}
      </span>
      <div className="flex flex-wrap items-center gap-x-3">
        <h2 className="heading">{series.code}</h2>
        <FinishStatus status={series.finishStatus} />
        <span className="text-xs text-muted">{series.team}</span>
      </div>
      <p className="mt-2 font-display text-[min(23cqw,3rem)] leading-none font-semibold tracking-wide">
        {time(series.medianMs)}
      </p>
      <p className="mt-2 text-xs text-muted">
        Median lap <span className="mx-1">·</span> {stops} {stops === 1 ? 'stop' : 'stops'}
      </p>
    </div>
  )
}

export const Summary = ({ value }: { value: Comparison }) => {
  const { driverA, driverB, from, to, sampleSize, deltaMs } = value
  const faster = deltaMs !== null && deltaMs < 0 ? driverA : driverB
  const neutralized = driverA.laps.filter((lap) => lap.neutralized).length
  return (
    <section
      aria-label="Pace summary"
      className="grid grid-cols-2 gap-2 md:grid-cols-[1fr_.85fr_1fr] md:gap-4"
    >
      <DriverSummary series={driverA} from={from} to={to} />
      <div className="panel col-span-2 row-start-2 flex flex-wrap items-center justify-between gap-2 bg-linear-to-b from-lime/5 to-transparent px-4 py-4 md:col-span-1 md:col-start-2 md:row-start-1 md:flex-col md:justify-center">
        <h2 className="label flex items-center gap-2">
          <Timer size={15} />
          Median delta
        </h2>
        <p className="flex items-baseline gap-2 font-display text-3xl leading-none font-semibold text-lime md:text-4xl">
          {deltaMs === null ? (
            'No common laps'
          ) : deltaMs === 0 ? (
            'Equal pace'
          ) : (
            <>
              <span className="text-xl">{faster.code}</span>
              {seconds(Math.abs(deltaMs))}
              <span className="text-lg">faster</span>
            </>
          )}
        </p>
        <p className="w-full text-xs text-muted md:text-center">
          {sampleSize} of {to - from + 1} laps included
          {neutralized > 0 && ` · ${neutralized} SC/VSC ${neutralized === 1 ? 'lap' : 'laps'}`}
        </p>
        {value.race.source === 'synthetic' && (
          <p className="w-full text-xs leading-5 text-amber-200 md:text-center">
            Simulated timing and tyre strategies, not race results.
          </p>
        )}
      </div>
      <DriverSummary series={driverB} from={from} to={to} dashed />
    </section>
  )
}
