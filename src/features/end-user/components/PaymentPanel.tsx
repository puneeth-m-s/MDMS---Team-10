import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../../../services/meterApi'
import { getBill } from '../services/endUserService'
import { getTariff, payBill } from '../../../services/paymentApi'
import { Modal, SelectInput, TextInput } from '../../../shared/components/ui'
import { useFormat } from '../../../shared/i18n/useFormat'
import { resolveBillBreakdown, type Tariff } from '../../../shared/utils/billing'
import { validatePayment, type PaymentMethod } from '../../../shared/utils/paymentValidation'
import { downloadPaymentReceipt } from '../../../shared/utils/paymentReceipt'
import type { Bill, Payment } from '../types'

const BANKS = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Canara Bank']
const METHODS: PaymentMethod[] = ['UPI', 'Card', 'NetBanking']
type Stage = 'form' | 'processing' | 'success' | 'failed'

export function PaymentPanel({ bill, onPaid, onClose }: { bill: Bill; onPaid: (payment: Payment) => void; onClose: () => void }) {
  const { t } = useTranslation('pages')
  const { money, dateTime, month } = useFormat()
  const navigate = useNavigate()
  const [fullBill, setFullBill] = useState<Bill>(bill)
  const [tariff, setTariff] = useState<Tariff | null>(null)
  const [method, setMethod] = useState<PaymentMethod>('UPI')
  const [upiId, setUpiId] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [bank, setBank] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [stage, setStage] = useState<Stage>('form')
  const [result, setResult] = useState<{ payment: Payment; message: string } | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([getBill(bill.id).catch(() => bill), getTariff()])
      .then(([loadedBill, loadedTariff]) => {
        if (!active) return
        setFullBill(loadedBill)
        setTariff(loadedTariff)
      })
      .catch(() => { /* fallback to bill totals */ })
    return () => { active = false }
  }, [bill])

  const close = () => { if (stage !== 'processing') onClose() }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (stage === 'processing') return // a second press while waiting does nothing
    const input = { method, upiId, cardNumber, cardExpiry, cardCvv, bank }
    const found = validatePayment(input)
    const messages = Object.fromEntries(Object.entries(found).map(([field, code]) => [field, t(`payment.err.${code}`)]))
    setErrors(messages)
    setFormError('')
    if (Object.keys(messages).length > 0) return

    setStage('processing')
    try {
      const response = await payBill(bill.id, input)
      setResult({ payment: response.payment, message: response.message })
      if (response.status === 'Success') {
        setStage('success')
        onPaid(response.payment)
      } else {
        setStage('failed')
      }
    } catch (error) {
      setStage('form')
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors)
        setFormError(Object.keys(error.fieldErrors).length > 0 ? '' : error.message)
      } else {
        setFormError(t('payment.tryAgain'))
      }
    }
  }

  if (stage === 'success' && result) {
    return <Modal title={t('payment.title')} onClose={onClose}>
      <div className="pay-result pay-success" role="status">
        <div className="pay-mark" aria-hidden="true">✓</div>
        <h3>{t('payment.successTitle')}</h3>
        <p>{t('payment.transaction')}: <strong>{result.payment.transactionId}</strong></p>
        <p>{money(result.payment.amount)} · {dateTime(result.payment.createdAt)}</p>
        <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => downloadPaymentReceipt(result.payment, fullBill.month, fullBill, tariff ?? undefined)}>{t('paymentHistory.downloadReceipt')}</button><button type="button" className="button button-primary" onClick={() => navigate('/user/bills')}>{t('payment.backToBills')}</button></div>
      </div>
    </Modal>
  }

  if (stage === 'failed' && result) {
    return <Modal title={t('payment.title')} onClose={onClose}>
      <div className="pay-result pay-failed" role="alert">
        <div className="pay-mark" aria-hidden="true">!</div>
        <h3>{t('payment.failedTitle')}</h3>
        <p>{result.message}</p>
        <div className="modal-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>{t('payment.cancel')}</button>
          <button type="button" className="button button-primary" onClick={() => setStage('form')}>{t('payment.retry')}</button>
        </div>
      </div>
    </Modal>
  }

  const busy = stage === 'processing'
  const breakdown = tariff ? resolveBillBreakdown(fullBill, tariff) : null
  const slabs = breakdown?.slabs ?? []
  const displayUnits = breakdown?.units ?? fullBill.units
  const displayEnergy = breakdown?.energyCharge ?? fullBill.energyCharge
  const displayFixed = breakdown?.fixedCharge ?? fullBill.fixedCharge
  const displayTax = breakdown?.tax ?? fullBill.tax
  const displayLateFee = breakdown?.lateFee ?? fullBill.lateFee
  const displayTotal = breakdown?.total ?? fullBill.amount
  return <Modal title={t('payment.title')} onClose={close}>
    <div className="detail-grid pay-summary">
      <div className="detail-item"><small>{t('billDetail.billingMonth')}</small><strong>{month(fullBill.month)}</strong></div>
      <div className="detail-item"><small>{t('billDetail.meter')}</small><strong>{fullBill.meterId}</strong></div>
      <div className="detail-item"><small>{t('payment.units')}</small><strong>{displayUnits.toFixed(1)} kWh</strong></div>
      {slabs.map((s, i) => (
        <div className="detail-item" key={i}>
          <small>{s.to !== null ? `Slab ${i + 1} (${s.from}–${s.to})` : `Slab ${i + 1} (>${s.from - 1})`} @ {money(s.rate)}</small>
          <strong>{s.units.toFixed(1)} × {money(s.rate)} = {money(s.amount)}</strong>
        </div>
      ))}
      <div className="detail-item"><small>{t('billDetail.energy')}</small><strong>{money(displayEnergy)}</strong></div>
      <div className="detail-item"><small>{t('billDetail.fixed')}</small><strong>{money(displayFixed)}</strong></div>
      <div className="detail-item"><small>{t('billDetail.tax')}</small><strong>{money(displayTax)}</strong></div>
      <div className="detail-item"><small>{t('payment.lateFee')}</small><strong>{money(displayLateFee)}</strong></div>
      <div className="detail-item"><small>{t('payment.total')}</small><strong>{money(displayTotal)}</strong></div>
    </div>
    <form className="form-grid" onSubmit={submit} noValidate>
      <fieldset className="form-span pay-methods">
        <legend>{t('payment.method')}</legend>
        {METHODS.map((item) => <label className="form-check" key={item}><input type="radio" name="method" checked={method === item} disabled={busy} onChange={() => { setMethod(item); setErrors({}) }} />{t(`payment.methods.${item}`)}</label>)}
      </fieldset>
      {method === 'UPI' && <div className="form-span"><TextInput label={t('payment.upiId')} value={upiId} onChange={setUpiId} error={errors.upiId} /></div>}
      {method === 'Card' && <>
        <div className="form-span"><TextInput label={t('payment.cardNumber')} value={cardNumber} onChange={setCardNumber} error={errors.cardNumber} /></div>
        <TextInput label={t('payment.expiry')} value={cardExpiry} onChange={setCardExpiry} error={errors.cardExpiry} />
        <TextInput label={t('payment.cvv')} type="password" value={cardCvv} onChange={setCardCvv} error={errors.cardCvv} />
        <p className="data-note form-span">{t('payment.testNote')}</p>
      </>}
      {method === 'NetBanking' && <div className="form-span"><SelectInput label={t('payment.bank')} value={bank} onChange={setBank} options={[{ label: t('payment.chooseBank'), value: '' }, ...BANKS.map((name) => ({ label: name, value: name }))]} />{errors.bank && <p className="field-error">{errors.bank}</p>}</div>}
      {formError && <p className="field-error form-span" role="alert">{formError}</p>}
      <div className="form-actions">
        <button type="button" className="button button-secondary" disabled={busy} onClick={close}>{t('payment.cancel')}</button>
        <button type="submit" className="button button-primary" disabled={busy}>{busy ? <><span className="spinner" aria-hidden="true" /> {t('payment.processing')}</> : t('payment.pay', { amount: money(bill.amount) })}</button>
      </div>
    </form>
  </Modal>
}
