import type { ComparedLap, Series } from '../../data'

export type Chart = 'laps' | 'gap'

export type GapPoint = { lap: number; gapMs: number }

export type GapTrace = {
  points: GapPoint[]
  breakLap: number | null
}

const timeAt = (laps: ComparedLap[], lap: number) => laps.find((item) => item.lap === lap)?.timeMs ?? null

export const gapTrace = (driverA: Series, driverB: Series, from: number, to: number): GapTrace => {
  const points: GapPoint[] = []
  let gapMs = 0
  for (let lap = 1; lap <= to; lap++) {
    const timeA = timeAt(driverA.laps, lap)
    const timeB = timeAt(driverB.laps, lap)
    if (timeA === null || timeB === null) return { points, breakLap: lap }
    gapMs += timeA - timeB
    if (lap >= from) points.push({ lap, gapMs })
  }
  return { points, breakLap: null }
}

export const signedSeconds = (ms: number) => {
  const body = `${(Math.abs(ms) / 1000).toFixed(Number.isInteger(ms) ? 3 : 4)}s`
  if (ms > 0) return `+${body}`
  if (ms < 0) return `-${body}`
  return body
}
