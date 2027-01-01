import { useRef, type ReactNode } from 'react'
import type { useComparison } from '../../data'

type Dashboard = ReturnType<typeof useComparison>

const complete = (dashboard: Dashboard) =>
  Boolean(
    dashboard.ready &&
      dashboard.comparison &&
      dashboard.classification &&
      dashboard.selection &&
      dashboard.drivers &&
      dashboard.race &&
      !dashboard.preview &&
      !dashboard.gapHeld
  )

export const useHeldDashboard = (dashboard: Dashboard) => {
  const held = useRef(dashboard)
  if (complete(dashboard)) held.current = dashboard
  const stale =
    !complete(dashboard) &&
    !dashboard.failed &&
    !dashboard.empty &&
    complete(held.current) &&
    held.current.race?.id !== dashboard.race?.id
  const holdingSelection = Boolean(
    dashboard.comparison && !dashboard.ready && !dashboard.preview && !dashboard.failed && !dashboard.empty
  )
  if (!stale)
    return {
      ...dashboard,
      stale: Boolean(dashboard.gapHeld || holdingSelection),
      selectedRace: dashboard.race
    }
  return {
    ...held.current,
    races: dashboard.races ?? held.current.races,
    selectedRace: dashboard.race ?? held.current.race,
    missing: dashboard.missing,
    navigate: dashboard.navigate,
    retry: dashboard.retry,
    failed: false,
    preview: false,
    ready: false,
    empty: false,
    stale: true
  }
}

export const HeldView = ({ stale, children }: { stale: boolean; children: ReactNode }) => (
  <div className={`space-y-4 ${stale ? 'pointer-events-none opacity-60' : ''}`.trim()} aria-busy={stale || undefined}>
    {stale && (
      <p role="status" aria-live="polite" className="sr-only">
        Loading race data…
      </p>
    )}
    {children}
  </div>
)
