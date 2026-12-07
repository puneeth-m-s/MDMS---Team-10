import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { getSessionPolicy } from '../../../services/sessionApi'

const DEFAULT_MINUTES = 30 // used until the setting loads, or if it cannot be loaded
const CHECK_EVERY_MS = 10_000
const STORAGE_KEY = 'mdms-last-activity' // shared between tabs, so working in one tab keeps the others signed in
const EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'] as const

const readShared = () => { try { return Number(window.localStorage.getItem(STORAGE_KEY)) || 0 } catch { return 0 } }
const writeShared = (time: number) => { try { window.localStorage.setItem(STORAGE_KEY, String(time)) } catch { /* storage may be blocked */ } }

// Signs the user out after the idle time set by the Enterprise, then shows the "Session expired" page.
// Used once, inside the logged-in layout.
export function useAutoLogout() {
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useEffect(() => { navigateRef.current = navigate })

  useEffect(() => {
    let minutes = DEFAULT_MINUTES
    let last = Date.now()
    let lastWrite = 0
    writeShared(last)

    const touch = () => {
      last = Date.now()
      if (last - lastWrite > 5000) { lastWrite = last; writeShared(last) } // at most one storage write every 5 seconds
    }
    const check = () => {
      const idle = Date.now() - Math.max(last, readShared())
      if (idle >= minutes * 60_000) navigateRef.current('/session-expired', { replace: true })
    }
    const onVisible = () => { if (document.visibilityState === 'visible') check() } // timers sleep in hidden tabs

    EVENTS.forEach((name) => window.addEventListener(name, touch, { passive: true }))
    document.addEventListener('visibilitychange', onVisible)
    const timer = window.setInterval(check, CHECK_EVERY_MS)

    let active = true
    getSessionPolicy()
      .then((policy) => { if (active && policy.autoLogoutMinutes > 0) minutes = policy.autoLogoutMinutes })
      .catch(() => { /* keep the default */ })

    return () => {
      active = false
      window.clearInterval(timer)
      EVENTS.forEach((name) => window.removeEventListener(name, touch))
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
}