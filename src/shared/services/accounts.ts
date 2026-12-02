import API from '../../services/http'
import { getList } from '../../services/dataService'
import { updateRecord } from '../../services/mutations'
import type { UserRecord, UserRole } from '../types'

export async function ensureEmailAvailable(email: string, exceptId?: string) {
  const normalized = email.trim().toLowerCase()
  const duplicate = (await getList<UserRecord>('users', { email: normalized })).some((user) => user.id !== exceptId)
  if (duplicate) throw new Error('An account already uses that email address.')
  return normalized
}

export async function createAccount(
  details: Pick<UserRecord, 'name' | 'email' | 'phone' | 'role' | 'zoneId'>,
  _actor: Pick<UserRecord, 'id' | 'name'>,
): Promise<UserRecord> {
  const response = await API.post<UserRecord>('/users', { ...details, email: details.email.trim().toLowerCase() })
  return response.data
}

export async function setUserStatus(user: UserRecord, status: 'Active' | 'Deactivated', _actor: Pick<UserRecord, 'id' | 'name'>) {
  await updateRecord<UserRecord>('users', user.id, { status })
}

export function isUserRole(role: string): role is UserRole {
  return role === 'end-user' || role === 'zone-admin' || role === 'enterprise'
}