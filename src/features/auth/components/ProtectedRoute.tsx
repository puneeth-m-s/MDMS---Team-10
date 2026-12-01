import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Loader } from '../../../shared/components/ui'
import type { UserRole } from '../../../shared/types'
import { useAuth } from '../services/AuthContext'

export function ProtectedRoute({ role }: { role?: UserRole }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  // A saved session is still being checked with the server (page refresh).
  if (loading) return <div className="route-loader"><Loader label="Checking your session" /></div>

  // Not logged in: go to Login, and remember where they were heading.
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />

  // Logged in, wrong role (for example a Zone admin opening /enterprise/...).
  if (role && user.role !== role) return <Navigate to="/access-denied" replace />

  return <Outlet />
}