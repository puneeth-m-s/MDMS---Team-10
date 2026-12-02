import type { ConsumptionPoint, HourlyReading, Reading } from '../types'

export type ConsumptionRange = 'Day' | 'Week' | 'Month' | 'Year'

function latestDate(readings: Reading[], hourly: HourlyReading[]) {
  const daily = readings.map((reading) => reading.date).sort().at(-1)
  const hourlyDate = hourly.map((reading) => reading.timestamp.slice(0, 10)).sort().at(-1)
  return [daily, hourlyDate].filter((value): value is string => Boolean(value)).sort().at(-1) ?? ''
}

function dateKeys(start: Date, count: number) {
  return Array.from({ length: count }, (_, offset) => {
    const date = new Date(start)
    date.setUTCDate(date.getUTCDate() + offset)
    return date.toISOString().slice(0, 10)
  })
}

export function buildConsumptionSeries(
  readings: Reading[],
  hourlyReadings: HourlyReading[],
  scope: ConsumptionPoint['scope'],
  scopeId: string,
  range: ConsumptionRange,
  startDate?: string,
  endDate?: string,
): ConsumptionPoint[] {
  const latest = endDate || latestDate(readings, hourlyReadings)
  if (!latest) return []
  const rangeKey = range.toLowerCase() as ConsumptionPoint['range']
  const makePoint = (period: string, value: number, key: string): ConsumptionPoint => ({
    id: `${scope}-${scopeId}-${rangeKey}-${key}`, scope, scopeId, range: rangeKey, period, value: Number(value.toFixed(2)),
  })

  if (range === 'Day') {
    const target = latest.slice(0, 10)
    const dailyRecords = hourlyReadings.filter((reading) => reading.timestamp.slice(0, 10) === target)
    if (!dailyRecords.length) return []
    const byHour = new Map<number, number>()
    dailyRecords.forEach((reading) => {
      const hour = new Date(reading.timestamp).getUTCHours()
      byHour.set(hour, (byHour.get(hour) ?? 0) + reading.consumption)
    })
    return Array.from({ length: 24 }, (_, hour) => makePoint(`${String(hour).padStart(2, '0')}:00`, byHour.get(hour) ?? 0, `${target}-${hour}`))
  }

  const dailyTotals = new Map<string, number>()
  readings.forEach((reading) => {
    if ((!startDate || reading.date >= startDate) && (!endDate || reading.date <= endDate)) {
      dailyTotals.set(reading.date, (dailyTotals.get(reading.date) ?? 0) + reading.difference)
    }
  })

  if (range === 'Week') {
    const target = new Date(`${latest.slice(0, 10)}T00:00:00Z`)
    target.setUTCDate(target.getUTCDate() - 6)
    return dateKeys(target, 7).map((date) => {
      const label = new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
      return makePoint(label, dailyTotals.get(date) ?? 0, date)
    })
  }

  if (range === 'Month') {
    const [year, month] = latest.slice(0, 7).split('-').map(Number)
    const totals = Array.from({ length: 5 }, () => 0)
    dailyTotals.forEach((value, date) => {
      const [recordYear, recordMonth, day] = date.split('-').map(Number)
      if (recordYear === year && recordMonth === month) totals[Math.min(4, Math.floor((day - 1) / 7))] += value
    })
    return totals.map((value, index) => makePoint(`Week ${index + 1}`, value, `${year}-${month}-${index + 1}`))
  }

  const targetYear = Number(latest.slice(0, 4))
  const totals = Array.from({ length: 12 }, () => 0)
  dailyTotals.forEach((value, date) => {
    const [year, month] = date.split('-').map(Number)
    if (year === targetYear) totals[month - 1] += value
  })
  return totals.map((value, index) => {
    const month = new Date(Date.UTC(targetYear, index, 1)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' })
    return makePoint(month, value, `${targetYear}-${index + 1}`)
  })
}
