import { http } from './http'
import { toApiError } from './meterApi'

export type ZoneInput = {
  name: string
  location: string
  pincode: string
  description: string
  latitude: number | null
  longitude: number | null
  // Only used when adding a zone:
  adminName?: string
  adminEmail?: string
  adminPhone?: string
}

export async function createZone(input: ZoneInput): Promise<{ id: string; name: string; adminEmail: string; emailSent: boolean }> {
  try {
    const { data } = await http.post('/zones', input)
    return data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function updateZone(id: string, input: ZoneInput): Promise<void> {
  try {
    await http.put(`/zones/${encodeURIComponent(id)}`, input)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function setZoneActive(id: string, active: boolean): Promise<{ metersDeactivated?: number }> {
  try {
    const { data } = await http.post(`/zones/${encodeURIComponent(id)}/${active ? 'activate' : 'deactivate'}`)
    return data
  } catch (error) {
    throw toApiError(error)
  }
}