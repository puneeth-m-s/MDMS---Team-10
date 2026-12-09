import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import i18n from '../i18n'
import { DataTable } from './DataTable'
import * as registry from '../services/resourceRegistry'

describe('DataTable', () => {
  it('renders rows returned from resourceRegistry', async () => {
    vi.spyOn(registry, 'getResourcePage').mockResolvedValueOnce({
      data: [{ id: 'z1', name: 'Mangalore', status: 'Active' }],
      items: 1,
      pages: 1,
      first: 1,
      prev: null,
      next: null,
      last: 1,
    })

    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <DataTable<{ id: string; name: string; status: string }>
            resource="zones"
            columns={[
              { key: 'name', title: 'Zone' },
              { key: 'status', title: 'Status' },
            ]}
          />
        </MemoryRouter>
      </I18nextProvider>,
    )

    await waitFor(() => {
      expect(screen.getByText('Mangalore')).toBeInTheDocument()
    })
  })
})
