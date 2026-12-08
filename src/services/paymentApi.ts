import type { Payment } from '../features/end-user/types'
import type { PaymentInput } from '../shared/utils/paymentValidation'
import { http } from './http'
import { toApiError } from './meterApi'

export type PayResult = { status: 'Success' | 'Failed'; message: string; payment: Payment }

export async function payBill(billId: string, input: PaymentInput) {
  try {
    return (await http.post<PayResult>('/billing/pay', { billId, ...input })).data
  } catch (error) {
    throw toApiError(error)
  }
}