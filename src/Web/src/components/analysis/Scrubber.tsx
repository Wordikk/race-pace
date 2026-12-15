import type { MouseEvent } from 'react'
import { lapPosition, type Cursor } from './cursor'

export const Scrubber = ({ value, lap, select, label }: Cursor & { label: string }) => {
  const handleMouseMove = (event: MouseEvent<HTMLInputElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - left) / width) * (value.to - value.from + 1))
    select(Math.max(value.from, Math.min(value.to, value.from + index)))
  }
  return (
    <>
      <div
        className="pointer-events-none absolute inset-y-0 w-px bg-lime shadow-[0_0_0_1px_#0d0f1380]"
        style={{ left: `${lapPosition(lap, value)}%` }}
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
