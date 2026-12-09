import { createContext, useContext } from 'react'
import type { SessionUser } from '../../../services/session'

export class LoginError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

export type AuthState = {
  user: SessionUser | null
  loading: boolean // true while a saved session is being checked with the server
  login: (email: string, password: string, remember: boolean) => Promise<SessionUser>
  logout: () => void
  updateUser: (changes: Partial<SessionUser>) => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>.')
  return context
}