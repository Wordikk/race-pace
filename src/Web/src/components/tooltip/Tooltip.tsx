import type { ReactNode } from 'react'

export const Tooltip = ({ label, children }: { label: string; children: ReactNode }) => (
  <span tabIndex={0} aria-label={label} className="group/tooltip relative inline-flex rounded-sm outline-none">
    {children}
    <span
      role="tooltip"
      aria-hidden="true"
      className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2.5 -translate-x-1/2 rounded-md border border-edge bg-ink px-2 py-1 font-sans text-xs leading-none font-medium tracking-wide whitespace-nowrap text-white opacity-0 transition-opacity group-hover/tooltip:opacity-100 group-focus-visible/tooltip:opacity-100"
    >
      {label}
    </span>
  </span>
)
