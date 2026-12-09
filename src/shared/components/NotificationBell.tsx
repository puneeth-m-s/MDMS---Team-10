import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import type { UserRole } from '../types'
import { getNotificationSummary, markAllNotificationsRead, markNotificationRead, type NotificationSummary } from '../../services/notificationApi'

type NotificationItem = NotificationSummary['items'][number]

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
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [summary, setSummary] = useState<NotificationSummary>({ unread: 0, items: [] })
  const [selected, setSelected] = useState<NotificationItem | null>(null)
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

  const toggle = () => { if (!open) { setReload((n) => n + 1); setSelected(null) } setOpen(!open) }

  const openItem = async (item: NotificationItem) => {
    setSelected({ ...item, read: true })
    if (item.read) return
    setSummary((s) => ({ unread: Math.max(0, s.unread - 1), items: s.items.map((n) => n.id === item.id ? { ...n, read: true } : n) }))
    try { await markNotificationRead(item.id) } catch { setReload((n) => n + 1) }
  }

  const readAll = async () => {
    setSummary((s) => ({ unread: 0, items: s.items.map((item) => ({ ...item, read: true })) }))
    try { await markAllNotificationsRead() } catch { setReload((n) => n + 1) }
  }

  const badge = summary.unread > 99 ? '99+' : String(summary.unread)
  const contextAction = (item: NotificationItem) => {
    if (item.type === 'Billing' && role === 'end-user') {
      return { label: t('notifications.viewBill'), to: '/user/bills' }
    }
    return { label: t('notifications.viewAlerts'), to: alertsPath[role] }
  }

  return <div className="notification-wrap" ref={wrapRef}>
    <button type="button" className="icon-button notification-button" aria-label={`Notifications, ${summary.unread} unread`} aria-expanded={open} onClick={toggle}>
      <svg className="bell-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
      {summary.unread > 0 && <i>{badge}</i>}
    </button>
    {open && <div className="profile-menu notification-panel">
      <div className="notification-head"><strong>{t('notifications.title')}</strong><button type="button" disabled={summary.unread === 0} onClick={() => void readAll()}>{t('notifications.markAllRead')}</button></div>
      {selected ? (
        <div className="notification-detail" style={{ padding: '10px 12px', display: 'grid', gap: 8 }}>
          <button type="button" className="text-button" style={{ justifySelf: 'start' }} onClick={() => setSelected(null)}>{t('notifications.back')}</button>
          <strong>{selected.title}</strong>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--muted)' }}>{selected.message}</p>
          <small>{timeAgo(selected.createdAt)}</small>
          <button type="button" className="button button-primary button-small" onClick={() => { const act = contextAction(selected); setOpen(false); navigate(act.to) }}>{contextAction(selected).label}</button>
        </div>
      ) : summary.items.length === 0
        ? <p className="notification-empty">{t('notifications.empty')}</p>
        : summary.items.map((item) => <button type="button" key={item.id} className={`notification-item ${item.read ? '' : 'notification-unread'}`} onClick={() => void openItem(item)}>
            <span className="notification-title">{item.title}</span>
            <span className="notification-text">{item.message}</span>
            <small>{timeAgo(item.createdAt)}</small>
          </button>)}
      <button type="button" className="notification-footer" onClick={() => { setOpen(false); navigate(alertsPath[role]) }}>{t('notifications.viewAll')}</button>
    </div>}
  </div>
}