import type { Payment } from '../features/end-user/types'
import type { Tariff } from '../shared/utils/billing'
import type { PaymentInput } from '../shared/utils/paymentValidation'
import { http } from './http'
import { toApiError } from './meterApi'

export type PayResult = { status: 'Success' | 'Failed'; message: string; payment: Payment }

let cachedTariff: Tariff | null = null

export async function getTariff(): Promise<Tariff> {
  if (cachedTariff) return cachedTariff
  const data = (await http.get<Tariff>('/billing/tariff')).data
  cachedTariff = data
  return data
}

export async function payBill(billId: string, input: PaymentInput) {
  try {
    return (await http.post<PayResult>('/billing/pay', { billId, ...input })).data
  } catch (error) {
    throw toApiError(error)
  }
}