import { http } from './http'
import { toApiError } from './meterApi'

export type BulkDeactivateResult = { requested: number; deactivated: number; alreadyDeactivated: number; notFound: number }

export async function bulkDeactivateMeters(ids: string[]) {
  try {
    return (await http.post<BulkDeactivateResult>('/meters/bulk-deactivate', { ids })).data
  } catch (error) {
    throw toApiError(error)
  }
}