import { tyreColors } from './tyres'

export type StintRange = { from: number; to: number; compound: string | null }

export const StintBar = ({ stint, from, to }: { stint: StintRange; from: number; to: number }) => {
  const start = Math.max(stint.from, from)
  const length = Math.min(stint.to, to) - start + 1
  if (length <= 0) return null
  const width = 100 / (to - from + 1)
  const name = stint.compound || 'Unknown'
  return (
    <div
      className="absolute grid h-full place-items-center overflow-hidden rounded-sm border-x border-panel text-xs font-bold text-ink"
      style={{
        background: tyreColors[name] ?? '#99a1af',
        left: `${(start - from) * width}%`,
        width: `${length * width}%`
      }}
    >
      {length * width >= 8 && (
        <span>
          {name === 'Unknown' ? '?' : name[0]}
          {length * width > 16 && (
            <span className="hidden sm:inline">
              {' '}
              · {length} {length === 1 ? 'lap' : 'laps'}
            </span>
          )}
        </span>
      )}
    </div>
  )
}
