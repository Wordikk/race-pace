import type { ComparedLap, Comparison, Series } from '../../data'

export const lastTimedLap = (laps: ComparedLap[]) => {
  for (let index = laps.length - 1; index >= 0; index--) {
    if (laps[index].timeMs !== null) return laps[index]
  }
  return undefined
}

const seriesIn = (comparison: Comparison, number: number) =>
  comparison.driverA.number === number
    ? comparison.driverA
    : comparison.driverB.number === number
      ? comparison.driverB
      : undefined

export const retirementLap = (series: Series, value: Comparison, fullRace?: Comparison) => {
  if (series.finishStatus === 'finished') return undefined
  const source =
    value.to === value.race.totalLaps ? series : fullRace ? seriesIn(fullRace, series.number) : undefined
  if (!source) return undefined
  const last = lastTimedLap(source.laps)
  if (!last || last.lap < value.from || last.lap > value.to) return undefined
  return last
}

export const otherSeries = (value: Comparison, series: Series) =>
  series.number === value.driverA.number ? value.driverB : value.driverA

export const lapTime = (series: Series, lap: number) =>
  series.laps.find((item) => item.lap === lap)?.timeMs ?? null
