import type { Chart } from './gap'

export const ChartToggle = ({ chart, onChange }: { chart: Chart; onChange: (chart: Chart) => void }) => (
  <div role="group" aria-label="Chart" className="flex rounded-lg border border-edge text-sm">
    {(
      [
        ['laps', 'Lap times'],
        ['gap', 'Gap']
      ] as const
    ).map(([value, label]) => (
      <button
        key={value}
        type="button"
        aria-pressed={chart === value}
        className={`px-3 py-2 font-medium ${chart === value ? 'bg-lime text-ink' : 'text-zinc-100'}`}
        onClick={() => onChange(value)}
      >
        {label}
      </button>
    ))}
  </div>
)
