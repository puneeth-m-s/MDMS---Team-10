import axios from "axios";
const API = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:3000",
  headers: {
    "Content-Type": "application/json",
  },
});

API.interceptors.request.use((config) => {
  const saved = localStorage.getItem('mdms-session') ?? sessionStorage.getItem('mdms-session')
  if (saved) {
    try {
      const session = JSON.parse(saved) as { token?: string }
      if (session.token) config.headers.Authorization = `Bearer ${session.token}`
    } catch { /* Invalid local session is handled by the auth context. */ }
  }
  return config
})

export default API;
