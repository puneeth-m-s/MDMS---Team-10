import http from './http'

export interface ZoneMapRow {
  zoneId: string
  zoneName: string
  location: string
  status: 'Active' | 'Deactivated'
  latitude: number | null
  longitude: number | null
  users: number
  monthKwh: number
  month: string // "2026-11"
  criticalAlerts: number
}

export async function getZoneMap(): Promise<ZoneMapRow[]> {
  const response = await http.get<ZoneMapRow[]>('/stats/zone-map')
  return response.data
}