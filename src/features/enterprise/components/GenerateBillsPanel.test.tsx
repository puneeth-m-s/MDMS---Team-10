import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import i18n from '../../../shared/i18n'
import '../../../shared/i18n/pages'
import http from '../../../services/http'
import { GenerateBillsPanel } from './GenerateBillsPanel'

describe('GenerateBillsPanel', () => {
  it('explicitly renders 0 created when all meters are already billed', async () => {
    const postSpy = vi.spyOn(http, 'post').mockResolvedValueOnce({
      data: { month: '2025-12', created: 0, skipped: 57, noReadings: 0 },
    })

    render(
      <I18nextProvider i18n={i18n}>
        <GenerateBillsPanel />
      </I18nextProvider>,
    )

    fireEvent.change(screen.getByLabelText(/Billing month/i), { target: { value: '2025-12' } })
    fireEvent.click(screen.getByRole('button', { name: /Generate bills/i }))

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        '0 created for 2025-12; 57 skipped (57 already billed, 0 without readings).',
      )
    })

    postSpy.mockRestore()
  })
})
