import { http } from './http'
import { toApiError } from './meterApi'

export type ImportRowResult = { row: number; ok: boolean; errors: Record<string, string> }
export type ImportValidation = { total: number; valid: number; invalid: number; rows: ImportRowResult[] }

export type ImportOutcome = { created: number; skipped: number; emailsFailed?: number }
type Rows = Record<string, string>[]

export async function validateMeterImport(rows: Rows) {
  try {
    return (await http.post<ImportValidation>('/meters/import/validate', { rows })).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function importMeters(rows: Rows) {
  try {
    return (await http.post<ImportOutcome>('/meters/import', { rows })).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function validateCustomerImport(rows: Rows) {
  try {
    return (await http.post<ImportValidation>('/users/import/validate', { rows })).data
  } catch (error) {
    throw toApiError(error)
  }
}

export async function importCustomers(rows: Rows) {
  try {
    return (await http.post<ImportOutcome>('/users/import', { rows })).data
  } catch (error) {
    throw toApiError(error)
  }
}