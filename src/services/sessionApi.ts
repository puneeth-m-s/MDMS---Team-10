import http from './http'

export async function getSessionPolicy(): Promise<{ autoLogoutMinutes: number }> {
  const response = await http.get<{ autoLogoutMinutes: number }>('/auth/session-policy')
  return response.data
}