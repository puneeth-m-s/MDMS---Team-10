import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { UserRole } from '../types'
import { getNotificationSummary, markAllNotificationsRead, markNotificationRead, type NotificationSummary } from '../../services/notificationApi'

const alertsPath: Record<UserRole, string> = { 'end-user': '/user/alerts', 'zone-admin': '/zone/alerts', enterprise: '/enterprise/alerts' }

function timeAgo(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export function NotificationBell({ role }: { role: UserRole }) {
  const [open, setOpen] = useState(false)
  const [summary, setSummary] = useState<NotificationSummary>({ unread: 0, items: [] })
  const [reload, setReload] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  // Load now, then every minute, and again whenever `reload` changes.
  useEffect(() => {
    let cancelled = false
    const load = () => getNotificationSummary().then((s) => { if (!cancelled) setSummary(s) }).catch(() => { /* keep the last numbers */ })
    void load()
    const timer = window.setInterval(load, 60000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [reload])

  // Close when clicking outside the panel.
  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => { if (!wrapRef.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const toggle = () => { if (!open) setReload((n) => n + 1); setOpen(!open) }

  const readOne = async (id: string) => {
    const target = summary.items.find((item) => item.id === id)
    if (!target || target.read) return
    setSummary((s) => ({ unread: Math.max(0, s.unread - 1), items: s.items.map((item) => item.id === id ? { ...item, read: true } : item) }))
    try { await markNotificationRead(id) } catch { setReload((n) => n + 1) }
  }

  const readAll = async () => {
    setSummary((s) => ({ unread: 0, items: s.items.map((item) => ({ ...item, read: true })) }))
    try { await markAllNotificationsRead() } catch { setReload((n) => n + 1) }
  }

  const badge = summary.unread > 99 ? '99+' : String(summary.unread)

  return <div className="notification-wrap" ref={wrapRef}>
    <button type="button" className="icon-button notification-button" aria-label={`Notifications, ${summary.unread} unread`} aria-expanded={open} onClick={toggle}>
      <svg className="bell-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
      {summary.unread > 0 && <i>{badge}</i>}
    </button>
    {open && <div className="profile-menu notification-panel">
      <div className="notification-head"><strong>Notifications</strong><button type="button" disabled={summary.unread === 0} onClick={() => void readAll()}>Mark all as read</button></div>
      {summary.items.length === 0
        ? <p className="notification-empty">You’re all caught up.</p>
        : summary.items.map((item) => <button type="button" key={item.id} className={`notification-item ${item.read ? '' : 'notification-unread'}`} onClick={() => void readOne(item.id)}>
            <span className="notification-title">{item.title}</span>
            <span className="notification-text">{item.message}</span>
            <small>{timeAgo(item.createdAt)}</small>
          </button>)}
      <button type="button" className="notification-footer" onClick={() => { setOpen(false); navigate(alertsPath[role]) }}>View all alerts →</button>
    </div>}
  </div>
}