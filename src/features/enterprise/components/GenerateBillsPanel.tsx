import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import http from '../../../services/http'

type GenerateBillsResult = { month: string; created: number; skipped: number; noReadings: number }
type ClearMonthResult = { month: string; cleared: number; kept: number }

function latestFinishedMonth() {
  const date = new Date()
  date.setDate(0)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function GenerateBillsPanel() {
  const { t } = useTranslation('staff')
  const maxMonth = latestFinishedMonth()
  const [month, setMonth] = useState(maxMonth)
  const [busy, setBusy] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [result, setResult] = useState<GenerateBillsResult | null>(null)
  const [resetResult, setResetResult] = useState<ClearMonthResult | null>(null)
  const [failed, setFailed] = useState('')

  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && month <= maxMonth

  const generate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!validMonth || busy || resetBusy) return
    setBusy(true)
    setFailed('')
    setResult(null)
    setResetResult(null)
    try {
      const response = await http.post<GenerateBillsResult>('/billing/generate', { month })
      setResult(response.data)
    } catch {
      setFailed(t('billGeneration.failed'))
    } finally {
      setBusy(false)
    }
  }

  const resetDevMonth = async () => {
    if (!import.meta.env.DEV || !validMonth || busy || resetBusy) return
    setResetBusy(true)
    setFailed('')
    setResult(null)
    setResetResult(null)
    try {
      const response = await http.post<ClearMonthResult>('/billing/dev/clear-month', { month })
      setResetResult(response.data)
    } catch {
      setFailed(t('billGeneration.resetFailed'))
    } finally {
      setResetBusy(false)
    }
  }

  const createdCount = result?.created ?? 0
  const alreadyBilledCount = result?.skipped ?? 0
  const noReadingsCount = result?.noReadings ?? 0

  return <section className="content-card generate-bills-card">
    <div className="generate-bills-row">
      <div className="chart-head"><div><h2>{t('billGeneration.title')}</h2><p>{t('billGeneration.subtitle')}</p></div></div>
      <form className="generate-bills-form" onSubmit={(event) => void generate(event)}>
        <label className="field">{t('billGeneration.month')}<input type="month" value={month} max={maxMonth} onChange={(event) => setMonth(event.target.value)} required /></label>
        <button type="submit" className="button button-primary" disabled={busy || resetBusy || !validMonth}>{busy ? t('billGeneration.working') : t('billGeneration.action')}</button>
        {import.meta.env.DEV && (
          <button type="button" className="button button-secondary" disabled={busy || resetBusy || !validMonth} onClick={() => void resetDevMonth()}>
            {resetBusy ? t('billGeneration.resettingDev') : t('billGeneration.resetDev')}
          </button>
        )}
      </form>
    </div>
    {result && <p className="data-note" role="status">{t('billGeneration.result', { month: result.month, created: String(createdCount), skipped: String(alreadyBilledCount + noReadingsCount), alreadyBilled: String(alreadyBilledCount), noReadings: String(noReadingsCount) })}</p>}
    {resetResult && <p className="data-note" role="status">{t('billGeneration.resetResult', { month: resetResult.month, cleared: String(resetResult.cleared), kept: String(resetResult.kept) })}</p>}
    {failed && <p className="field-error" role="alert">{failed}</p>}
  </section>
}
