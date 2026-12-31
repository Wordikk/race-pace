import type { ComparedLap, Series } from '../../data'
import type { StintRange } from '../tyres/StintBar'

export const stintIncludedLaps = (series: Series, stint: StintRange) =>
  series.laps.filter(
    (lap): lap is ComparedLap & { timeMs: number } =>
      lap.included && lap.timeMs !== null && lap.lap >= stint.from && lap.lap <= stint.to
  )

export const medianMs = (times: number[]) => {
  if (!times.length) return null
  const sorted = [...times].sort((left, right) => left - right)
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}

// Ordinary least squares of lap time against lap number. Needs three points.
export const lapTimeChangeMs = (laps: { lap: number; timeMs: number }[]) => {
  if (laps.length < 3) return null
  const count = laps.length
  const meanLap = laps.reduce((sum, lap) => sum + lap.lap, 0) / count
  const meanTime = laps.reduce((sum, lap) => sum + lap.timeMs, 0) / count
  let numerator = 0
  let denominator = 0
  for (const lap of laps) {
    numerator += (lap.lap - meanLap) * (lap.timeMs - meanTime)
    denominator += (lap.lap - meanLap) ** 2
  }
  return denominator === 0 ? null : numerator / denominator
}

export const formatLapTimeChange = (ms: number) => {
  const rounded = Math.round(ms * 10) / 10
  if (rounded === 0) return '0 ms/lap'
  return `${rounded > 0 ? '+' : '−'}${Math.abs(rounded)} ms/lap`
}

export const lapRangeLabel = (from: number, to: number) => (from === to ? `Lap ${from}` : `Laps ${from}–${to}`)
