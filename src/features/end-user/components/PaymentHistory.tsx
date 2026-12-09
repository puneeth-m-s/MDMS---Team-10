import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getBill } from '../services/endUserService'
import { getTariff } from '../../../services/paymentApi'
import { useApiRecord } from '../../../shared/components/useApi'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { StatusBadge } from '../../../shared/components/ui'
import { useFormat } from '../../../shared/i18n/useFormat'
import { downloadPaymentReceipt } from '../../../shared/utils/paymentReceipt'
import type { Bill, Payment } from '../types'

function BillMonth({ billId }: { billId: string }) {
  const { t } = useTranslation('pages')
  const { month } = useFormat()
  const { data: bill, loading, error } = useApiRecord<Bill>('bills', billId)
  if (loading) return <span aria-label={t('paymentHistory.loadingMonth')}>…</span>
  if (error || !bill) return <span>{t('paymentHistory.monthUnavailable')}</span>
  return <>{month(bill.month)}</>
}

function ReceiptAction({ payment }: { payment: Payment }) {
  const { t } = useTranslation('pages')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const download = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const [bill, tariff] = await Promise.all([getBill(payment.billId), getTariff()])
      downloadPaymentReceipt(payment, bill.month, bill, tariff)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return <div className="row-actions">
    <button type="button" className="button button-secondary button-small" disabled={busy || payment.status !== 'Success'} onClick={() => void download()}>
      {busy ? t('paymentHistory.preparingReceipt') : t('paymentHistory.downloadReceipt')}
    </button>
    {failed && <span className="field-error" role="alert">{t('paymentHistory.receiptFailed')}</span>}
  </div>
}

export function PaymentHistory({ userId }: { userId: string }) {
  const { t } = useTranslation('pages')
  const { money, dateTime } = useFormat()
  const columns: TableColumn<Payment>[] = [
    { key: 'createdAt', title: t('paymentHistory.date'), sortable: true, render: (payment) => dateTime(payment.createdAt) },
    { key: 'billId', title: t('paymentHistory.billMonth'), render: (payment) => <BillMonth billId={payment.billId} /> },
    { key: 'amount', title: t('paymentHistory.amount'), sortable: true, render: (payment) => money(payment.amount) },
    { key: 'method', title: t('paymentHistory.method') },
    { key: 'status', title: t('paymentHistory.status'), render: (payment) => <StatusBadge status={payment.status} /> },
    { key: 'transactionId', title: t('paymentHistory.transactionId') },
  ]

  return <>
    <div className="section-heading"><div><h2>{t('paymentHistory.title')}</h2><p>{t('paymentHistory.subtitle')}</p></div></div>
    <DataTable<Payment> resource="payments" columns={columns} baseQuery={{ userId }} sortField="-createdAt" rowAction={(payment) => <ReceiptAction payment={payment} />} />
  </>
}
