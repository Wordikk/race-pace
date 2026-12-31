import { ArrowLeftRight, Flag } from 'lucide-react'
import { useComparison } from '../../data'
import { Picker } from './Picker'

type Dashboard = ReturnType<typeof useComparison>

export const Controls = ({
  races,
  race,
  drivers,
  selection,
  navigate,
  stale = false
}: Dashboard & { stale?: boolean }) => {
  if (!races?.length) return null
  const raceName = (item: { name: string; year: number }) =>
    item.name.includes(String(item.year)) ? item.name : `${item.name} ${item.year}`
  const picker = (side: 'driverA' | 'driverB', label: string) => {
    if (!drivers || !selection) return null
    const current = drivers.find((driver) => driver.number === selection[side])
    const other = selection[side === 'driverA' ? 'driverB' : 'driverA']
    return (
      <Picker
        label={label}
        value={selection[side]}
        onChange={(next) => navigate({ [side]: Number(next) })}
        icon={
          <span
            className="h-9 w-1 shrink-0 rounded-full"
            style={{
              background:
                side === 'driverB'
                  ? `repeating-linear-gradient(${current?.color} 0 4px, transparent 4px 7px)`
                  : current?.color
            }}
          />
        }
        options={drivers.map((driver) => ({
          value: String(driver.number),
          label: `${driver.code} · ${driver.name} · ${driver.team}`,
          disabled: driver.number === other
        }))}
      />
    )
  }
  return (
    <div
      className={`grid items-center gap-2 md:grid-cols-[1.15fr_1fr_auto_1fr] md:gap-3 ${stale ? '[&>*:not(:first-child)]:pointer-events-none [&>*:not(:first-child)]:opacity-60' : ''}`}
    >
      <Picker
        label="Race"
        value={race?.id ?? ''}
        onChange={(next) => navigate({ race: next })}
        icon={<Flag className="shrink-0 text-lime" size={20} />}
        options={[
          ...(!race ? [{ value: '', label: 'Choose a race', disabled: true }] : []),
          ...races.map((item) => ({ value: item.id, label: raceName(item) }))
        ]}
      />
      {picker('driverA', 'Driver A')}
      {selection && (
        <button
          className="action z-10 my-1 h-10 w-10 justify-self-center rounded-full p-0 md:my-0 md:justify-self-auto"
          aria-label="Swap drivers"
          onClick={() => navigate({ driverA: selection.driverB, driverB: selection.driverA })}
        >
          <ArrowLeftRight size={17} className="rotate-90 md:rotate-0" />
        </button>
      )}
      {picker('driverB', 'Driver B')}
    </div>
  )
}
