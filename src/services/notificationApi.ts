import { http } from './http'

export type AppNotification = {
  id: string
  title: string
  message: string
  type: string
  read: boolean
  createdAt: string
}
export type NotificationSummary = { unread: number; items: AppNotification[] }

export const getNotificationSummary = async () =>
  (await http.get<NotificationSummary>('/notifications/summary')).data
export const markNotificationRead = async (id: string) => {
  await http.post(`/notifications/${encodeURIComponent(id)}/read`)
}
export const markAllNotificationsRead = async () => {
  await http.post('/notifications/read-all')
}