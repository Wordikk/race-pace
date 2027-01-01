import { useState } from 'react'
import { Flag, Timer } from 'lucide-react'
import { seconds, time, type Classification, type ClassifiedDriver } from '../../data'
import { InfoTip } from '../tooltip/InfoTip'
import { Tooltip } from '../tooltip/Tooltip'
import { FinishStatus } from './FinishStatus'

const place = (row: ClassifiedDriver, leaderLaps: number) => {
  if (row.finishStatus === 'dnf') return 'DNF'
  if (row.finishStatus === 'dns') return 'DNS'
  if (row.finishStatus === 'dsq') return 'DSQ'
  if (row.position === 1 && row.timeMs !== null) return time(row.timeMs)
  if (row.gapMs !== null && row.gapMs > 0) return `+${seconds(row.gapMs)}`
  if (row.laps === 0) return 'No laps'
  if (row.laps < leaderLaps) {
    const behind = leaderLaps - row.laps
    return `${behind} ${behind === 1 ? 'lap' : 'laps'} behind`
  }
  return 'Time missing'
}

export const ClassificationCard = ({
  value,
  driverA,
  driverB,
  onCompare
}: {
  value: Classification
  driverA: number
  driverB: number
  onCompare: (changes: { driverA?: number; driverB?: number }) => void
}) => {
  const winner = value.order?.[0]
  const [side, setSide] = useState<'driverA' | 'driverB'>('driverB')
  if (!winner) return null
  const leaderLaps = winner.laps
  const selection = { driverA, driverB }
  const handlePick = (number: number) => {
    if (number === selection[side]) return
    if (number === driverA || number === driverB) {
      setSide(number === driverA ? 'driverB' : 'driverA')
      return
    }
    setSide(side === 'driverB' ? 'driverA' : 'driverB')
    onCompare({ [side]: number })
  }
  return (
    <section aria-label="Race classification" className="panel p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="heading flex items-center gap-2">
              <Flag size={18} className="text-lime" />
              Classification
            </h2>
            <InfoTip label="About classification">
              Click a driver to set Driver {side === 'driverA' ? 'A' : 'B'}. The table is ordered by laps
              completed, then by total time. Drivers marked DNF, DNS or DSQ show that status. Completing fewer
              laps than the leader does not by itself mark a driver as DNF.
              {value.race.source === 'synthetic' && ' Simulated order, not the race result.'}
            </InfoTip>
          </div>
        </div>
        <p className="flex items-center gap-2.5 font-display text-3xl leading-none font-semibold">
          <Tooltip label="Fastest">
            <Timer size={18} aria-hidden="true" className="text-fastest" />
          </Tooltip>
          <span className="text-xl font-medium text-white">{winner.name}</span>
        </p>
      </div>
      <div className="mt-4 max-h-80 overflow-auto rounded-lg">
        <table className="w-full table-fixed text-left text-sm">
          <caption className="sr-only">
            Simulated finishing order for {value.race.name}
          </caption>
          <thead className="sticky top-0 bg-ink text-muted">
            <tr>
              <th className="w-12 px-3 py-2 font-medium" scope="col">Pos</th>
              <th className="px-3 py-2 font-medium" scope="col">Driver</th>
              <th className="w-12 px-2 py-2 font-medium" scope="col">Laps</th>
              <th className="w-32 px-2 py-2 font-medium" scope="col">Gap</th>
            </tr>
          </thead>
          <tbody>
            {value.order.map((row) => {
              const mark = row.number === driverA ? 'A' : row.number === driverB ? 'B' : ''
              const action = mark ? `Driver ${mark}` : `Set as Driver ${side === 'driverA' ? 'A' : 'B'}`
              return (
              <tr
                key={row.number}
                className={`cursor-pointer border-t border-edge select-none hover:bg-white/5 ${mark ? 'bg-lime/10' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handlePick(row.number)}
              >
                <td className="px-3 py-2 font-display text-lg leading-none">{row.position}</td>
                <th scope="row" className="px-3 py-2 font-normal">
                  <button
                    type="button"
                    className="flex w-full min-w-0 items-center gap-2 text-left"
                    aria-label={`${action}: ${row.name}`}
                    onClick={(event) => {
                      event.stopPropagation()
                      handlePick(row.number)
                    }}
                  >
                    <span className="size-2 shrink-0 rounded-full" style={{ background: row.color }} />
                    <span className="font-semibold">{row.code}</span>
                    <FinishStatus status={row.finishStatus} />
                    {mark && <span className="font-display text-base leading-none font-semibold text-lime">{mark}</span>}
                    <span className="max-sm:sr-only sm:min-w-0 sm:truncate">{row.name}</span>
                    <span className="max-md:sr-only md:min-w-0 md:truncate md:text-xs md:text-muted">{row.team}</span>
                  </button>
                </th>
                <td className="px-2 py-2 whitespace-nowrap">{row.laps}</td>
                <td className="px-2 py-2 whitespace-nowrap">{place(row, leaderLaps)}</td>
              </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
