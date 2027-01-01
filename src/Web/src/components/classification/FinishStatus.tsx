import type { Driver } from '../../data'

export const labels = {
  dnf: 'Did not finish',
  dns: 'Did not start',
  dsq: 'Disqualified'
} as const

export const FinishStatus = ({ status }: { status: Driver['finishStatus'] }) => {
  if (status === 'finished') return null
  return (
    <span
      className="rounded border border-amber-400/40 px-1.5 py-0.5 font-display text-xs leading-none font-semibold tracking-wide text-amber-200 uppercase"
      title={labels[status]}
    >
      {status.toUpperCase()}
      <span className="sr-only"> {labels[status]}</span>
    </span>
  )
}
