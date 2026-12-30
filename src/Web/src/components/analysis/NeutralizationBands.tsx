import type { Comparison, Neutralized } from '../../data'

export const neutralizationRanges = (value: Comparison) => {
  const ranges: { kind: Exclude<Neutralized, null>; from: number; to: number }[] = []
  for (const lap of value.driverA.laps) {
    if (!lap.neutralized) continue
    const last = ranges.at(-1)
    if (last && last.kind === lap.neutralized && last.to === lap.lap - 1) last.to = lap.lap
    else ranges.push({ kind: lap.neutralized, from: lap.lap, to: lap.lap })
  }
  return ranges
}

export const NeutralizationBands = ({ value }: { value: Comparison }) => {
  const count = value.to - value.from + 1
  return neutralizationRanges(value).map((range) => (
    <div
      key={`${range.kind}-${range.from}`}
      data-neutralization={range.kind}
      className={`pointer-events-none absolute inset-y-0 ${range.kind === 'sc' ? 'bg-amber-300/15' : 'bg-sky-300/15'}`}
      style={{
        left: `${((range.from - value.from) / count) * 100}%`,
        width: `${((range.to - range.from + 1) / count) * 100}%`
      }}
    >
      <span className="absolute top-0 left-1/2 -translate-x-1/2 text-[10px] leading-4 font-semibold tracking-wide text-zinc-100">
        {range.kind === 'sc' ? 'SC' : 'VSC'}
      </span>
    </div>
  ))
}
