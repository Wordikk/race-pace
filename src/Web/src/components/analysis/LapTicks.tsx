import type { Comparison } from '../../data'
import { lapPosition } from './cursor'

export const LapTicks = ({ value }: { value: Comparison }) => {
  const count = value.to - value.from + 1
  const ticks = Math.min(count, 9)
  return (
    <>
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
    </>
  )
}
