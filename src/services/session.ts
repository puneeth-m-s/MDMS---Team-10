import type { UserRole } from '../shared/types'

export type SessionUser = { id: string; name: string; email: string; role: UserRole; zoneId: string | null }
export type Session = { token: string; expiresAt: string; user: SessionUser }

const KEY = 'mdms-session'
const LEGACY_KEYS = ['mdms-role', 'mdms-user-id', 'mdms-user-email', 'mdms-user-name']

// "Remember me" ticked: localStorage (survives closing the browser).
// Not ticked: sessionStorage (cleared when the tab closes). Both survive a refresh.
export function readSession(): Session | null {
  try {
    const raw = window.sessionStorage.getItem(KEY) ?? window.localStorage.getItem(KEY)
    if (!raw) return null
    const session = JSON.parse(raw) as Session
    if (!session.token || new Date(session.expiresAt).getTime() <= Date.now()) {
      clearSession()
      return null
    }
    return session
  } catch {
    return null
  }
}

export function writeSession(session: Session, remember: boolean) {
  clearSession()
  try {
    (remember ? window.localStorage : window.sessionStorage).setItem(KEY, JSON.stringify(session))
    // Old keys that existing pages still read. Remove them once every page uses useAuth().
    window.localStorage.setItem('mdms-role', session.user.role)
    window.localStorage.setItem('mdms-user-id', session.user.id)
    window.localStorage.setItem('mdms-user-email', session.user.email)
    window.localStorage.setItem('mdms-user-name', session.user.name)
  } catch {
    /* storage blocked: the user stays logged in until refresh */
  }
}

export function clearSession() {
  try {
    window.sessionStorage.removeItem(KEY)
    window.localStorage.removeItem(KEY)
    LEGACY_KEYS.forEach((key) => window.localStorage.removeItem(key))
  } catch {
    /* ignore */
  }
}

export function updateSessionUser(user: SessionUser) {
  try {
    for (const storage of [window.sessionStorage, window.localStorage]) {
      const raw = storage.getItem(KEY)
      if (!raw) continue
      storage.setItem(KEY, JSON.stringify({ ...(JSON.parse(raw) as Session), user }))
    }
    window.localStorage.setItem('mdms-user-email', user.email)
    window.localStorage.setItem('mdms-user-name', user.name)
  } catch {
    /* ignore */
  }
}