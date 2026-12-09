import http from './http'

export interface SessionPolicy {
  autoLogoutMinutes: number
  currency: string
  timeZone: string
  language: string
}

export async function getSessionPolicy(): Promise<SessionPolicy> {
  const response = await http.get<SessionPolicy>('/auth/session-policy')
  return response.data
}