import { useEffect, useRef, useState } from 'react'

export type Race = {
  id: string
  name: string
  year: number
  totalLaps: number
  source: 'openf1' | 'synthetic'
}
export type FinishStatus = 'finished' | 'dnf' | 'dns' | 'dsq'
export type Driver = {
  number: number
  code: string
  name: string
  team: string
  color: string
  finishStatus: FinishStatus
}
export type Neutralized = 'sc' | 'vsc' | null
export type ComparedLap = {
  lap: number
  timeMs: number | null
  included: boolean
  neutralized: Neutralized
}
export type Series = Driver & {
  medianMs: number | null
  laps: ComparedLap[]
  stints: { from: number; to: number; compound: string | null }[]
  pits: { lap: number; laneMs: number | null; stopMs: number | null }[]
}
export type Comparison = {
  race: Race
  from: number
  to: number
  filtered: boolean
  sampleSize: number
  deltaMs: number | null
  driverA: Series
  driverB: Series
}
export type ClassifiedDriver = Driver & {
  position: number
  laps: number
  timeMs: number | null
  gapMs: number | null
}
export type Classification = { race: Race; order: ClassifiedDriver[] }
type Demo = {
  races: Race[]
  drivers: Driver[]
  comparison: Comparison
  classification?: Classification
}
type Selection = {
  race: string
  driverA: number
  driverB: number
  from: number
  to: number
  filtered: boolean
}

const api = `${(import.meta.env.VITE_API_BASE_URL || 'http://localhost:5050').replace(/\/$/, '')}/api/races`
export const initialRace = 'italy-2024'

// Key results by URL so a selection never renders the previous request's data.
const useResource = <T>(url: string | undefined, attempt: number): { data?: T; failed?: boolean } => {
  const [state, setState] = useState<{ url: string; attempt: number; data?: T; failed?: boolean }>()
  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 90000)
    let active = true
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status))
        return response.json()
      })
      .then((data) => {
        if (active) setState({ url, attempt, data })
      })
      .catch(() => {
        if (active) setState({ url, attempt, failed: true })
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      active = false
      controller.abort()
      clearTimeout(timeout)
    }
  }, [url, attempt])
  return state && state.url === url && state.attempt === attempt ? state : {}
}

const queryFor = (selection: Selection) =>
  new URLSearchParams(Object.entries(selection).map(([key, value]) => [key, String(value)]))

