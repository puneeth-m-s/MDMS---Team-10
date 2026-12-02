import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { router } from './app/routes'
import { AuthProvider } from './shared/auth/AuthContext'
import { LanguageProvider } from './shared/i18n/LanguageContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider><AuthProvider><RouterProvider router={router} /></AuthProvider></LanguageProvider>
  </StrictMode>,
)
