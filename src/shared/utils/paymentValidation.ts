export type PaymentMethod = 'UPI' | 'Card' | 'NetBanking'

export interface PaymentInput {
  method: PaymentMethod
  upiId?: string
  cardNumber?: string
  cardExpiry?: string
  cardCvv?: string
  bank?: string
}

export type PaymentErrors = Partial<Record<'upiId' | 'cardNumber' | 'cardExpiry' | 'cardCvv' | 'bank', 'upi' | 'cardNumber' | 'expiryFormat' | 'expired' | 'cvv' | 'bank'>>

const UPI = /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/

export function validatePayment(input: PaymentInput, now: Date = new Date()): PaymentErrors {
  const errors: PaymentErrors = {}
  if (input.method === 'UPI') {
    if (!UPI.test((input.upiId ?? '').trim())) errors.upiId = 'upi'
  } else if (input.method === 'Card') {
    if ((input.cardNumber ?? '').replace(/\D/g, '').length !== 16) errors.cardNumber = 'cardNumber'
    const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec((input.cardExpiry ?? '').trim())
    if (!match) errors.cardExpiry = 'expiryFormat'
    else if (new Date(2000 + Number(match[2]), Number(match[1]), 1) <= now) errors.cardExpiry = 'expired'
    if (!/^\d{3}$/.test(input.cardCvv ?? '')) errors.cardCvv = 'cvv'
  } else if (!(input.bank ?? '').trim()) {
    errors.bank = 'bank'
  }
  return errors
}