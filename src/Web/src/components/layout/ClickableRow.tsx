import type { KeyboardEvent, ReactNode } from 'react'

export const ClickableRow = ({
  selected,
  onActivate,
  children
}: {
  selected: boolean
  onActivate: () => void
  children: ReactNode
}) => {
  const onKeyDown = (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    if (event.target !== event.currentTarget) return
    event.preventDefault()
    onActivate()
  }
  return (
    <tr
      tabIndex={0}
      aria-pressed={selected}
      className={`cursor-pointer border-t border-edge select-none hover:bg-white/5 ${selected ? 'bg-lime/10' : ''}`}
      onClick={onActivate}
      onKeyDown={onKeyDown}
    >
      {children}
    </tr>
  )
}
