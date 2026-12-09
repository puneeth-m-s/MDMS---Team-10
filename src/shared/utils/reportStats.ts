export type MeterSummary = { meterId: string; days: number; total: number; average: number; peak: number }

// Groups daily readings by meter and totals them. Pure, so it can be tested without the app.
export function summarizeByMeter(readings: Array<{ meterId: string; difference: number }>): MeterSummary[] {
  const groups = new Map<string, number[]>()
  for (const reading of readings) {
    const values = groups.get(reading.meterId)
    if (values) values.push(reading.difference)
    else groups.set(reading.meterId, [reading.difference])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([meterId, values]) => {
      const total = values.reduce((sum, value) => sum + value, 0)
      return { meterId, days: values.length, total, average: total / values.length, peak: Math.max(...values) }
    })
}