import { http } from './http'
import { toApiError } from './meterApi'

export type ZoneSettingsInput = {
  highConsumption: number
  lowConsumption: number
  abnormalFrequencyHours: number
  inactiveMeterDays: number
  emailEnabled: boolean
  smsEnabled: boolean
}

export type EnterpriseSettingsInput = {
  dataRetentionYears: number
  autoLogoutMinutes: number
  auditRetentionYears: number
  timeZone: string
  language: string
  currency: string
  emailEnabled: boolean
  smsEnabled: boolean
}

export async function saveZoneSettings(id: string, input: ZoneSettingsInput): Promise<void> {
  try {
    await http.put(`/zoneSettings/${encodeURIComponent(id)}`, input)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function saveEnterpriseSettings(id: string, input: EnterpriseSettingsInput): Promise<void> {
  try {
    await http.put(`/enterpriseSettings/${encodeURIComponent(id)}`, input)
  } catch (error) {
    throw toApiError(error)
  }
}