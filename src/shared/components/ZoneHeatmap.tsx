import { useMemo, useState } from 'react'
import { useZoneReport } from './useConsumptionSeries'
import { EmptyState, Loader } from './ui'

type HeatRange = 'Month' | 'Year'
const RANGES: Array<{ value: HeatRange; label: string }> = [{ value: 'Month', label: 'This month' }, { value: 'Year', label: 'This year' }]

// Darker green means more consumption. Cells without usage stay neutral.
const cellColour = (ratio: number, value: number) => (value <= 0 ? 'rgba(127, 127, 127, 0.14)' : `rgba(20, 132, 95, ${(0.14 + 0.86 * ratio).toFixed(2)})`)

export function ZoneHeatmap() {
  const [range, setRange] = useState<HeatRange>('Month')
  const { points, summary, anchor, loading, error } = useZoneReport(range)

  const view = useMemo(() => {
    const periods = [...new Set(points.map((point) => point.period))]
    const values = new Map(points.map((point) => [`${point.zoneName}|${point.period}`, point.value]))
    const zones = [...summary].sort((a, b) => b.value - a.value)
    const max = Math.max(0, ...points.map((point) => point.value))
    return { periods, values, zones, max }
  }, [points, summary])

  const periodName = range === 'Month' ? anchor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : String(anchor.getUTCFullYear())

  return <>
    <div className="chart-head">
      <div><h2>Zone consumption heat-map</h2><p>Which zones use the most energy · {periodName} (newest readings)</p></div>
      <div className="range-toggle" aria-label="Heat-map period">{RANGES.map((item) => <button type="button" key={item.value} className={range === item.value ? 'selected' : ''} onClick={() => setRange(item.value)}>{item.label}</button>)}</div>
    </div>
    {loading ? <Loader /> : error ? <EmptyState title="Could not load data" message={error} /> : view.zones.length === 0 ? <EmptyState title="No consumption data" /> : <>
      <div className="heatmap-scroll"><table className="heatmap">
        <thead><tr><th>Zone</th>{view.periods.map((period) => <th key={period}>{period}</th>)}<th className="heatmap-total">Total</th></tr></thead>
        <tbody>{view.zones.map((zone, index) => <tr key={zone.zoneName}>
          <th scope="row"><span className="heatmap-rank">{index + 1}</span>{zone.zoneName}</th>
          {view.periods.map((period) => {
            const value = view.values.get(`${zone.zoneName}|${period}`) ?? 0
            const ratio = view.max > 0 ? value / view.max : 0
            return <td key={period} title={`${zone.zoneName} · ${period}: ${value.toLocaleString('en-IN')} kWh`} style={{ background: cellColour(ratio, value), color: ratio > 0.55 ? '#ffffff' : undefined }}>{Math.round(value).toLocaleString('en-IN')}</td>
          })}
          <td className="heatmap-total">{zone.value.toLocaleString('en-IN')} kWh</td>
        </tr>)}</tbody>
      </table></div>
      <div className="heatmap-legend"><span>Low</span><i /><span>High</span></div>
    </>}
  </>
}