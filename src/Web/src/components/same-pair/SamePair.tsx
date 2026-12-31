import { useEffect, useState } from 'react'
import {
  absentCodes,
  racesApi,
  type Comparison,
  type Driver,
  type Race
} from '../../data'
import { SamePairRow, type SamePairStatus } from './SamePairRow'

type RowState = Record<string, SamePairStatus>

const loadRace = async (
  race: Race,
  codeA: string,
  codeB: string,
  filtered: boolean,
  signal: AbortSignal
): Promise<SamePairStatus> => {
  const path = `${racesApi}/${encodeURIComponent(race.id)}`
  const rosterResponse = await fetch(`${path}/drivers`, { signal })
  if (!rosterResponse.ok) throw new Error(String(rosterResponse.status))
  const drivers = (await rosterResponse.json()) as Driver[]
  const missing = absentCodes(drivers, [codeA, codeB])
  if (missing.length) return { kind: 'missing', codes: missing }
  const driverA = drivers.find((driver) => driver.code === codeA)
  const driverB = drivers.find((driver) => driver.code === codeB)
  if (!driverA || !driverB || driverA.number === driverB.number) return { kind: 'missing', codes: missing }
  const query = new URLSearchParams({
    driverA: String(driverA.number),
    driverB: String(driverB.number),
    from: '1',
    to: String(race.totalLaps),
    filtered: String(filtered)
  })
  const compareResponse = await fetch(`${path}/compare?${query}`, { signal })
  if (!compareResponse.ok) throw new Error(String(compareResponse.status))
  const comparison = (await compareResponse.json()) as Comparison
  return { kind: 'ready', deltaMs: comparison.deltaMs, codeA, codeB }
}

export const SamePair = ({
  races,
  race,
  codeA,
  codeB,
  filtered,
  onOpen
}: {
  races: Race[]
  race: Race
  codeA: string
  codeB: string
  filtered: boolean
  onOpen: (raceId: string) => void
}) => {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<RowState>({})
  const others = races.filter((item) => item.id !== race.id)

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setRows(Object.fromEntries(others.map((item) => [item.id, { kind: 'loading' as const }])))
    for (const item of others) {
      loadRace(item, codeA, codeB, filtered, controller.signal)
        .then((status) => {
          if (!controller.signal.aborted) setRows((current) => ({ ...current, [item.id]: status }))
        })
        .catch(() => {
          if (!controller.signal.aborted) setRows((current) => ({ ...current, [item.id]: { kind: 'failed' } }))
        })
    }
    return () => controller.abort()
  }, [open, race.id, codeA, codeB, filtered, races])

  if (!others.length) return null
  return (
    <details
      className="panel p-4 sm:p-6"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="heading cursor-pointer text-xl">Same pair in other races</summary>
      {open && (
        <ul className="mt-3 divide-y divide-edge" aria-label="Same pair in other races">
          {others.map((item) => (
            <SamePairRow
              key={item.id}
              race={item}
              status={rows[item.id] ?? { kind: 'loading' }}
              onOpen={() => onOpen(item.id)}
            />
          ))}
        </ul>
      )}
    </details>
  )
}
