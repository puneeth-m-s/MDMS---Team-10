// import { useEffect, useState } from 'react'
// import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
// import type { UserRole } from '../types'
// import { ServiceFeatureContext } from '../services/ServiceFeatureContext'
// import { useAuth } from '../../features/auth/services/AuthContext'
// import { NotificationBell } from '../components/NotificationBell'
// import { useAutoLogout } from '../../features/auth/services/useAutoLogout'

// const roleNames: Record<UserRole, string> = { 'end-user': 'End-user', 'zone-admin': 'Zone admin', enterprise: 'Enterprise' }
// const menus: Record<UserRole, Array<{ label: string; path: string; icon: string }>> = {
//   'end-user': [
//     { label: 'Dashboard', path: '/user/dashboard', icon: '⌂' }, { label: 'Bills & Payments', path: '/user/bills', icon: '▤' },
//     { label: 'Meter Data', path: '/user/meter-data', icon: '⌁' }, { label: 'Alerts', path: '/user/alerts', icon: '◉' },
//   ],
//   'zone-admin': [
//     { label: 'Dashboard', path: '/zone/dashboard', icon: '⌂' }, { label: 'Meter Management', path: '/zone/meters', icon: '⌁' },
//     { label: 'User Management', path: '/zone/users', icon: '♙' }, { label: 'Reports & Analytics', path: '/zone/reports', icon: '▥' },
//     { label: 'Alerts', path: '/zone/alerts', icon: '◉' }, { label: 'Settings', path: '/zone/settings', icon: '⚙' },
//   ],
//   enterprise: [
//     { label: 'Dashboard', path: '/enterprise/dashboard', icon: '⌂' }, { label: 'Zone Management', path: '/enterprise/zones', icon: '▦' },
//     { label: 'Meter Management', path: '/enterprise/meters', icon: '⌁' }, { label: 'User & Role Management', path: '/enterprise/users', icon: '♙' },
//     { label: 'Reports & Analytics', path: '/enterprise/reports', icon: '▥' }, { label: 'Alerts', path: '/enterprise/alerts', icon: '◉' },
//     { label: 'Audit Logs', path: '/enterprise/audit-logs', icon: '▤' }, { label: 'Settings', path: '/enterprise/settings', icon: '⚙' },
//   ],
// }

// function initialTheme() {
//   return window.localStorage.getItem('mdms-theme') === 'dark' ? 'dark' : 'light'
// }

// export function AppLayout({ role }: { role: UserRole }) {
//   useAutoLogout()
//   const [theme, setTheme] = useState(initialTheme)
//   const [sidebarOpen, setSidebarOpen] = useState(false)
//   const [profileOpen, setProfileOpen] = useState(false)
//   const { user, logout } = useAuth()
//   const location = useLocation()
//   const navigate = useNavigate()
//   const roleName = roleNames[role]
// const profileName = user?.name || window.localStorage.getItem('mdms-user-name') || (role === 'end-user' ? 'Ananya Rao' : role === 'zone-admin' ? 'Sahana Nayak' : 'Meera Kulkarni')
//   const profileInitials = profileName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

//   useEffect(() => {
//     document.documentElement.dataset.theme = theme
//     window.localStorage.setItem('mdms-theme', theme)
//   }, [theme])

//   useEffect(() => {
//     window.localStorage.setItem('mdms-role', role)
//   }, [role])

//   // Close the menus when the page changes. Done while rendering, which React allows, instead of inside an effect.
//   const pageKey = `${role}|${location.pathname}`
//   const [lastPageKey, setLastPageKey] = useState(pageKey)
//   if (lastPageKey !== pageKey) {
//     setLastPageKey(pageKey)
//     setSidebarOpen(false)
//     setProfileOpen(false)
//   }

