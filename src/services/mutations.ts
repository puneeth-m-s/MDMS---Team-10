import API from './http'
import type { UserRecord } from '../shared/types'

export const DATA_CHANGED_EVENT = 'mdms:data-changed'

export function announceDataChanged() {
  window.dispatchEvent(new CustomEvent(DATA_CHANGED_EVENT))
}

export async function createRecord<T extends { id: string }>(resource: string, record: T): Promise<T> {
  const response = await API.post<T>(`/${resource}`, record)
  announceDataChanged()
  return response.data
}

export async function updateRecord<T>(resource: string, id: string, patch: Partial<T>): Promise<T> {
  const response = await API.patch<T>(`/${resource}/${encodeURIComponent(id)}`, patch)
  announceDataChanged()
  return response.data
}

export async function deleteRecord(resource: string, id: string): Promise<void> {
  await API.delete(`/${resource}/${encodeURIComponent(id)}`)
  announceDataChanged()
}

export async function writeAudit(_user: Pick<UserRecord, 'id' | 'name'>, _action: string, _resource: string) {
  // The API writes audit records in the same database transaction as each mutation.
}

export function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`
}
