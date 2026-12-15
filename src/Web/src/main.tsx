import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import { useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowLeftRight, Check, ChevronDown, Flag, Link2, LoaderCircle, RotateCcw, Timer } from 'lucide-react'
import { initialRace, seconds, time, useComparison, type Comparison, type Series } from './data'
import { Analysis, Filters } from './Analysis'

type Dashboard = ReturnType<typeof useComparison>

const Share = ({ url }: { url: string }) => {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  useEffect(() => {
    if (status !== 'copied') return
    const timeout = setTimeout(() => setStatus('idle'), 2500)
    return () => clearTimeout(timeout)
  }, [status])
  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setStatus('copied')
    } catch {
      setStatus('manual')
    }
  }
  return (
    <div className="relative">
      <button className="action" onClick={handleShare} aria-live="polite">
        {status === 'copied' ? (
          <>
            <Check size={16} />
            Copied
          </>
        ) : (
          <>
            <Link2 size={16} />
            Share view
          </>
        )}
      </button>
      {status === 'manual' && (
        <input
          readOnly
          autoFocus
          aria-label="Copy view URL"
          value={url}
          onFocus={(event) => event.target.select()}
          onBlur={() => setStatus('idle')}
          className="panel absolute top-full right-0 z-30 mt-2 w-64 p-3 text-sm"
        />
      )}
    </div>
  )
}

const Picker = ({
  label,
  value,
  onChange,
  children,
  icon
}: {
  label: string
  value: string | number
  onChange: (value: string) => void
  children: ReactNode
  icon: ReactNode
}) => (
  <label className="panel relative flex min-w-0 items-center gap-3 px-4 py-3 hover:border-muted">
    {icon}
    <span className="min-w-0 grow">
      <span className="label block">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="block w-full appearance-none truncate bg-panel pt-1 pr-6 text-sm font-semibold sm:text-base"
      >
        {children}
      </select>
    </span>
    <ChevronDown size={16} className="pointer-events-none absolute right-4 text-muted" />
  </label>
)

const Controls = ({ races, race, drivers, selection, navigate }: Dashboard) => {
  if (!races?.length) return null
  const picker = (side: 'driverA' | 'driverB', label: string) => {
    if (!drivers || !selection) return null
    const selected = drivers.find((driver) => driver.number === selection[side])
    return (
      <Picker
        label={label}
        value={selection[side]}
        onChange={(value) => navigate({ [side]: Number(value) })}
        icon={
          <span
            className="h-9 w-1 shrink-0 rounded-full"
            style={{
              background:
                side === 'driverB'
                  ? `repeating-linear-gradient(${selected?.color} 0 4px, transparent 4px 7px)`
                  : selected?.color
            }}
          />
        }
      >
        {drivers.map((driver) => (
          <option
            key={driver.number}
            value={driver.number}
            disabled={driver.number === selection[side === 'driverA' ? 'driverB' : 'driverA']}
          >
            {driver.code} · {driver.name} · {driver.team}
          </option>
        ))}
      </Picker>
    )
  }
  return (
    <div className="grid items-center gap-2 md:grid-cols-[1.15fr_1fr_auto_1fr] md:gap-3">
      <Picker
        label="Race"
        value={race?.id ?? ''}
        onChange={(race) => navigate({ race })}
        icon={<Flag className="shrink-0 text-lime" size={20} />}
      >
        {!race && (
          <option value="" disabled>
            Choose a race
          </option>
        )}
        {races.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
            {!item.name.includes(String(item.year)) && ` ${item.year}`}
          </option>
        ))}
      </Picker>
      {picker('driverA', 'Driver A')}
      {selection && (
        <button
          className="action z-10 my-1 h-10 w-10 justify-self-center rounded-full p-0 md:my-0 md:justify-self-auto"
          aria-label="Swap drivers"
          onClick={() => navigate({ driverA: selection.driverB, driverB: selection.driverA })}
        >
          <ArrowLeftRight size={17} className="rotate-90 md:rotate-0" />
        </button>
      )}
      {picker('driverB', 'Driver B')}
    </div>
  )
}

const DriverSummary = ({
  series,
  from,
  to,
  dashed
}: {
  series: Series
  from: number
  to: number
  dashed?: boolean
}) => {
  const stops = series.pits.filter((pit) => pit.lap >= from && pit.lap <= to).length
  return (
    <div className="panel @container relative isolate overflow-hidden px-3 py-4 sm:px-6 sm:py-5">
      <div
        className="absolute inset-x-0 top-0 h-[3px]"
        style={{
          background: dashed
            ? `repeating-linear-gradient(to right, ${series.color} 0 8px, transparent 8px 12px)`
            : series.color
        }}
      />
      <span
        aria-hidden
        className="absolute -right-1 -bottom-6 -z-10 hidden -skew-x-12 font-display text-9xl font-bold opacity-10 lg:block"
        style={{ color: series.color }}
      >
        {series.number}
      </span>
      <div className="flex flex-wrap items-center gap-x-3">
        <h2 className="heading">{series.code}</h2>
        <span className="text-xs text-muted">{series.team}</span>
      </div>
      <p className="mt-2 font-display text-[min(23cqw,3rem)] leading-none font-semibold tracking-wide">
        {time(series.medianMs)}
      </p>
      <p className="mt-2 text-xs text-muted">
        Median lap <span className="mx-1">·</span> {stops} {stops === 1 ? 'stop' : 'stops'}
      </p>
    </div>
  )
}

