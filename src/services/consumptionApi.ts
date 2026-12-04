import http from './http'
import type { ConsumptionInput } from '../shared/utils/consumption'

// Totals across all meters the logged-in role may see (a zone admin's zone, or everything for the enterprise).
export async function getAggregateConsumption(granularity: 'hour' | 'day', zoneId = ''): Promise<ConsumptionInput[]> {
  const response = await http.get<ConsumptionInput[]>('/stats/consumption', { params: { granularity, ...(zoneId ? { zoneId } : {}) } })
  return response.data
}

export interface ZoneComparisonRow { zoneId: string; zoneName: string; value: number; previous: number }

// Average kWh per meter for each zone: the latest 30 days against the 30 days before.
export async function getZoneComparison(): Promise<ZoneComparisonRow[]> {
  const response = await http.get<ZoneComparisonRow[]>('/stats/zone-comparison')
  return response.data
}

export interface ZoneSeriesRow { zoneName: string; timestamp: string; consumption: number }

// Totals per zone, per hour or per day, for the enterprise comparison report.
export async function getZoneSeries(granularity: 'hour' | 'day'): Promise<ZoneSeriesRow[]> {
  const response = await http.get<ZoneSeriesRow[]>('/stats/zone-series', { params: { granularity } })
  return response.data
}