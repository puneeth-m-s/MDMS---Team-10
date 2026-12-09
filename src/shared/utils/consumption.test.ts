import { describe, expect, it } from 'vitest'
import { groupConsumption, latestDate, previousAnchor, type ConsumptionInput } from './consumption'

describe('consumption grouping', () => {
  const sample: ConsumptionInput[] = [
    { timestamp: '2026-11-10T01:00:00Z', consumption: 1.5 },
    { timestamp: '2026-11-10T01:30:00Z', consumption: 2.5 },
    { timestamp: '2026-11-11T10:00:00Z', consumption: 5.0 },
  ]

  it('groups hourly points into 24 hour buckets for day range', () => {
    const buckets = groupConsumption(sample, 'day', new Date('2026-11-10T00:00:00Z'))
    expect(buckets).toHaveLength(24)
    expect(buckets[1].value).toBe(4)
    expect(buckets[10].value).toBe(0)
  })

  it('groups points into 7 weekday buckets for week range', () => {
    const buckets = groupConsumption(sample, 'week', new Date('2026-11-11T00:00:00Z'))
    expect(buckets).toHaveLength(7)
    expect(buckets.reduce((sum, b) => sum + b.value, 0)).toBe(9)
  })

  it('groups points into 5 week buckets for month range and 12 months for year range', () => {
    const monthBuckets = groupConsumption(sample, 'month', new Date('2026-11-10T00:00:00Z'))
    expect(monthBuckets).toHaveLength(5)
    expect(monthBuckets[1].value).toBe(9)

    const yearBuckets = groupConsumption(sample, 'year', new Date('2026-11-10T00:00:00Z'))
    expect(yearBuckets).toHaveLength(12)
    expect(yearBuckets[10].value).toBe(9)
  })

  it('finds latestDate and previousAnchor', () => {
    const latest = latestDate(sample)
    expect(latest.toISOString()).toBe('2026-11-11T10:00:00.000Z')
    expect(previousAnchor('day', latest).toISOString().slice(0, 10)).toBe('2026-11-10')
  })
})
