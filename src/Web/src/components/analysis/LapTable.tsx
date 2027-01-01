import { Table2 } from 'lucide-react'
import { sampleLabel, time } from '../../data'
import { Compound } from '../tyres/Compound'
import type { Cursor } from './cursor'
import { compoundAt } from '../tyres/tyres'

export const LapTable = ({ value, lap, select }: Cursor) => (
  <details className="panel">
    <summary className="px-5 py-4 text-sm font-semibold">
      <Table2 size={16} className="mx-2 inline" />
      Lap data
    </summary>
    <div tabIndex={0} role="region" aria-label="Lap data" className="max-h-96 overflow-auto rounded-b-xl">
      <table className="w-full text-left text-sm whitespace-nowrap">
        <caption className="sr-only">
          Lap times and tyre compounds for each lap, whether the lap counts toward the median, and
          safety-car markings.
        </caption>
        <thead className="sticky top-0 bg-ink text-muted">
          <tr>
            {['Lap', value.driverA.code, value.driverB.code, 'Median count'].map((name) => (
              <th className="px-5 py-3" scope="col" key={name}>
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {value.driverA.laps.map((item, index) => (
            <tr key={item.lap} className={`border-t border-edge ${item.lap === lap ? 'bg-lime/10' : ''}`}>
              <th scope="row" className="px-5">
                <button
                  onClick={() => select(item.lap)}
                  aria-pressed={lap === item.lap}
                  className="py-3 text-lime underline"
                >
                  Lap {item.lap}
                </button>
              </th>
              {[value.driverA, value.driverB].map((driver) => {
                const compound = compoundAt(driver, item.lap)
                return (
                  <td className="px-5" key={driver.number}>
                    {time(driver.laps[index].timeMs)} <Compound name={compound} className="ml-2 text-xs" />
                  </td>
                )
              })}
              <td className="px-5">{sampleLabel(item.included, item.neutralized)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </details>
)
