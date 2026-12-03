import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { isAxiosError } from 'axios'
import { http } from '../../../services/http'
// import { clearSession, readSession, writeSession, type Session, type SessionUser } from '../../../services/session'
import { AuthContext, LoginError } from './AuthContext'
import { clearSession, readSession, updateSessionUser, writeSession, type Session, type SessionUser } from '../../../services/session'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(() => readSession()?.user ?? null)
  // Starts true only when a saved session exists, so the effect never has to set it synchronously.
  const [loading, setLoading] = useState(() => readSession() !== null)

  // On page load: if a session is saved, ask the server whether it is still valid.
  useEffect(() => {
    if (!readSession()) return
    let cancelled = false
    http.get<SessionUser>('/auth/me')
      .then((response) => { if (!cancelled) setUser(response.data) })
      .catch((error) => {
        if (cancelled) return
        // Only a real 401 ends the session; a server that is just offline should not log people out.
        if (isAxiosError(error) && error.response?.status === 401) { clearSession(); setUser(null) }
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const login = useCallback(async (email: string, password: string, remember: boolean) => {
    try {
      const { data } = await http.post<Session>('/auth/login', { email, password })
      const session: Session = { token: data.token, expiresAt: data.expiresAt, user: data.user }
      writeSession(session, remember)
      setUser(session.user)
      return session.user
    } catch (error) {
      if (isAxiosError(error) && error.response?.data?.code) {
        throw new LoginError(error.response.data.code, error.response.data.message ?? 'Sign in failed.')
      }
      throw new LoginError('NETWORK', 'Cannot reach the server. Check that the API is running.')
    }
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setUser(null)
  }, [])
  const updateUser = useCallback((changes: Partial<SessionUser>) => {
  if (!user) return
  const next = { ...user, ...changes }
  updateSessionUser(next)
  setUser(next)
}, [user])

  // const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout])
  const value = useMemo(() => ({ user, loading, login, logout, updateUser }), [user, loading, login, logout, updateUser])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}