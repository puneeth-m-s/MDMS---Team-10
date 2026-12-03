import { http } from './http'
import { toApiError } from './meterApi'

export type UserInput = { name: string; email: string; phone: string }

export async function createCustomer(input: UserInput): Promise<{ id: string; name: string; email: string; emailSent: boolean }> {
  try {
    const { data } = await http.post('/users', input)
    return data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function updateUser(id: string, input: UserInput): Promise<void> {
  try {
    await http.put(`/users/${encodeURIComponent(id)}`, input)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function setUserActive(id: string, active: boolean): Promise<{ metersDeactivated?: number }> {
  try {
    const { data } = await http.post(`/users/${encodeURIComponent(id)}/${active ? 'activate' : 'deactivate'}`)
    return data
  } catch (error) {
    throw toApiError(error)
  }
}