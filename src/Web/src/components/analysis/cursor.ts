import type { Comparison } from '../../data'

export type Cursor = {
  value: Comparison
  lap: number
  select: (lap: number) => void
}

export const lapPosition = (lap: number, { from, to }: Comparison) =>
  ((lap - from + 0.5) / (to - from + 1)) * 100
