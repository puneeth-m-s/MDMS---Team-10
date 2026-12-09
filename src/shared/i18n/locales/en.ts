export const en = {
  roles: { 'end-user': 'End-user', 'zone-admin': 'Zone admin', enterprise: 'Enterprise' },
  nav: {
    dashboard: 'Dashboard', billsPayments: 'Bills & Payments', meterData: 'Meter Data', alerts: 'Alerts',
    meterManagement: 'Meter Management', userManagement: 'User Management', reportsAnalytics: 'Reports & Analytics', settings: 'Settings',
    zoneManagement: 'Zone Management', userRoleManagement: 'User & Role Management', auditLogs: 'Audit Logs', profileSettings: 'Profile & Settings',
  },
  header: {
    workspace: 'Workspace', workspaceLabel: 'WORKSPACE', roleWorkspace: '{{role}} workspace', language: 'Language', navigation: 'Navigation',
    openNavigation: 'Open navigation', closeNavigation: 'Close navigation', switchToDark: 'Switch to dark theme', switchToLight: 'Switch to light theme',
    profile: 'Profile', logout: 'Log out',
  },
  common: { search: 'Search', filter: 'Filter', all: 'All', actions: 'Actions', cancel: 'Cancel', save: 'Save', lastSynced: 'Last synced' },
  notifications: {
    title: 'Notifications',
    markAllRead: 'Mark all as read',
    empty: 'No notifications yet',
    viewAll: 'View all alerts →',
    viewBill: 'View bill',
    viewAlerts: 'View alerts',
    back: '← Back',
  },
}
export type Translation = typeof en