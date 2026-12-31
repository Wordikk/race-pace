import type { Driver } from '../../data'

const labels = {
  dnf: 'Did not finish',
  dns: 'Did not start',
  dsq: 'Disqualified'
} as const

export const FinishMark = ({
  status,
  lap,
  code,
  x,
  y
}: {
  status: Driver['finishStatus']
  lap: number
  code: string
  x: number
  y: number
}) => {
  if (status === 'finished') return null
  return (
    <span
      data-finish={status}
      data-lap={lap}
      title={`${code} ${labels[status]} on lap ${lap}`}
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[140%] rounded border border-amber-400/50 bg-ink/90 px-1 py-0.5 font-display text-[10px] leading-none font-semibold tracking-wide text-amber-200 uppercase"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      {status.toUpperCase()}
      <span className="sr-only">
        {' '}
        {code} {labels[status]} on lap {lap}
      </span>
    </span>
  )
}
