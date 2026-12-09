import { describe, expect, it } from 'vitest'
import { validatePayment } from './paymentValidation'

const now = new Date('2026-12-08T10:00:00Z')
const goodCard = { method: 'Card' as const, cardNumber: '4242 4242 4242 4242', cardExpiry: '12/30', cardCvv: '123' }

describe('validatePayment', () => {
  it('accepts a valid UPI id', () => expect(validatePayment({ method: 'UPI', upiId: 'ana@okbank' }, now)).toEqual({}))
  it('rejects a UPI id without a bank', () => expect(validatePayment({ method: 'UPI', upiId: 'ana' }, now).upiId).toBe('upi'))
  it('accepts a 16 digit card with spaces', () => expect(validatePayment(goodCard, now)).toEqual({}))
  it('rejects a short card number', () => expect(validatePayment({ ...goodCard, cardNumber: '4242 4242' }, now).cardNumber).toBe('cardNumber'))
  it('rejects a wrong expiry format', () => expect(validatePayment({ ...goodCard, cardExpiry: '2030' }, now).cardExpiry).toBe('expiryFormat'))
  it('rejects an expired card but accepts the current month', () => {
    expect(validatePayment({ ...goodCard, cardExpiry: '11/26' }, now).cardExpiry).toBe('expired')
    expect(validatePayment({ ...goodCard, cardExpiry: '12/26' }, now).cardExpiry).toBeUndefined()
  })
  it('rejects a CVV that is not 3 digits', () => expect(validatePayment({ ...goodCard, cardCvv: '12' }, now).cardCvv).toBe('cvv'))
  it('requires a bank for net banking', () => expect(validatePayment({ method: 'NetBanking', bank: ' ' }, now).bank).toBe('bank'))
  it('accepts net banking with a bank', () => expect(validatePayment({ method: 'NetBanking', bank: 'State Bank' }, now)).toEqual({}))
})