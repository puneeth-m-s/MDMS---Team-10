import { http } from './http'
import { toApiError } from './meterApi'

export type Profile = {
  id: string
  name: string
  email: string
  phone: string | null
  role: string
  zoneId: string | null
  emailEnabled: boolean
  smsEnabled: boolean
}

async function call<T>(request: Promise<{ data: T }>): Promise<T> {
  try {
    return (await request).data
  } catch (error) {
    throw toApiError(error)
  }
}

export const getProfile = () => call(http.get<Profile>('/profile'))
export const saveProfile = (input: { name: string; phone: string }) => call(http.put<Profile>('/profile', input))
export const changePassword = (input: { currentPassword: string; newPassword: string }) =>
  call(http.put<{ message: string }>('/profile/password', input))
export const saveNotifications = (input: { emailEnabled: boolean; smsEnabled: boolean }) =>
  call(http.put<Profile>('/profile/notifications', input))