export const useComparison = () => {
  const [search, setSearch] = useState(location.search)
  const [attempt, setAttempt] = useState(0)
  const retained = useRef<Comparison>(undefined)
  useEffect(() => {
    const handleBack = () => setSearch(location.search)
    window.addEventListener('popstate', handleBack)
    return () => window.removeEventListener('popstate', handleBack)
  }, [])

  const params = new URLSearchParams(search)
  const raceId = params.get('race') || initialRace
  const saved = useResource<Demo>('/demo.json', 0).data
  const catalog = useResource<Race[]>(api, attempt)
  const races = catalog.data ?? saved?.races
  const race = races?.find((item) => item.id === raceId)
  const known = Boolean(race)
  const path = `${api}/${encodeURIComponent(raceId)}`
  const roster = useResource<Driver[]>(known ? `${path}/drivers` : undefined, attempt)
  const demo =
    saved?.comparison.race.id === raceId && saved.comparison.race.source === race?.source ? saved : undefined
  const drivers = roster.data ?? demo?.drivers
  const choose = (key: string, preferred: number, exclude?: number) => {
    const options = drivers?.filter((driver) => driver.number !== exclude)
    const requested = Number(params.get(key) || preferred)
    return options?.find((driver) => driver.number === requested)?.number ?? options?.[0]?.number
  }
  const driverA = choose('driverA', 16)
  const driverB = choose('driverB', 81, driverA)
  const lap = (key: string, fallback: number) => {
    const value = Number(params.get(key))
    return Number.isInteger(value) && value > 0 && value <= (race?.totalLaps ?? 0) ? value : fallback
  }
  const from = lap('from', 1)
  const selection =
    race && driverA !== undefined && driverB !== undefined
      ? {
          race: raceId,
          driverA,
          driverB,
          from,
          to: Math.max(from, lap('to', race.totalLaps)),
          filtered: params.get('filtered') !== 'false'
        }
      : undefined
  const query = selection && queryFor(selection)
  const shareUrl = `${location.origin}${location.pathname}?${query}`
  query?.delete('race')
  const result = useResource<Comparison>(query && `${path}/compare?${query}`, attempt)
  const classified = useResource<Classification>(known ? `${path}/classification` : undefined, attempt)
  const classification =
    classified.data?.race.id === raceId && classified.data.race.source === race?.source
      ? classified.data
      : demo?.classification
  const needsFullRace = Boolean(
    selection && race && (selection.from !== 1 || selection.to !== race.totalLaps)
  )
  const fullQuery =
    needsFullRace && selection && race
      ? queryFor({ ...selection, from: 1, to: race.totalLaps })
      : undefined
  fullQuery?.delete('race')
  const fullResult = useResource<Comparison>(fullQuery && `${path}/compare?${fullQuery}`, attempt)
  const matches = (value?: Comparison) =>
    value &&
    selection &&
    value.driverA.number === driverA &&
    value.driverB.number === driverB &&
    value.race.id === raceId &&
    value.race.source === race?.source &&
    value.from === selection.from &&
    value.to === selection.to &&
    value.filtered === selection.filtered
  const matchesFull = (value?: Comparison) =>
    Boolean(
      value &&
        selection &&
        race &&
        value.driverA.number === driverA &&
        value.driverB.number === driverB &&
        value.race.id === raceId &&
        value.race.source === race.source &&
        value.from === 1 &&
        value.to === race.totalLaps &&
        value.filtered === selection.filtered
    )
  const live = matches(result.data)
  const preview = Boolean(!live && matches(demo?.comparison))
  const fresh = live ? result.data : preview ? demo?.comparison : undefined
  // Keep the last live comparison for this race until the next one arrives, so the
  // page height stays put while a classification click loads the new pair.
  if (live && result.data) retained.current = result.data
  const reusable =
    !fresh &&
    !result.failed &&
    retained.current?.race.id === raceId &&
    retained.current.race.source === race?.source
      ? retained.current
      : undefined
  const comparison = fresh ?? reusable
  const retainedFull = useRef<Comparison>(undefined)
  const fullLive = matchesFull(fullResult.data)
  const currentIsFull = Boolean(fresh && matchesFull(fresh))
  if (fullLive && fullResult.data) retainedFull.current = fullResult.data
  if (currentIsFull && fresh) retainedFull.current = fresh
  const reusableFull =
    needsFullRace &&
    !fullLive &&
    !fullResult.failed &&
    matchesFull(retainedFull.current)
      ? retainedFull.current
      : undefined
  const fullRace = currentIsFull ? fresh : fullLive ? fullResult.data : reusableFull
  const fullRaceFailed = Boolean(needsFullRace && fullResult.failed && !fullRace)
  const failed = Boolean(catalog.failed || (known && (roster.failed || result.failed || (result.data && !live))))
  const settled = Boolean(catalog.data || catalog.failed)
  const empty = settled && Boolean(races && (!race || (drivers && drivers.length < 2)))
  const navigate = (changes: Partial<Selection>) => {
    const next = changes.race
      ? new URLSearchParams({ race: changes.race })
      : selection
        ? queryFor({ ...selection, ...changes })
        : new URLSearchParams()
    history.pushState(null, '', `?${next}`)
    setSearch(location.search)
  }

  return {
    races,
    race,
    drivers,
    selection,
    comparison,
    fullRace,
    fullRaceFailed,
    classification,
    shareUrl,
    navigate,
    empty,
    failed,
    preview,
    retry: () => setAttempt((value) => value + 1)
  }
}

// An even sample can put the median halfway between two milliseconds.
const decimalSeconds = (ms: number) => (ms / 1000).toFixed(Number.isInteger(ms) ? 3 : 4)
export const time = (ms: number | null) =>
  ms === null
    ? '—'
    : `${Math.floor(ms / 60000)}:${ms % 60000 < 10000 ? '0' : ''}${decimalSeconds(ms % 60000)}`
export const seconds = (ms: number) => `${decimalSeconds(ms)}s`
export const neutralizationLabel = (kind: Neutralized) => (kind === 'sc' ? 'SC' : kind === 'vsc' ? 'VSC' : null)
export const sampleLabel = (included: boolean, neutralized: Neutralized) => {
  const sample = included ? 'Included' : 'Excluded'
  const mark = neutralizationLabel(neutralized)
  return mark ? `${sample} · ${mark}` : sample
}
