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
type CarriedPair = { race: string; driverA?: string; driverB?: string }

export const racesApi = `${(import.meta.env.VITE_API_BASE_URL || 'http://localhost:5050').replace(/\/$/, '')}/api/races`
export const initialRace = 'italy-2024'
export const defaultDrivers = { driverA: 16, driverB: 81 }

const numericId = (value: string) => /^\d+$/.test(value)

export const driverCode = (drivers: Driver[] | undefined, number: number | undefined) =>
  drivers?.find((driver) => driver.number === number)?.code

export const absentCodes = (drivers: Driver[], codes: (string | undefined)[]) =>
  codes.flatMap((code) => (code && !drivers.some((driver) => driver.code === code) ? [code] : []))

export const missingPairMessage = (codes: string[]) => {
  if (!codes.length) return ''
  if (codes.length === 1) return `${codes[0]} is not in this race.`
  return `${codes.slice(0, -1).join(', ')} and ${codes[codes.length - 1]} are not in this race.`
}

export const raceLabel = (item: { name: string; year: number }) =>
  item.name.includes(String(item.year)) ? item.name : `${item.name} ${item.year}`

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

// Resolve a raw query value to a driver that is actually in this race. Missing codes
// stay unresolved here so the other side can keep its slot.
const findDriver = (drivers: Driver[] | undefined, raw: string | null, preferred?: number) => {
  if (!drivers?.length) return undefined
  if (raw && numericId(raw)) return drivers.find((driver) => driver.number === Number(raw))
  if (raw) return drivers.find((driver) => driver.code === raw.toUpperCase())
  if (preferred !== undefined) return drivers.find((driver) => driver.number === preferred)
  return undefined
}

const firstOther = (drivers: Driver[] | undefined, exclude?: number) =>
  drivers?.find((driver) => driver.number !== exclude)

// A present code keeps its slot. Only a missing side falls back to the first driver
// that is not the kept one, so RIC–LEC → Belgium becomes X–LEC, not LEC–PIA.
const resolvePair = (
  drivers: Driver[] | undefined,
  rawA: string | null,
  rawB: string | null,
  preferredA: number,
  preferredB: number
) => {
  let driverA = findDriver(drivers, rawA, rawA ? undefined : preferredA)?.number
  let driverB = findDriver(drivers, rawB, rawB ? undefined : preferredB)?.number
  if (driverA !== undefined && driverB !== undefined && driverA !== driverB) return { driverA, driverB }
  if (driverA !== undefined) {
    driverB = firstOther(drivers, driverA)?.number
    return { driverA, driverB }
  }
  if (driverB !== undefined) {
    driverA = firstOther(drivers, driverB)?.number
    return { driverA, driverB }
  }
  driverA = firstOther(drivers)?.number
  driverB = firstOther(drivers, driverA)?.number
  return { driverA, driverB }
}

export const useComparison = () => {
  const [search, setSearch] = useState(location.search)
  const [attempt, setAttempt] = useState(0)
  const [missing, setMissing] = useState<string[]>([])
  const retained = useRef<Comparison>(undefined)
  const carried = useRef<CarriedPair>(undefined)
  useEffect(() => {
    const handleBack = () => setSearch(location.search)
    window.addEventListener('popstate', handleBack)
    return () => window.removeEventListener('popstate', handleBack)
  }, [])

  const params = new URLSearchParams(search)
  const raceId = params.get('race') || initialRace
  const saved = useResource<Demo>('/demo.json', 0).data
  const catalog = useResource<Race[]>(racesApi, attempt)
  const races = catalog.data ?? saved?.races
  const race = races?.find((item) => item.id === raceId)
  const known = Boolean(race)
  const path = `${racesApi}/${encodeURIComponent(raceId)}`
  const roster = useResource<Driver[]>(known ? `${path}/drivers` : undefined, attempt)
  const demo =
    saved?.comparison.race.id === raceId && saved.comparison.race.source === race?.source ? saved : undefined
  const drivers = roster.data ?? demo?.drivers
  const { driverA, driverB } = resolvePair(
    drivers,
    params.get('driverA'),
    params.get('driverB'),
    defaultDrivers.driverA,
    defaultDrivers.driverB
  )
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
  const failed = Boolean(catalog.failed || (known && (roster.failed || result.failed || (result.data && !live))))
  const settled = Boolean(catalog.data || catalog.failed)
  const empty = settled && Boolean(races && (!race || (drivers && drivers.length < 2)))

  useEffect(() => {
    const pending = carried.current
    if (!pending || pending.race !== raceId) {
      if (pending && pending.race !== raceId) {
        carried.current = undefined
        setMissing([])
      }
      return
    }
    if (!drivers) return
    setMissing(absentCodes(drivers, [pending.driverA, pending.driverB]))
  }, [drivers, raceId])

  useEffect(() => {
    if (!selection) return
    const rawA = params.get('driverA')
    const rawB = params.get('driverB')
    if ((!rawA || numericId(rawA)) && (!rawB || numericId(rawB))) return
    const next = queryFor(selection).toString()
    if (location.search.slice(1) === next) return
    history.replaceState(null, '', `?${next}`)
    setSearch(location.search)
  }, [selection, search])

  const navigate = (changes: Partial<Selection>) => {
    const keepPair = Boolean(changes.race && changes.driverA === undefined && changes.driverB === undefined)
    if (keepPair && changes.race) {
      const codeA = driverCode(drivers, selection?.driverA)
      const codeB = driverCode(drivers, selection?.driverB)
      carried.current = { race: changes.race, driverA: codeA, driverB: codeB }
      setMissing([])
      const next = new URLSearchParams({ race: changes.race })
      if (codeA) next.set('driverA', codeA)
      if (codeB) next.set('driverB', codeB)
      if (selection) next.set('filtered', String(selection.filtered))
      history.pushState(null, '', `?${next}`)
      setSearch(location.search)
      return
    }
    carried.current = undefined
    setMissing([])
    if (changes.race) {
      const target = races?.find((item) => item.id === changes.race)
      const next = queryFor({
        race: changes.race,
        driverA: changes.driverA ?? selection?.driverA ?? defaultDrivers.driverA,
        driverB: changes.driverB ?? selection?.driverB ?? defaultDrivers.driverB,
        from: changes.from ?? 1,
        to: changes.to ?? target?.totalLaps ?? selection?.to ?? 1,
        filtered: changes.filtered ?? selection?.filtered ?? true
      })
      history.pushState(null, '', `?${next}`)
      setSearch(location.search)
      return
    }
    const next = selection ? queryFor({ ...selection, ...changes }) : new URLSearchParams()
    history.pushState(null, '', `?${next}`)
    setSearch(location.search)
  }

  return {
    races,
    race,
    drivers,
    selection,
    comparison,
    classification,
    shareUrl,
    navigate,
    empty,
    failed,
    preview,
    missing,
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
