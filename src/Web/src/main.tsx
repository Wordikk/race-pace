import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './style.css'
import { createRoot } from 'react-dom/client'
import { LoaderCircle, RotateCcw } from 'lucide-react'
import { defaultDrivers, driverCode, initialRace, missingPairMessage, sourceLabel, useComparison } from './data'
import { Analysis } from './components/analysis/Analysis'
import { Filters } from './components/analysis/Filters'
import { chartMethod } from './components/analysis/method'
import { ClassificationCard } from './components/classification/Classification'
import { Controls } from './components/controls/Controls'
import { HeldView, useHeldDashboard } from './components/layout/HeldView'
import { Notice } from './components/layout/Notice'
import { StableSlot } from './components/layout/StableSlot'
import { SamePair } from './components/same-pair/SamePair'
import { HeaderActions } from './components/layout/HeaderActions'
import { Summary } from './components/summary/Summary'
import { InfoTip } from './components/tooltip/InfoTip'

const App = () => {
  const dashboard = useHeldDashboard(useComparison())
  const {
    comparison,
    classification,
    selection,
    race,
    selectedRace,
    drivers,
    races,
    failed,
    preview,
    retry,
    empty,
    shareUrl,
    missing,
    ready,
    stale,
    gapSource,
    fullRace,
    fullRaceFailed
  } = dashboard
  const reserve = !comparison && !failed && !empty
  const openDefault = () =>
    dashboard.navigate({
      race: initialRace,
      driverA: defaultDrivers.driverA,
      driverB: defaultDrivers.driverB,
      from: 1,
      filtered: true
    })
  const codeA = driverCode(drivers, selection?.driverA)
  const codeB = driverCode(drivers, selection?.driverB)
  return (
    <>
      <header className="border-b border-edge">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <div className="flex min-w-0 -skew-x-12 items-center gap-2 font-display text-2xl leading-none font-bold sm:text-3xl">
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
          {selection && <HeaderActions url={shareUrl} comparison={comparison} ready={ready} />}
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-4 px-4 py-6 [overflow-anchor:none] sm:px-8 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
          <h1 className="font-display text-4xl leading-none font-bold uppercase sm:text-5xl">
            Driver comparison
          </h1>
          {race && (
            <span
              className={`label rounded-md border px-3 py-1.5 ${race.source === 'synthetic' ? 'border-amber-400/30 bg-amber-400/10 text-amber-300' : 'border-edge'}`}
            >
              {sourceLabel(race.source)}
            </span>
          )}
        </div>
        <Controls {...dashboard} race={selectedRace} />
        {missing.length > 0 && <Notice>{missingPairMessage(missing)}</Notice>}
        <HeldView stale={stale}>
          <StableSlot reserve={reserve}>
            {(preview || failed) && (
              <div role="status" className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">
                {preview && (
                  <span>
                    Saved example · {race?.name} · {comparison?.driverA.code} vs {comparison?.driverB.code} · Full
                    race, Clean laps on.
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
                  className="panel flex h-full min-h-36 items-center justify-center gap-3 p-12 text-muted"
                >
                  {empty ? (
                    <div className="text-center">
                      <p>{race ? 'This race does not have two drivers.' : 'This race is not in the demo.'}</p>
                      <button className="action mt-4" onClick={openDefault}>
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
          </StableSlot>
          {races && race && selection && codeA && codeB && (
            <SamePair
              races={races}
              race={race}
              codeA={codeA}
              codeB={codeB}
              filtered={selection.filtered}
              onOpen={(raceId) => dashboard.navigate({ race: raceId })}
            />
          )}
          {classification && selection && (
            <ClassificationCard
              key={classification.race.id}
              value={classification}
              driverA={selection.driverA}
              driverB={selection.driverB}
              onCompare={dashboard.navigate}
            />
          )}
          {race && selection && (
            <section className="panel p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2 className="heading">{selection.chart === 'gap' ? 'Gap' : 'Lap times'}</h2>
                  <InfoTip
                    id="method"
                    label={selection.chart === 'gap' ? 'About the gap chart' : 'About lap times'}
                  >
                    {chartMethod(selection.chart)}
                  </InfoTip>
                </div>
                <Filters value={{ ...selection, race }} navigate={dashboard.navigate} />
              </div>
              <StableSlot reserve={reserve}>
                {comparison && (
                  <Analysis
                    key={`${comparison.race.id}-${comparison.driverA.number}-${comparison.driverB.number}`}
                    value={comparison}
                    fullRace={fullRace}
                    fullRaceFailed={fullRaceFailed}
                    onSelectStint={(from, to) => dashboard.navigate({ from, to })}
                    chart={selection.chart}
                    gapSource={gapSource}
                    gapFrom={selection.from}
                    gapTo={selection.to}
                    onChart={(chart) => dashboard.navigate({ chart })}
                  />
                )}
              </StableSlot>
            </section>
          )}
          {failed && !comparison && !empty && (
            <button className="action" onClick={openDefault}>
              Open default comparison
            </button>
          )}
        </HeldView>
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
