import type { Chart } from './gap'

export const lapTimesMethod =
  'Laps timed for both drivers count toward the medians and the delta. A lap timed for only one driver stays on the chart, drawn fainter, and does not count. A driver who did not finish or was disqualified is marked on the last lap that still has a time. The Clean laps filter also excludes lap 1, both drivers’ pit entry and exit laps, and safety-car and virtual-safety-car laps. The chart still marks safety-car and virtual-safety-car laps. Delta compares median times, not race position. The dashboard assigns safety-car and virtual-safety-car periods by the race-control lap number, not by each driver’s lap start.'

export const gapMethod =
  'Gap is the running sum of Driver A minus Driver B lap times, counted from lap 1. Pit stops and safety-car laps stay in the gap. The selected range only changes which laps are shown. The line stops after the first missing lap time. A driver who did not finish or was disqualified is marked on the last lap that still has a time. Clean laps does not change this chart.'

export const chartMethod = (chart: Chart) => (chart === 'gap' ? gapMethod : lapTimesMethod)

export const stintMethod =
  "The table shows each stint's compound, lap range and median of included laps. If a stint has at least three included laps, the table also shows its linear lap-time change in milliseconds per lap. These values cover the full race with the current Clean laps setting and stay the same when you change From or To. Choose a stint to select its laps. Choose the selected stint again to restore the full race."
