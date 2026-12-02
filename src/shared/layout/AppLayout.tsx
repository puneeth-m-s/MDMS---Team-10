import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import type { UserRole, NotificationRecord } from '../types'
import { ServiceFeatureContext } from '../services/ServiceFeatureContext'
import { useAuth } from '../auth/AuthContext'
import { useApiList } from '../components/useApi'
import { updateRecord } from '../../services/mutations'
import { useLanguage } from '../i18n/LanguageContext'

const roleNames: Record<UserRole, string> = { 'end-user': 'End-user', 'zone-admin': 'Zone admin', enterprise: 'Enterprise' }
const menus: Record<UserRole, Array<{ label: string; path: string; icon: string }>> = {
  'end-user': [
    { label: 'Dashboard', path: '/user/dashboard', icon: '◫' }, { label: 'Bills & Payments', path: '/user/bills', icon: '▤' },
    { label: 'Meter Data', path: '/user/meter-data', icon: '⌁' }, { label: 'Alerts', path: '/user/alerts', icon: '◉' },
  ],
  'zone-admin': [
    { label: 'Dashboard', path: '/zone/dashboard', icon: '◫' }, { label: 'Meter Management', path: '/zone/meters', icon: '⌁' },
    { label: 'User Management', path: '/zone/users', icon: '♙' }, { label: 'Reports & Analytics', path: '/zone/reports', icon: '▥' },
    { label: 'Alerts', path: '/zone/alerts', icon: '◉' }, { label: 'Settings', path: '/zone/settings', icon: '⚙' },
  ],
  enterprise: [
    { label: 'Dashboard', path: '/enterprise/dashboard', icon: '◫' }, { label: 'Zone Management', path: '/enterprise/zones', icon: '▦' },
    { label: 'Meter Management', path: '/enterprise/meters', icon: '⌁' }, { label: 'User & Role Management', path: '/enterprise/users', icon: '♙' },
    { label: 'Reports & Analytics', path: '/enterprise/reports', icon: '▥' }, { label: 'Alerts', path: '/enterprise/alerts', icon: '◉' },
    { label: 'Audit Logs', path: '/enterprise/audit-logs', icon: '▤' }, { label: 'Settings', path: '/enterprise/settings', icon: '⚙' },
  ],
}

function initialTheme() {
  return window.localStorage.getItem('mdms-theme') === 'dark' ? 'dark' : 'light'
}

export function AppLayout({ role }: { role: UserRole }) {
  const [theme, setTheme] = useState(initialTheme)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationOpen, setNotificationOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const { data: notifications } = useApiList<NotificationRecord>('notifications', { userId: user?.id ?? '', _sort: '-createdAt', _limit: 6 })
  const roleName = t(roleNames[role])
  const profileName = user?.name ?? 'Account'
  const profileInitials = profileName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  const unreadCount = notifications.filter((notification) => !notification.read).length

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem('mdms-theme', theme)
  }, [theme])

  useEffect(() => {
    setSidebarOpen(false)
    setProfileOpen(false)
    setNotificationOpen(false)
  }, [role, location.pathname])

  const markRead = async (notification: NotificationRecord) => {
    if (!notification.read) await updateRecord<NotificationRecord>('notifications', notification.id, { read: true })
  }
  const markAllRead = async () => {
    await Promise.all(notifications.filter((notification) => !notification.read).map((notification) => updateRecord<NotificationRecord>('notifications', notification.id, { read: true })))
  }
  const goToAlerts = role === 'end-user' ? '/user/alerts' : role === 'zone-admin' ? '/zone/alerts' : '/enterprise/alerts'

  return <ServiceFeatureContext.Provider value={role}><div className="app-shell">
    {sidebarOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <NavLink to={menus[role][0].path} className="brand"><span className="brand-mark">M</span><span>MDMS<small>METER DATA MANAGEMENT</small></span></NavLink>
      <div className="sidebar-label">{t('WORKSPACE')}</div>
      <div className="role-chip"><span className="role-dot" />{roleName} {t('workspace')}</div>
      <nav className="side-nav" aria-label={`${roleName} navigation`}>
        {menus[role].map((item) => <NavLink key={item.path} to={item.path} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}><span className="nav-icon" aria-hidden="true">{item.icon}</span>{t(item.label)}</NavLink>)}
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-foot">MDMS <span>v2.0</span></div></div>
    </aside>
    <div className="main-column">
      <header className="topbar">
        <button type="button" className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>☰</button>
        <div className="breadcrumb"><span>{t('Workspace')}</span><b>/</b><strong>{t(menus[role].find((item) => location.pathname === item.path)?.label ?? (location.pathname === '/profile' ? 'Profile & Settings' : roleNames[role]))}</strong></div>
        <div className="topbar-actions">
          <label className="language-select"><span className="globe">◉</span><select aria-label={t('Language')} value={language} onChange={(event) => setLanguage(event.target.value as 'en' | 'kn' | 'hi')}><option value="en">English</option><option value="kn">ಕನ್ನಡ</option><option value="hi">हिन्दी</option></select></label>
          <div className="notification-wrap"><button type="button" className="icon-button notification-button" aria-label={`${t('Notifications')}, ${unreadCount} ${t('unread')}`} aria-expanded={notificationOpen} onClick={() => setNotificationOpen(!notificationOpen)}><svg className="bell-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>{unreadCount > 0 && <i>{unreadCount}</i>}</button>{notificationOpen && <div className="notification-menu"><div className="notification-menu-head"><strong>{t('Notifications')}</strong><button type="button" className="text-button" disabled={!unreadCount} onClick={() => void markAllRead()}>{t('Mark all read')}</button></div>{notifications.length ? notifications.map((notification) => <button type="button" className={`notification-menu-item ${notification.read ? '' : 'is-unread'}`} key={notification.id} onClick={() => { void markRead(notification); navigate(goToAlerts) }}><strong>{notification.title}</strong><small>{notification.message}</small></button>) : <p className="notification-menu-empty">{t('You’re all caught up.')}</p>}<button type="button" className="notification-menu-footer" onClick={() => navigate(goToAlerts)}>{t('View all notifications')}</button></div>}</div>
          <button type="button" className="theme-button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}><span>{theme === 'light' ? '◐' : '☀'}</span></button>
          <div className="profile-wrap"><button type="button" className="profile-trigger" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}><span className="avatar">{profileInitials}</span><span className="profile-name">{profileName}<small>{roleName}</small></span><span className="chevron">⌄</span></button>{profileOpen && <div className="profile-menu"><button type="button" onClick={() => navigate('/profile')}>{t('Profile & Settings')}</button><button type="button" onClick={() => { logout(); navigate('/login', { replace: true }) }}>{t('Log out')}</button></div>}</div>
        </div>
      </header>
      <main className="page-content"><Outlet /></main>
    </div>
  </div></ServiceFeatureContext.Provider>
}
