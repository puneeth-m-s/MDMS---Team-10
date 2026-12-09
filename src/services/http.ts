import axios from 'axios'
import { clearSession, readSession } from './session'

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:3000',
  headers: { 'Content-Type': 'application/json' },
})

// Attach the login token to every request.
http.interceptors.request.use((config) => {
  const session = readSession()
  if (session) config.headers.Authorization = `Bearer ${session.token}`
  return config
})

// A 401 on a normal request means the session is gone (expired or account deactivated).
http.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = String(error?.config?.url ?? '')
    if (error?.response?.status === 401 && !url.startsWith('/auth/login') && readSession()) {
      clearSession()
      window.location.assign('/login?expired=1')
    }
    return Promise.reject(error)
  },
)

export default http