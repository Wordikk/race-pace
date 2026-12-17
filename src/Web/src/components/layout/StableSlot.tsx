import { useLayoutEffect, useRef, type ReactNode } from 'react'

export const StableSlot = ({ reserve, children }: { reserve: boolean; children: ReactNode }) => {
  const slot = useRef<HTMLDivElement>(null)
  const height = useRef(0)
  useLayoutEffect(() => {
    const node = slot.current
    if (!node || reserve) return
    const measure = () => {
      height.current = node.offsetHeight
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [reserve])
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
