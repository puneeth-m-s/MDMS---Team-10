import { http } from './http'
import { toApiError } from './meterApi'

export type UserStatusCounts = { year: number; group: string; active: number; deactivated: number }

export async function getUserStatus(year: number, group: 'consumers' | 'admins') {
  try {
    return (await http.get<UserStatusCounts>('/stats/user-status', { params: { year, group } })).data
  } catch (error) {
    throw toApiError(error)
  }
}