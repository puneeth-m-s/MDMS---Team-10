import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen } from '@testing-library/react'
import { ProtectedRoute } from './ProtectedRoute'
import * as AuthCtx from '../services/AuthContext'

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to /login', () => {
    vi.spyOn(AuthCtx, 'useAuth').mockReturnValue({
      user: null,
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
      refresh: vi.fn(),
    } as never)

    render(
      <MemoryRouter initialEntries={['/enterprise/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>Login Page</div>} />
          <Route element={<ProtectedRoute role="enterprise" />}>
            <Route path="/enterprise/dashboard" element={<div>Enterprise Dashboard</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Login Page')).toBeInTheDocument()
  })

  it('renders child route when user has an allowed role', () => {
    vi.spyOn(AuthCtx, 'useAuth').mockReturnValue({
      user: { id: 'u1', name: 'Meera', email: 'm@m.in', role: 'enterprise', status: 'Active' },
      loading: false,
      login: vi.fn(),
      logout: vi.fn(),
      refresh: vi.fn(),
    } as never)

    render(
      <MemoryRouter initialEntries={['/enterprise/dashboard']}>
        <Routes>
          <Route element={<ProtectedRoute role="enterprise" />}>
            <Route path="/enterprise/dashboard" element={<div>Enterprise Dashboard</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Enterprise Dashboard')).toBeInTheDocument()
  })
})