const Summary = ({ value }: { value: Comparison }) => {
  const { driverA, driverB, from, to, sampleSize, deltaMs } = value
  const faster = deltaMs !== null && deltaMs < 0 ? driverA : driverB
  return (
    <section
      aria-label="Pace summary"
      className="grid grid-cols-2 gap-2 md:grid-cols-[1fr_.85fr_1fr] md:gap-4"
    >
      <DriverSummary series={driverA} from={from} to={to} />
      <div className="panel col-span-2 row-start-2 flex flex-wrap items-center justify-between gap-2 bg-linear-to-b from-lime/5 to-transparent px-4 py-4 md:col-span-1 md:col-start-2 md:row-start-1 md:flex-col md:justify-center">
        <h2 className="label flex items-center gap-2">
          <Timer size={15} />
          Median delta
        </h2>
        <p className="flex items-baseline gap-2 font-display text-3xl leading-none font-semibold text-lime md:text-4xl">
          {deltaMs === null ? (
            'No common laps'
          ) : deltaMs === 0 ? (
            'Equal pace'
          ) : (
            <>
              <span className="text-xl">{faster.code}</span>
              {seconds(Math.abs(deltaMs))}
              <span className="text-lg">faster</span>
            </>
          )}
        </p>
        <p className="w-full text-xs text-muted md:text-center">
          {sampleSize} of {to - from + 1} laps included
        </p>
        {value.race.source === 'synthetic' && (
          <p className="w-full text-xs leading-5 text-amber-200 md:text-center">
            Simulated timing and tyre strategies, not race results.
          </p>
        )}
      </div>
      <DriverSummary series={driverB} from={from} to={to} dashed />
    </section>
  )
}

const App = () => {
  const dashboard = useComparison()
  const { comparison, selection, race, failed, preview, retry, empty, shareUrl } = dashboard
  return (
    <>
      <header className="border-b border-edge">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-8">
          <div className="flex -skew-x-12 items-center gap-2 font-display text-2xl leading-none font-bold sm:text-3xl">
            <svg
              aria-hidden
              width="36"
              height="24"
              viewBox="0 0 36 24"
              fill="currentColor"
              className="text-lime"
            >
              <path d="M0 2h12l8 10-8 10H0l8-10zm16 0h12l8 10-8 10H16l8-10z" />
            </svg>
            <span>
              RACE<span className="text-lime">PACE</span>
            </span>
          </div>
          {selection && <Share url={shareUrl} key={shareUrl} />}
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
          <h1 className="font-display text-4xl leading-none font-bold uppercase sm:text-5xl">
            Driver comparison
          </h1>
          {race && (
            <span
              className={`label rounded-md border px-3 py-1.5 ${race.source === 'synthetic' ? 'border-amber-400/30 bg-amber-400/10 text-amber-300' : 'border-edge'}`}
            >
              {race.source === 'synthetic' ? 'Synthetic data' : 'Data · OpenF1'}
            </span>
          )}
        </div>
        <Controls {...dashboard} />
        {(preview || failed) && (
          <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-muted">
            {preview && (
              <span>
                Saved example · {race?.name} · {comparison?.driverA.code} vs {comparison?.driverB.code} · Full
                race, filtered.
              </span>
            )}
            {failed ? (
              <>
                API unavailable.
                <button className="action" onClick={retry}>
                  <RotateCcw size={14} />
                  Retry
                </button>
              </>
            ) : (
              'Connecting to API…'
            )}
          </div>
        )}
        {comparison ? (
          <Summary value={comparison} />
        ) : (
          !failed && (
            <div
              role="status"
              className="panel flex min-h-36 items-center justify-center gap-3 p-12 text-muted"
            >
              {empty ? (
                <div className="text-center">
                  <p>{race ? 'This race does not have two drivers.' : 'This race is not in the demo.'}</p>
                  <button className="action mt-4" onClick={() => dashboard.navigate({ race: initialRace })}>
                    Open default comparison
                  </button>
                </div>
              ) : (
                <>
                  <LoaderCircle className="motion-safe:animate-spin" />
                  Loading race data…
                </>
              )}
            </div>
          )
        )}
        {race && selection && (
          <section className="panel p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="heading">Lap times</h2>
              <Filters value={{ ...selection, race }} navigate={dashboard.navigate} />
            </div>
            {comparison && <Analysis key={shareUrl} value={comparison} />}
          </section>
        )}
        {failed && !comparison && !empty && (
          <button className="action" onClick={() => dashboard.navigate({ race: initialRace })}>
            Open default comparison
          </button>
        )}
        <footer className="pt-4 text-xs leading-5 text-muted">
          Independent motorsport analysis. Not affiliated with Formula 1 or the FIA.
          {race?.source === 'openf1' && (
            <>
              {' '}
              Data provided by{' '}
              <a className="underline" href="https://openf1.org/">
                OpenF1
              </a>
              .
            </>
          )}
        </footer>
      </main>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
