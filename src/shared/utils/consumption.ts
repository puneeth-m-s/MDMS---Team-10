// Turns hourly readings into the bars of a chart. Pure functions: no API calls, no React.
// All dates are treated as UTC, because the timestamps from the API end in "Z".

export type ChartRange = 'day' | 'week' | 'month' | 'year'
export interface ConsumptionInput { timestamp: string; consumption: number }
export interface Bucket { label: string; value: number }

const DAY_MS = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const startOfUtcDay = (date: Date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())

// Day = 24 hours of that date. Week = Monday to Sunday containing the date.
// Month = week 1 (days 1-7) to week 5 (days 29-end). Year = Jan to Dec of that year.
export function groupConsumption(points: ConsumptionInput[], range: ChartRange, anchor: Date): Bucket[] {
  const year = anchor.getUTCFullYear()
  const month = anchor.getUTCMonth()
  const dayStart = startOfUtcDay(anchor)
  const monday = dayStart - ((anchor.getUTCDay() + 6) % 7) * DAY_MS

  let labels: string[]
  let indexOf: (time: Date) => number

  if (range === 'day') {
    labels = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, '0')}:00`)
    indexOf = (time) => (startOfUtcDay(time) === dayStart ? time.getUTCHours() : -1)
  } else if (range === 'week') {
    labels = WEEKDAYS.map((name, i) => `${name} ${new Date(monday + i * DAY_MS).getUTCDate()}`)
    indexOf = (time) => {
      const index = Math.floor((startOfUtcDay(time) - monday) / DAY_MS)
      return index >= 0 && index < 7 ? index : -1
    }
  } else if (range === 'month') {
    labels = ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5']
    indexOf = (time) => (time.getUTCFullYear() === year && time.getUTCMonth() === month ? Math.min(4, Math.floor((time.getUTCDate() - 1) / 7)) : -1)
  } else {
    labels = MONTHS
    indexOf = (time) => (time.getUTCFullYear() === year ? time.getUTCMonth() : -1)
  }

  const totals = labels.map(() => 0)
  for (const point of points) {
    const time = new Date(point.timestamp)
    if (Number.isNaN(time.getTime())) continue
    const index = indexOf(time)
    if (index >= 0) totals[index] += point.consumption
  }
  return labels.map((label, i) => ({ label, value: Math.round(totals[i] * 100) / 100 }))
}

// The newest reading's date. Used as the default date, so the chart opens on data that exists.
export function latestDate(points: ConsumptionInput[]): Date {
  let newest = 0
  for (const point of points) {
    const time = new Date(point.timestamp).getTime()
    if (!Number.isNaN(time) && time > newest) newest = time
  }
  return newest > 0 ? new Date(newest) : new Date()
}
// The same period one step earlier: yesterday, last week, last month, last year.
export function previousAnchor(range: ChartRange, anchor: Date): Date {
  const date = new Date(anchor)
  if (range === 'day') date.setUTCDate(date.getUTCDate() - 1)
  else if (range === 'week') date.setUTCDate(date.getUTCDate() - 7)
  else if (range === 'month') { date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() - 1) }
  else date.setUTCFullYear(date.getUTCFullYear() - 1)
  return date
}