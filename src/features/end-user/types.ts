export type PaymentMethod = 'UPI' | 'Card' | 'NetBanking'

export interface Payment {
  id: string
  billId: string
  userId: string
  meterId: string
  amount: number
  method: PaymentMethod
  reference: string
  transactionId: string
  status: 'Success' | 'Failed'
  failureReason: string | null
  createdAt: string
}