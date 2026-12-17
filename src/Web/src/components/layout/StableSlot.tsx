import { useLayoutEffect, useRef, type ReactNode } from 'react'

export const StableSlot = ({ reserve, children }: { reserve: boolean; children: ReactNode }) => {
  const slot = useRef<HTMLDivElement>(null)
  const height = useRef(0)
  useLayoutEffect(() => {
    if (reserve || !slot.current) return
    height.current = slot.current.offsetHeight
  })
  return (
    <div
      ref={slot}
      className="[overflow-anchor:none]"
      style={reserve && height.current ? { height: height.current } : undefined}
    >
      {children}
    </div>
  )
}
