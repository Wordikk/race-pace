import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Info } from 'lucide-react'

const PAD = 8

export const InfoTip = ({
  id,
  label,
  children
}: {
  id?: string
  label: string
  children: ReactNode
}) => {
  const autoId = useId()
  const tipId = id ?? autoId
  const [open, setOpen] = useState(false)
  const pinned = useRef(false)
  const skipFocusOpen = useRef(false)
  const root = useRef<HTMLSpanElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const tip = useRef<HTMLDivElement>(null)

  const close = () => {
    pinned.current = false
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      close()
      if (document.activeElement !== button.current) {
        skipFocusOpen.current = true
        button.current?.focus()
      }
    }
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open || !tip.current || !button.current) return
    const place = () => {
      const panel = tip.current
      const trigger = button.current
      if (!panel || !trigger) return
      const vw = window.innerWidth
      const vh = window.innerHeight
      panel.style.maxWidth = `${Math.min(320, vw - PAD * 2)}px`
      panel.style.left = '0px'
      panel.style.top = '0px'
      const tipBox = panel.getBoundingClientRect()
      const btn = trigger.getBoundingClientRect()
      let left = btn.left
      let top = btn.bottom + 6
      if (left + tipBox.width > vw - PAD) left = vw - PAD - tipBox.width
      if (left < PAD) left = PAD
      if (top + tipBox.height > vh - PAD) top = btn.top - 6 - tipBox.height
      if (top < PAD) top = PAD
      panel.style.left = `${Math.round(left)}px`
      panel.style.top = `${Math.round(top)}px`
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, children])

  return (
    <span
      ref={root}
      className="relative inline-flex align-middle"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setOpen(true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse' && !pinned.current) setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted hover:text-lime"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={tipId}
        onFocus={() => {
          if (skipFocusOpen.current) {
            skipFocusOpen.current = false
            return
          }
          setOpen(true)
        }}
        onBlur={(event) => {
          skipFocusOpen.current = false
          if (!root.current?.contains(event.relatedTarget as Node) && !pinned.current) setOpen(false)
        }}
        onClick={() => {
          if (pinned.current && open) close()
          else {
            pinned.current = true
            setOpen(true)
          }
        }}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      <div
        ref={tip}
        id={tipId}
        role="tooltip"
        hidden={!open}
        className="fixed z-40 w-max rounded-md border border-edge bg-ink px-3 py-2 text-left font-sans text-xs leading-5 font-normal tracking-normal text-muted normal-case shadow-lg"
      >
        {children}
      </div>
    </span>
  )
}
