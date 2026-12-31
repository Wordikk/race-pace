import { raceLabel, type Race } from '../../data'
import { paceDeltaText } from '../summary/PaceDelta'

export type SamePairStatus =
  | { kind: 'loading' }
  | { kind: 'ready'; deltaMs: number | null; codeA: string; codeB: string }
  | { kind: 'missing'; codes: string[] }
  | { kind: 'failed' }

export const SamePairRow = ({
  race,
  status,
  onOpen
}: {
  race: Race
  status: SamePairStatus
  onOpen: () => void
}) => {
  const detail =
    status.kind === 'loading'
      ? 'Loading…'
      : status.kind === 'failed'
        ? 'Could not load this race'
        : status.kind === 'missing'
          ? status.codes.length === 1
            ? `${status.codes[0]} is not in this race`
            : `${status.codes.join(' and ')} are not in this race`
          : paceDeltaText(status.deltaMs, status.codeA, status.codeB)
  return (
    <li>
      <button
        type="button"
        className="flex w-full min-w-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/5"
        onClick={onOpen}
      >
        <span className="min-w-0 truncate font-medium text-zinc-100">{raceLabel(race)}</span>
        <span className="shrink-0 text-sm text-muted">{detail}</span>
      </button>
    </li>
  )
}
