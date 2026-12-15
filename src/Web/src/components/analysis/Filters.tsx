import type { Comparison } from '../../data'
import { Picker } from '../controls/Picker'

type FilterProps = {
  value: Pick<Comparison, 'race' | 'from' | 'to' | 'filtered'>
  navigate: (changes: Partial<Pick<Comparison, 'from' | 'to' | 'filtered'>>) => void
}

export const Filters = ({ value, navigate }: FilterProps) => {
  const { from, to, race, filtered } = value
  const picker = (key: 'from' | 'to') => (
    <div className="flex items-center gap-2">
      <span>{key === 'from' ? 'From' : 'To'}</span>
      <Picker
        compact
        label={key === 'from' ? 'First lap' : 'Last lap'}
        value={value[key]}
        onChange={(next) => navigate({ [key]: Number(next) })}
        options={Array.from({ length: race.totalLaps }, (_, index) => index + 1).map((lap) => ({
          value: String(lap),
          label: String(lap),
          disabled: key === 'from' ? lap > to : lap < from
        }))}
      />
    </div>
  )
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
      {picker('from')}
      {picker('to')}
      {(from > 1 || to < race.totalLaps) && (
        <button className="text-lime underline" onClick={() => navigate({ from: 1, to: race.totalLaps })}>
          Full race
        </button>
      )}
      <label className="flex cursor-pointer items-center gap-2 py-2 font-medium text-zinc-100">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={filtered}
          aria-describedby="method"
          onChange={() => navigate({ filtered: !filtered })}
        />
        <span className="flex h-5 w-9 items-center rounded-full bg-zinc-500 px-0.5 after:size-4 after:rounded-full after:bg-ink after:transition-transform peer-checked:bg-lime peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-lime" />
        Clean laps
      </label>
    </div>
  )
}
