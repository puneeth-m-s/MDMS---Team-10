import { http } from './http'
import { toApiError } from './meterApi'

export async function forgotPassword(email: string) {
  try {
    await http.post('/auth/forgot', { email })
  } catch (error) {
    throw toApiError(error)
  }
}

export async function resetPassword(token: string, newPassword: string) {
  try {
    await http.post('/auth/reset', { token, newPassword })
  } catch (error) {
    throw toApiError(error)
  }
}