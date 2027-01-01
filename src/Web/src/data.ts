import { useEffect, useRef, useState } from 'react'
import type { Chart } from './components/analysis/gap'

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
  chart: Chart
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

const pageQuery = (selection: Selection) => {
  const query = new URLSearchParams({
    race: selection.race,
    driverA: String(selection.driverA),
    driverB: String(selection.driverB),
    from: String(selection.from),
    to: String(selection.to),
    filtered: String(selection.filtered)
  })
  if (selection.chart === 'gap') query.set('chart', 'gap')
  return query
}

const apiQuery = (selection: Selection) => {
  const query = pageQuery(selection)
  query.delete('race')
  query.delete('chart')
  return query
}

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
  const chart: Chart = params.get('chart') === 'gap' ? 'gap' : 'laps'
  const selection =
    race && driverA !== undefined && driverB !== undefined
      ? {
          race: raceId,
          driverA,
          driverB,
          from,
          to: Math.max(from, lap('to', race.totalLaps)),
          filtered: params.get('filtered') !== 'false',
          chart
        }
      : undefined
  const query = selection && apiQuery(selection)
  const shareUrl = selection ? `${location.origin}${location.pathname}?${pageQuery(selection)}` : ''
  const result = useResource<Comparison>(query && `${path}/compare?${query}`, attempt)
  const needGapPrefix = Boolean(selection && chart === 'gap' && selection.from > 1)
  const gapQuery =
    needGapPrefix && selection
      ? new URLSearchParams({
          driverA: String(selection.driverA),
          driverB: String(selection.driverB),
          from: '1',
          to: String(selection.to),
          filtered: 'false'
        })
      : undefined
  const gapResult = useResource<Comparison>(gapQuery && `${path}/compare?${gapQuery}`, attempt)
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
      ? apiQuery({ ...selection, from: 1, to: race.totalLaps })
      : undefined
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
  // Keep the last live comparison so a later race switch never falls back to the
  // saved Italy example while the API is still answering.
  if (live && result.data) retained.current = result.data
  const preview = Boolean(!live && !retained.current && matches(demo?.comparison))
  const fresh = live ? result.data : preview ? demo?.comparison : undefined
  // Keep the last live comparison for this race until the next one arrives, so the
  // page height stays put while a classification click loads the new pair.
  const reusable =
    !fresh &&
    !result.failed &&
    retained.current?.race.id === raceId &&
    retained.current.race.source === race?.source
      ? retained.current
      : undefined
  const comparison = fresh ?? reusable
  const retainedFull = useRef<Comparison>(undefined)
  const retainedGap = useRef<Comparison>(undefined)
  const fullLive = matchesFull(fullResult.data)
  const currentIsFull = Boolean(fresh && matchesFull(fresh))
  if (fullLive && fullResult.data) retainedFull.current = fullResult.data
  if (currentIsFull && fresh) retainedFull.current = fresh
  const reusableFull =
    !fullLive &&
    !fullResult.failed &&
    matchesFull(retainedFull.current)
      ? retainedFull.current
      : undefined
  const fullRace = currentIsFull ? fresh : fullLive ? fullResult.data : reusableFull
  const fullRaceFailed = Boolean(needsFullRace && fullResult.failed && !fullRace)
  const gapLive =
    gapResult.data &&
    selection &&
    gapResult.data.race.id === raceId &&
    gapResult.data.driverA.number === driverA &&
    gapResult.data.driverB.number === driverB &&
    gapResult.data.from === 1 &&
    gapResult.data.to === selection.to
      ? gapResult.data
      : undefined
  const samePair = (value?: Comparison) =>
    Boolean(
      value &&
        selection &&
        race &&
        value.race.id === selection.race &&
        value.race.source === race.source &&
        value.driverA.number === selection.driverA &&
        value.driverB.number === selection.driverB
    )
  const coversGap = (value?: Comparison) =>
    Boolean(samePair(value) && value && selection && value.from === 1 && value.to >= selection.to)
  const liveGap =
    chart !== 'gap' || !selection
      ? undefined
      : selection.from === 1 && fresh && fresh.from === 1 && samePair(fresh)
        ? fresh
        : gapLive
  if (liveGap) retainedGap.current = liveGap
  const gapFailed = Boolean(needGapPrefix && gapResult.failed)
  const heldGap =
    chart === 'gap' && !liveGap && !gapFailed && !result.failed
      ? coversGap(retainedGap.current)
        ? retainedGap.current
        : coversGap(fullRace)
          ? fullRace
          : undefined
      : undefined
  const gapSource = liveGap ?? heldGap
  const gapHeld = Boolean(
    !result.failed &&
      gapSource &&
      selection &&
      (!fresh || !liveGap || fresh.from !== selection.from || fresh.to !== selection.to)
  )
  const ready = Boolean(fresh)
  const failed = Boolean(
    catalog.failed ||
      (known && (roster.failed || result.failed || (result.data && !live) || (needGapPrefix && gapResult.failed)))
  )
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
    const next = pageQuery(selection).toString()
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
      if (selection?.chart === 'gap') next.set('chart', 'gap')
      history.pushState(null, '', `?${next}`)
      setSearch(location.search)
      return
    }
    carried.current = undefined
    setMissing([])
    if (changes.race) {
      const target = races?.find((item) => item.id === changes.race)
      const next = pageQuery({
        race: changes.race,
        driverA: changes.driverA ?? selection?.driverA ?? defaultDrivers.driverA,
        driverB: changes.driverB ?? selection?.driverB ?? defaultDrivers.driverB,
        from: changes.from ?? 1,
        to: changes.to ?? target?.totalLaps ?? selection?.to ?? 1,
        filtered: changes.filtered ?? selection?.filtered ?? true,
        chart: changes.chart ?? selection?.chart ?? 'laps'
      })
      history.pushState(null, '', `?${next}`)
      setSearch(location.search)
      return
    }
    const next = selection ? pageQuery({ ...selection, ...changes }) : new URLSearchParams()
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
    gapSource,
    gapHeld,
    shareUrl,
    navigate,
    empty,
    failed,
    preview,
    missing,
    ready,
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
export const sourceLabel = (source: Race['source']) => (source === 'synthetic' ? 'Synthetic data' : 'Data · OpenF1')
export const neutralizationLabel = (kind: Neutralized) => (kind === 'sc' ? 'SC' : kind === 'vsc' ? 'VSC' : null)
export const sampleLabel = (included: boolean, neutralized: Neutralized) => {
  const sample = included ? 'Included' : 'Excluded'
  const mark = neutralizationLabel(neutralized)
  return mark ? `${sample} · ${mark}` : sample
}
