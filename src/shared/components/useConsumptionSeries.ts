import { useEffect, useMemo, useState } from 'react'
import { fetchAll } from '../../services/fetchAll'
import { getAggregateConsumption, getZoneComparison, getZoneSeries, type ZoneSeriesRow } from '../../services/consumptionApi'
import type { ConsumptionPoint, HourlyReading, Reading } from '../types'
import { groupConsumption, latestDate, previousAnchor, type ChartRange, type ConsumptionInput } from '../utils/consumption'

const RANGES: ChartRange[] = ['day', 'week', 'month', 'year']
type Scope = ConsumptionPoint['scope']
const NO_INPUT: ConsumptionInput[] = []
const NO_ZONE_ROWS: ZoneSeriesRow[] = []
const MAX_CHART_POINTS = 60

function sinceDaysIso(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString()
}

function sinceDaysDate(days: number): string {
  return sinceDaysIso(days).slice(0, 10)
}

// Loads data whenever `key` or `refreshKey` changes. State is set only when the request finishes, never inside the effect body.
// `ready` means the data belongs to the current key; `data` keeps the last loaded value so charts don't flash empty.
function useLoaded<T>(key: string, load: () => Promise<T>, failMessage: string, refreshKey = 0) {
  const [state, setState] = useState<{ key: string; data: T | null; failed: boolean }>({ key: '', data: null, failed: false })

  useEffect(() => {
    if (!key) return
    let active = true
    load()
      .then((data) => { if (active) setState({ key, data, failed: false }) })
      .catch(() => { if (active) setState((previous) => ({ key, data: previous.data, failed: true })) })
    return () => { active = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refreshKey])

  const settled = state.key === key
  return {
    data: state.data,
    ready: Boolean(key) && settled && !state.failed,
    loading: Boolean(key) && !settled,
    error: key && settled && state.failed ? failMessage : '',
  }
}

// Day and Week are built from hourly values, Month and Year from daily values.
function buildPoints(hourly: ConsumptionInput[], daily: ConsumptionInput[], rangeName: string, chartDate: string, scope: Scope, scopeId: string): ConsumptionPoint[] {
  const lower = rangeName.toLowerCase() as ChartRange
  const key = RANGES.includes(lower) ? lower : 'week'
  const source = key === 'day' || key === 'week' ? hourly : daily
  const anchor = chartDate ? new Date(`${chartDate}T00:00:00Z`) : latestDate(source)
  const current = groupConsumption(source, key, anchor)
  const before = groupConsumption(source, key, previousAnchor(key, anchor))
  return current.slice(0, MAX_CHART_POINTS).map((bucket, index) => ({ id: `${key}-${index}`, scope, scopeId, range: key, period: bucket.label, value: bucket.value, previous: before[index]?.value ?? 0 }))
}

// One customer meter (bounded to last 15 days of hourly and 366 days of daily readings).
export function useConsumptionSeries(meterId: string, scopeId: string, rangeName: string, chartDate = '', refreshKey = 0) {
  const { data, ready, loading, error } = useLoaded(meterId, async () => {
    const [hours, days] = await Promise.all([
      fetchAll<HourlyReading>('hourlyReadings', { meterId, 'timestamp:gte': sinceDaysIso(15) }),
      fetchAll<Reading>('readings', { meterId, 'date:gte': sinceDaysDate(366) }),
    ])
    return {
      hourly: hours.map((row): ConsumptionInput => ({ timestamp: row.timestamp, consumption: row.consumption })),
      daily: days.map((row): ConsumptionInput => ({ timestamp: `${row.date.slice(0, 10)}T00:00:00Z`, consumption: row.difference })),
    }
  }, 'Could not load readings. Check that the API is running.', refreshKey)

  const hourly = ready && data ? data.hourly : NO_INPUT
  const daily = ready && data ? data.daily : NO_INPUT
  const points = useMemo(() => buildPoints(hourly, daily, rangeName, chartDate, 'user', scopeId), [hourly, daily, rangeName, chartDate, scopeId])
  return { points, loading, error }
}

// All meters a zone admin or the enterprise may see. zoneId is optional (enterprise only).
export function useAggregateSeries(rangeName: string, zoneId = '', chartDate = '', refreshKey = 0) {
  const { data, ready, loading, error } = useLoaded(`agg:${zoneId}`, async () => {
    const [hourly, daily] = await Promise.all([getAggregateConsumption('hour', zoneId), getAggregateConsumption('day', zoneId)])
    return { hourly, daily }
  }, 'Could not load consumption data. Check that the API is running.', refreshKey)

  const hourly = ready && data ? data.hourly : NO_INPUT
  const daily = ready && data ? data.daily : NO_INPUT
  const points = useMemo(() => buildPoints(hourly, daily, rangeName, chartDate, zoneId ? 'zone' : 'enterprise', zoneId || 'all'), [hourly, daily, rangeName, chartDate, zoneId])
  return { points, loading, error }
}

// Bars for the enterprise "average consumption by zone" chart. Reloads when refreshKey changes.
export function useZoneComparison(refreshKey = 0) {
  const { data, loading } = useLoaded('cmp', getZoneComparison, '', refreshKey)
  const points = useMemo<ConsumptionPoint[]>(
    () => (data ?? []).map((row) => ({ id: row.zoneId, scope: 'enterprise', scopeId: 'all', range: 'current', period: row.zoneName, zoneName: row.zoneName, value: row.value, previous: row.previous })),
    [data],
  )
  return { points, loading }
}

export interface ZoneSummary { zoneName: string; value: number; previous: number }

// Zone-by-zone comparison for Day, Week, Month or Year: grouped bars plus a summary per zone.
export function useZoneReport(rangeName: string, chartDate = '', refreshKey = 0) {
  const { data, ready, loading, error } = useLoaded('zone-report', async () => {
    const [hourly, daily] = await Promise.all([getZoneSeries('hour'), getZoneSeries('day')])
    return { hourly, daily }
  }, 'Could not load the zone comparison. Check that the API is running.', refreshKey)

  const hourly = ready && data ? data.hourly : NO_ZONE_ROWS
  const daily = ready && data ? data.daily : NO_ZONE_ROWS

  // const { points, summary } = useMemo(() => {
    const { points, summary, anchor } = useMemo(() => {
    const lower = rangeName.toLowerCase() as ChartRange
    const key = RANGES.includes(lower) ? lower : 'month'
    const source = key === 'day' || key === 'week' ? hourly : daily
    const anchor = chartDate ? new Date(`${chartDate}T00:00:00Z`) : latestDate(source)
    const before = previousAnchor(key, anchor)
    const zones = [...new Set([...hourly, ...daily].map((row) => row.zoneName))].sort()
    const points: ConsumptionPoint[] = []
    const summary: ZoneSummary[] = []
    for (const zone of zones) {
      const rows = source.filter((row) => row.zoneName === zone)
      const current = groupConsumption(rows, key, anchor)
      const previous = groupConsumption(rows, key, before)
      current.forEach((bucket, index) => points.push({ id: `${zone}-${index}`, scope: 'enterprise', scopeId: 'all', range: key, period: bucket.label, zoneName: zone, value: bucket.value, previous: previous[index]?.value ?? 0 }))
      summary.push({ zoneName: zone, value: Math.round(current.reduce((sum, b) => sum + b.value, 0) * 10) / 10, previous: Math.round(previous.reduce((sum, b) => sum + b.value, 0) * 10) / 10 })
    }
        return { points, summary, anchor }
  }, [rangeName, chartDate, hourly, daily])

    return { points, summary, anchor, loading, error }
}