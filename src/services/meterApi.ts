import { isAxiosError } from 'axios'
import { http } from './http'

export type MeterInput = { ownerId: string; tariffCategory: string; address: string }

// Thrown for any failed save. fieldErrors is { fieldName: message } for validation problems.
export class ApiError extends Error {
  status: number
  fieldErrors: Record<string, string>
  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export function toApiError(error: unknown): ApiError {
  if (isAxiosError(error) && error.response) {
    const { status, data } = error.response
    const fallback =
      status === 403 ? 'You do not have permission to do that.'
      : status === 404 ? 'That record no longer exists.'
      : status >= 500 ? 'The server had a problem. Please try again.'
      : 'The request could not be completed.'
    return new ApiError(data?.message ?? fallback, status, data?.errors ?? {})
  }
  return new ApiError('Cannot reach the server. Check that the API is running.', 0)
}

export async function createMeter(input: MeterInput): Promise<{ id: string }> {
  try {
    const { data } = await http.post<{ id: string }>('/meters', input)
    return data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function updateMeter(id: string, input: MeterInput): Promise<void> {
  try {
    await http.put(`/meters/${encodeURIComponent(id)}`, input)
  } catch (error) {
    throw toApiError(error)
  }
}

export async function setMeterActive(id: string, active: boolean): Promise<void> {
  try {
    await http.post(`/meters/${encodeURIComponent(id)}/${active ? 'activate' : 'deactivate'}`)
  } catch (error) {
    throw toApiError(error)
  }
}