//   return <ServiceFeatureContext.Provider value={role}><div className="app-shell">
//     {sidebarOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
//     <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
//       <NavLink to={menus[role][0].path} className="brand"><span className="brand-mark">M</span><span>MDMS<small>METER DATA MANAGEMENT</small></span></NavLink>
//       <div className="sidebar-label">WORKSPACE</div>
//       <div className="role-chip"><span className="role-dot" />{roleName} workspace</div>
//       <nav className="side-nav" aria-label={`${roleName} navigation`}>
//         {menus[role].map((item) => <NavLink key={item.path} to={item.path} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}><span className="nav-icon" aria-hidden="true">{item.icon}</span>{item.label}</NavLink>)}
//       </nav>
//       <div className="sidebar-bottom"><div className="sidebar-foot">MDMS <span>v1.0</span></div></div>
//     </aside>
//     <div className="main-column">
//       <header className="topbar">
//         <button type="button" className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}>☰</button>
//         <div className="breadcrumb"><span>Workspace</span><b>/</b><strong>{menus[role].find((item) => location.pathname === item.path)?.label ?? (location.pathname === '/profile' ? 'Profile & Settings' : roleName)}</strong></div>
//         <div className="topbar-actions">
//           <label className="language-select"><span className="globe">◎</span><select aria-label="Language"><option>English</option><option>ಕನ್ನಡ</option><option>हिन्दी</option></select></label>
//           {/* <button type="button" className="icon-button notification-button" aria-label="Notifications, 3 unread" onClick={() => navigate(role === 'end-user' ? '/user/alerts' : role === 'zone-admin' ? '/zone/alerts' : '/enterprise/alerts')}><svg className="bell-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg><i>3</i></button> */}
//           <NotificationBell role={role} />
//           <button type="button" className="theme-button" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}><span>{theme === 'light' ? '☾' : '☀'}</span></button>
//           {/* <div className="profile-wrap"><button type="button" className="profile-trigger" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}><span className="avatar">{profileInitials}</span><span className="profile-name">{profileName}<small>{roleName}</small></span><span className="chevron">⌄</span></button>{profileOpen && <div className="profile-menu"><button onClick={() => navigate('/profile')}>Profile</button><button onClick={() => navigate('/profile')}>Settings</button><button onClick={() => { window.localStorage.removeItem('mdms-user-id'); window.localStorage.removeItem('mdms-user-email'); window.localStorage.removeItem('mdms-user-name'); window.localStorage.removeItem('mdms-role'); navigate('/login') }}>Log out</button></div>}</div> */}
//           <div className="profile-wrap"><button type="button" className="profile-trigger" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}><span className="avatar">{profileInitials}</span><span className="profile-name">{profileName}<small>{roleName}</small></span><span className="chevron">⌄</span></button>{profileOpen && <div className="profile-menu"><button onClick={() => navigate('/profile')}>Profile</button><button onClick={() => navigate('/profile')}>Settings</button><button onClick={() => { logout(); navigate('/login', { replace: true }) }}>Log out</button></div>}</div>
//         </div>
//       </header>
//       <main className="page-content"><Outlet /></main>
//     </div>
//   </div></ServiceFeatureContext.Provider>
// }
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { UserRole } from '../types'
import { ServiceFeatureContext } from '../services/ServiceFeatureContext'
import { useAuth } from '../../features/auth/services/AuthContext'
import { useAutoLogout } from '../../features/auth/services/useAutoLogout'
import { NotificationBell } from '../components/NotificationBell'
import { LANGUAGES, loadLanguage, loadTheme, saveLanguage, saveTheme, type Language, type Theme } from '../services/preferences'
import '../i18n'
import '../i18n/pages'

const menus: Record<UserRole, Array<{ labelKey: string; path: string; icon: string }>> = {
  'end-user': [
    { labelKey: 'nav.dashboard', path: '/user/dashboard', icon: '⌂' }, { labelKey: 'nav.billsPayments', path: '/user/bills', icon: '▤' },
    { labelKey: 'nav.meterData', path: '/user/meter-data', icon: '⌁' }, { labelKey: 'nav.alerts', path: '/user/alerts', icon: '◉' },
  ],
  'zone-admin': [
    { labelKey: 'nav.dashboard', path: '/zone/dashboard', icon: '⌂' }, { labelKey: 'nav.meterManagement', path: '/zone/meters', icon: '⌁' },
    { labelKey: 'nav.userManagement', path: '/zone/users', icon: '♙' }, { labelKey: 'nav.reportsAnalytics', path: '/zone/reports', icon: '▥' },
    { labelKey: 'nav.alerts', path: '/zone/alerts', icon: '◉' }, { labelKey: 'nav.settings', path: '/zone/settings', icon: '⚙' },
  ],
  enterprise: [
    { labelKey: 'nav.dashboard', path: '/enterprise/dashboard', icon: '⌂' }, { labelKey: 'nav.zoneManagement', path: '/enterprise/zones', icon: '▦' },
    { labelKey: 'nav.meterManagement', path: '/enterprise/meters', icon: '⌁' }, { labelKey: 'nav.userRoleManagement', path: '/enterprise/users', icon: '♙' },
    { labelKey: 'nav.reportsAnalytics', path: '/enterprise/reports', icon: '▥' }, { labelKey: 'nav.alerts', path: '/enterprise/alerts', icon: '◉' },
    { labelKey: 'nav.auditLogs', path: '/enterprise/audit-logs', icon: '▤' }, { labelKey: 'nav.settings', path: '/enterprise/settings', icon: '⚙' },
  ],
}

