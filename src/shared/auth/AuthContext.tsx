import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import API from '../../services/http'
import type { UserRecord, UserRole } from '../types'

export interface AuthSession {
  id: string
  name: string
  email: string
  role: UserRole
  zoneId: string | null
  token: string
}

interface AuthContextValue {
  user: AuthSession | null
  login: (email: string, password: string, remember: boolean) => Promise<{ ok: true; user: AuthSession } | { ok: false; error: string }>
  logout: () => void
  updateSession: (patch: Partial<AuthSession>) => void
}

interface LoginResponse { token: string; user: UserRecord }
const AuthContext = createContext<AuthContextValue | null>(null)
const SESSION_KEY = 'mdms-session'
const destination: Record<UserRole, string> = { 'end-user': '/user/dashboard', 'zone-admin': '/zone/dashboard', enterprise: '/enterprise/dashboard' }

function loadSavedSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const session = JSON.parse(raw) as AuthSession
    return session.id && session.email && session.role && session.name && session.token ? session : null
  } catch { return null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthSession | null>(loadSavedSession)

  const save = useCallback((session: AuthSession, remember: boolean) => {
    const storage = remember ? localStorage : sessionStorage
    const other = remember ? sessionStorage : localStorage
    storage.setItem(SESSION_KEY, JSON.stringify(session))
    other.removeItem(SESSION_KEY)
    setUser(session)
    window.dispatchEvent(new CustomEvent('mdms:session-changed'))
  }, [])

  const login = useCallback(async (email: string, password: string, remember: boolean) => {
    try {
      const response = await API.post<LoginResponse>('/auth/login', { email: email.trim().toLowerCase(), password, remember })
      const session: AuthSession = { ...response.data.user, token: response.data.token }
      save(session, remember)
      return { ok: true as const, user: session }
    } catch (error) {
      const message = typeof error === 'object' && error && 'response' in error
        ? ((error as { response?: { data?: { message?: string } } }).response?.data?.message ?? 'The account service is unavailable. Start the .NET API and try again.')
        : 'The account service is unavailable. Start the .NET API and try again.'
      return { ok: false as const, error: message }
    }
  }, [save])

  const logout = useCallback(() => {
    if (user?.token) void API.post('/auth/logout', {}, { headers: { Authorization: `Bearer ${user.token}` } }).catch(() => undefined)
    localStorage.removeItem(SESSION_KEY)
    sessionStorage.removeItem(SESSION_KEY)
    for (const key of ['mdms-role', 'mdms-user-id', 'mdms-user-email', 'mdms-user-name']) {
      localStorage.removeItem(key)
      sessionStorage.removeItem(key)
    }
    setUser(null)
    window.dispatchEvent(new CustomEvent('mdms:session-changed'))
  }, [user])

  const updateSession = useCallback((patch: Partial<AuthSession>) => {
    setUser((current) => {
      if (!current) return null
      const next = { ...current, ...patch }
      const storage = localStorage.getItem(SESSION_KEY) ? localStorage : sessionStorage
      storage.setItem(SESSION_KEY, JSON.stringify(next))
      window.dispatchEvent(new CustomEvent('mdms:session-changed'))
      return next
    })
  }, [])

  return <AuthContext.Provider value={{ user, login, logout, updateSession }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}

export function dashboardForRole(role: UserRole) { return destination[role] }
