import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

type Choice = { value: string; label: string; disabled?: boolean }

export const Picker = ({
  label,
  value,
  onChange,
  options,
  icon,
  compact = false
}: {
  label: string
  value: string | number
  onChange: (value: string) => void
  options: Choice[]
  icon?: ReactNode
  compact?: boolean
}) => {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const typed = useRef('')
  const typedTimer = useRef(0)
  const listId = useId()
  const selectedIndex = options.findIndex((option) => option.value === String(value))
  const selected = options[selectedIndex]
  const enabledIndexes = () => options.flatMap((option, index) => (option.disabled ? [] : [index]))
  const openAt = (index: number) => {
    setActive(index < 0 ? (enabledIndexes()[0] ?? 0) : index)
    setOpen(true)
  }
  const commit = (next: string) => {
    onChange(next)
    setOpen(false)
  }
  const moveActive = (step: number) => {
    const indexes = enabledIndexes()
    if (!indexes.length) return
    const position = Math.max(0, indexes.indexOf(active))
    setActive(indexes[(position + step + indexes.length) % indexes.length])
  }
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])
  useEffect(() => {
    if (!open) return
    const option = document.getElementById(`${listId}-${active}`)
    const list = option?.parentElement
    if (!option || !list) return
    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    if (top < list.scrollTop) list.scrollTop = top
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [open, active, listId])
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      setOpen(false)
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openAt(selectedIndex)
        return
      }
      moveActive(event.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (event.key === 'Home' && open) {
      event.preventDefault()
      const indexes = enabledIndexes()
      if (indexes.length) setActive(indexes[0])
      return
    }
    if (event.key === 'End' && open) {
      event.preventDefault()
      const indexes = enabledIndexes()
      if (indexes.length) setActive(indexes[indexes.length - 1])
      return
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (!open) {
        openAt(selectedIndex)
        return
      }
      const option = options[active]
      if (option && !option.disabled) commit(option.value)
      return
    }
    if (!open || event.key.length !== 1 || event.altKey || event.ctrlKey || event.metaKey) return
    if (!/[a-z0-9]/i.test(event.key)) return
    typed.current = `${typed.current}${event.key}`.toLowerCase()
    window.clearTimeout(typedTimer.current)
    typedTimer.current = window.setTimeout(() => {
      typed.current = ''
    }, 500)
    const matches = (option: Choice) =>
      !option.disabled && option.label.toLowerCase().startsWith(typed.current)
    const found = options.findIndex((option, index) => index >= active && matches(option))
    const next = found >= 0 ? found : options.findIndex(matches)
    if (next >= 0) setActive(next)
  }
  return (
    <div ref={rootRef} className={`relative ${compact ? 'shrink-0' : 'min-w-0'} ${open ? 'z-20' : ''}`}>
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-autocomplete="none"
        aria-label={`${label}, ${selected?.label ?? 'None'}`}
        onClick={() => (open ? setOpen(false) : openAt(selectedIndex))}
        onKeyDown={handleKeyDown}
        className={
          compact
            ? 'relative flex h-9 min-w-16 items-center rounded-lg border border-edge bg-ink pr-8 pl-3 text-left text-sm font-semibold text-zinc-100 hover:border-muted'
            : 'panel relative flex w-full items-center gap-3 px-4 py-3 text-left hover:border-muted'
        }
      >
        {icon}
        {compact ? (
          <span>{selected?.label}</span>
        ) : (
          <span className="min-w-0 grow">
            <span className="label block">{label}</span>
            <span className="block truncate pt-1 pr-6 text-sm font-semibold sm:text-base">
              {selected?.label}
            </span>
          </span>
        )}
        <ChevronDown
          aria-hidden
          size={16}
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted ${compact ? 'right-2' : 'right-4'} ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className={`absolute top-full z-30 mt-2 max-h-72 overflow-auto rounded-xl border border-edge bg-ink p-1 shadow-[0_18px_50px_rgba(0,0,0,0.55)] ${compact ? 'left-0 w-28' : 'right-0 left-0'}`}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.value === String(value)}
              aria-disabled={option.disabled || undefined}
              onMouseEnter={() => {
                if (!option.disabled) setActive(index)
              }}
              onClick={() => {
                if (!option.disabled) commit(option.value)
              }}
              className={`rounded-lg px-3 py-2 text-left text-sm leading-5 ${
                option.disabled
                  ? 'cursor-default text-zinc-600'
                  : index === active
                    ? 'bg-lime/15 text-lime'
                    : option.value === String(value)
                      ? 'text-lime'
                      : 'text-zinc-100 hover:bg-white/5'
              }`}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