export function AppLayout({ role }: { role: UserRole }) {
  useAutoLogout()
  const { t, i18n } = useTranslation()
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const userId = user?.id ?? ''

  // Theme and language are remembered for each user. They are re-read whenever a different user is signed in.
  const [theme, setTheme] = useState<Theme>(() => loadTheme(userId))
  const [language, setLanguage] = useState<Language>(() => loadLanguage(userId))
  const [prefsFor, setPrefsFor] = useState(userId)
  if (prefsFor !== userId) {
    setPrefsFor(userId)
    setTheme(loadTheme(userId))
    setLanguage(loadLanguage(userId))
  }
  const chooseTheme = (next: Theme) => { setTheme(next); saveTheme(userId, next) }
  const chooseLanguage = (code: string) => {
    const found = LANGUAGES.find((item) => item.code === code)
    if (found) { setLanguage(found.code); saveLanguage(userId, found.code) }
  }

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const roleName = t(`roles.${role}`)
  const profileName = user?.name || window.localStorage.getItem('mdms-user-name') || (role === 'end-user' ? 'Ananya Rao' : role === 'zone-admin' ? 'Sahana Nayak' : 'Meera Kulkarni')
  const profileInitials = profileName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
  const currentItem = menus[role].find((item) => location.pathname === item.path)

  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  useEffect(() => {
    void i18n.changeLanguage(language)
    document.documentElement.lang = language
  }, [language, i18n])
  useEffect(() => { window.localStorage.setItem('mdms-role', role) }, [role])

  // Close the menus when the page changes. Done while rendering, which React allows, instead of inside an effect.
  const pageKey = `${role}|${location.pathname}`
  const [lastPageKey, setLastPageKey] = useState(pageKey)
  if (lastPageKey !== pageKey) {
    setLastPageKey(pageKey)
    setSidebarOpen(false)
    setProfileOpen(false)
  }

  return <ServiceFeatureContext.Provider value={role}><div className="app-shell">
    {sidebarOpen && <button className="sidebar-scrim" aria-label={t('header.closeNavigation')} onClick={() => setSidebarOpen(false)} />}
    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <NavLink to={menus[role][0].path} className="brand"><span className="brand-mark">M</span><span>MDMS<small>METER DATA MANAGEMENT</small></span></NavLink>
      <div className="sidebar-label">{t('header.workspaceLabel')}</div>
      <div className="role-chip"><span className="role-dot" />{t('header.roleWorkspace', { role: roleName })}</div>
      <nav className="side-nav" aria-label={`${roleName} ${t('header.navigation')}`}>
        {menus[role].map((item) => <NavLink key={item.path} to={item.path} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}><span className="nav-icon" aria-hidden="true">{item.icon}</span>{t(item.labelKey)}</NavLink>)}
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-foot">MDMS <span>v1.0</span></div></div>
    </aside>
    <div className="main-column">
      <header className="topbar">
        <button type="button" className="icon-button mobile-menu" aria-label={t('header.openNavigation')} onClick={() => setSidebarOpen(true)}>☰</button>
        <div className="breadcrumb"><span>{t('header.workspace')}</span><b>/</b><strong>{currentItem ? t(currentItem.labelKey) : location.pathname === '/profile' ? t('nav.profileSettings') : roleName}</strong></div>
        <div className="topbar-actions">
          <label className="language-select"><span className="globe">◎</span><select aria-label={t('header.language')} value={language} onChange={(event) => chooseLanguage(event.target.value)}>{LANGUAGES.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}</select></label>
          <NotificationBell role={role} />
          <button type="button" className="theme-button" onClick={() => chooseTheme(theme === 'light' ? 'dark' : 'light')} aria-label={t(theme === 'light' ? 'header.switchToDark' : 'header.switchToLight')}><span>{theme === 'light' ? '☾' : '☀'}</span></button>
          <div className="profile-wrap"><button type="button" className="profile-trigger" aria-expanded={profileOpen} onClick={() => setProfileOpen(!profileOpen)}><span className="avatar">{profileInitials}</span><span className="profile-name">{profileName}<small>{roleName}</small></span><span className="chevron">⌄</span></button>{profileOpen && <div className="profile-menu"><button onClick={() => navigate('/profile')}>{t('header.profile')}</button><button onClick={() => navigate('/profile')}>{t('nav.settings')}</button><button onClick={() => { logout(); navigate('/login', { replace: true }) }}>{t('header.logout')}</button></div>}</div>
        </div>
      </header>
      <main className="page-content"><Outlet /></main>
    </div>
  </div></ServiceFeatureContext.Provider>
}
