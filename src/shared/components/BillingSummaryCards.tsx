import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import http from '../../services/http'
import { StatCard } from './ui'
import { useFormat } from '../i18n/useFormat'

type BillingSummary = {
  billedThisMonth: number
  collectedThisMonth: number
  outstanding: number
  overdueCount: number
}

export function BillingSummaryCards({ refreshKey = 0 }: { refreshKey?: number }) {
  const { t } = useTranslation('staff')
  const { money, number } = useFormat()
  const [state, setState] = useState<{ data: BillingSummary | null; error: boolean }>({ data: null, error: false })

  useEffect(() => {
    let active = true
    http.get<BillingSummary>('/stats/billing-summary')
      .then(({ data }) => { if (active) setState({ data, error: false }) })
      .catch(() => { if (active) setState((prev) => ({ data: prev.data, error: true })) })
    return () => { active = false }
  }, [refreshKey])

  const summary = state.data
  return <>
    {state.error && <p className="data-note" role="alert">{t('billingTotals.loadError')}</p>}
    <div className="stat-grid">
      <StatCard label={t('billingTotals.billed')} value={summary ? money(summary.billedThisMonth) : '—'} hint={t('billingTotals.monthToDate')} />
      <StatCard label={t('billingTotals.collected')} value={summary ? money(summary.collectedThisMonth) : '—'} hint={t('billingTotals.monthToDate')} tone="green" />
      <StatCard label={t('billingTotals.outstanding')} value={summary ? money(summary.outstanding) : '—'} hint={t('billingTotals.unpaid')} tone="amber" />
      <StatCard label={t('billingTotals.overdue')} value={summary ? number(summary.overdueCount) : '—'} hint={t('billingTotals.overdueHint')} tone="violet" />
    </div>
  </>
}
