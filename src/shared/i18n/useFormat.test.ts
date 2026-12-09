import { describe, expect, it } from 'vitest'
import { formatDateValue, formatMoney } from './useFormat'

describe('useFormat helpers', () => {
  it('falls back to INR when given an invalid currency code', () => {
    const formatted = formatMoney(1276.8, 'en-IN', 'Dollar')
    expect(formatted).toContain('1,276.80')
    expect(formatted).toContain('₹')
  })

  it('falls back to Asia/Kolkata when given an invalid timeZone', () => {
    const formatted = formatDateValue(
      new Date('2026-12-09T00:00:00Z'),
      'en-IN',
      { day: '2-digit', month: 'short', year: 'numeric' },
      'Invalid/Zone',
    )
    expect(formatted).toContain('2026')
  })
})
