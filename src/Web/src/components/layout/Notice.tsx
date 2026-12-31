import type { ReactNode } from 'react'

export const Notice = ({ children }: { children: ReactNode }) => (
  <p
    role="status"
    className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200"
  >
    {children}
  </p>
)
