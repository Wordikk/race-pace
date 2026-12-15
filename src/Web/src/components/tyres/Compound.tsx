import { tyreColors } from './tyres'

const TyreMark = ({ name }: { name: string }) => (
  <svg viewBox="0 0 20 20" aria-hidden className="size-4 shrink-0">
    <circle cx="10" cy="10" r="8.15" fill="none" stroke="currentColor" strokeWidth="1.35" />
    <text
      x="10"
      y="10.2"
      fill="currentColor"
      fontSize="10.5"
      fontWeight="700"
      textAnchor="middle"
      dominantBaseline="central"
      fontFamily="Inter Variable, sans-serif"
    >
      {name === 'Unknown' ? '?' : name[0]}
    </text>
  </svg>
)

export const Compound = ({
  name,
  label,
  className = ''
}: {
  name: string
  label?: string
  className?: string
}) => (
  <span className={`inline-flex items-center gap-1 ${className}`} style={{ color: tyreColors[name] ?? '#a4acbb' }}>
    <span>{label ?? name}</span>
    <TyreMark name={name} />
  </span>
)
