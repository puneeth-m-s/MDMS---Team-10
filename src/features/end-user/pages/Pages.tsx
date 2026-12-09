import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { useApiList, useApiRecord } from '../../../shared/components/useApi'
import { useConsumptionSeries } from '../../../shared/components/useConsumptionSeries'
import { usePolling } from '../../../shared/components/usePolling'
import { ChartCard, EmptyState, Loader, PageHeader, StatCard, StatusBadge, Toast } from '../../../shared/components/ui'
import { useFormat } from '../../../shared/i18n/useFormat'
import { groupConsumption, latestDate, previousAnchor, type ChartRange, type ConsumptionInput } from '../../../shared/utils/consumption'
import { fetchAll } from '../../../services/fetchAll'
import { useAuth } from '../../auth/services/AuthContext'
import { PaymentPanel } from '../components/PaymentPanel'
import { PaymentHistory } from '../components/PaymentHistory'
import type { Bill, BillDay, ConsumptionPoint, HourlyReading, Meter, NotificationRecord, Payment, Reading, UserRecord, Zone } from '../types'

// The PDF always uses English: its built-in font cannot draw Kannada letters.
const pdfDate = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

export function DashboardPage() {
  const { t } = useTranslation('pages')
  const { locale, money, date } = useFormat()
  const [range, setRange] = useState('Week')
  const [meterId, setMeterId] = useState('')
  const { tick, lastSynced } = usePolling(10_000)
  const { user: me } = useAuth()
  const userId = me?.id ?? ''
  const { data: user } = useApiRecord<UserRecord>('users', userId)
  const { data: zone } = useApiRecord<Zone>('zones', me?.zoneId ?? '')
  const { data: meters } = useApiList<Meter>('meters', { ownerId: userId }, tick)
  const meter = meters.find((item) => item.id === meterId) ?? meters[0]
  const { data: readingRows, loading: readingsLoading, error: readingsError } = useApiList<Reading>('readings', { meterId: meter?.id ?? '', date: meter?.lastReadingAt.slice(0, 10) ?? '' }, tick)
  const recentReading = readingsLoading || readingsError ? [] : readingRows
  const { data: billRows, loading: billsLoading, error: billsError } = useApiList<Bill>('bills', meter ? { userId, meterId: meter.id, _sort: '-month' } : { userId, _sort: '-month' }, tick)
  const bills = billsLoading || billsError ? [] : billRows
  const { points: series } = useConsumptionSeries(meter?.id ?? '', userId, range, '', tick)
  const latestBill = bills[0]
  const lastPaid = bills.find((bill) => bill.status === 'Paid')
  const outstanding = bills.filter((bill) => bill.status !== 'Paid').reduce((sum, bill) => sum + bill.amount, 0)
  const today = new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return <>
    <div className="welcome-card"><div><p className="eyebrow">{today.toUpperCase()}</p><h2>{t('dashboard.greeting', { name: user?.name?.split(' ')[0] ?? '' })} 👋</h2><p>{t('dashboard.tagline')}</p></div><div className="welcome-meta"><div><small>{t('dashboard.lastSynced')}</small><strong>{lastSynced.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</strong></div><div><small>{t('dashboard.dataSource')}</small><strong>{meter?.id ?? t('dashboard.meterPending')}</strong></div><div><small>{t('dashboard.meterStatus')}</small><strong>{meter ? t(`status.${meter.status}`) : '—'}</strong></div></div></div>
    <PageHeader title={t('dashboard.title')} subtitle={t('dashboard.subtitle', { zone: zone?.name ?? '—', status: zone ? t(`status.${zone.status}`) : '—' })} action={meters.length > 1 ? <label className="filter-control"><span>{t('dashboard.viewingMeter')}</span><select value={meter?.id ?? ''} onChange={(event) => setMeterId(event.target.value)}>{meters.map((item) => <option key={item.id} value={item.id}>{item.id}{item.address ? ` · ${item.address}` : ''} · {t(`status.${item.status}`)}</option>)}</select></label> : undefined} />
    {(readingsError || billsError) && <p className="data-note" role="alert">{t('dashboard.meterDataError')}</p>}
    <div className="stat-grid">
      <StatCard label={t('dashboard.currentConsumption')} value={recentReading[0] ? `${recentReading[0].difference.toFixed(1)} kWh` : '—'} hint={t('dashboard.latestDaily')} />
      <StatCard label={t('dashboard.monthBill')} value={latestBill ? money(latestBill.amount) : '—'} hint={latestBill ? t('dashboard.due', { date: date(latestBill.dueDate) }) : t('dashboard.noBill')} tone="green" />
      <StatCard label={t('dashboard.outstanding')} value={money(outstanding)} hint={t('dashboard.acrossUnpaid')} tone="amber" />
      <StatCard label={t('dashboard.lastPayment')} value={lastPaid ? money(lastPaid.amount) : '—'} hint={lastPaid?.paidOn ? t('dashboard.paidOn', { date: date(lastPaid.paidOn) }) : t('dashboard.noPayment')} tone="violet" />
    </div>
    <div className="dashboard-grid">
      <ChartCard title={t('dashboard.chartTitle')} data={series} range={range} onRangeChange={setRange} valueLabel="kWh" showPrevious />
      <section className="surface-card quick-card"><h2>{t('dashboard.quickActions')}</h2><p>{t('dashboard.quickSub')}</p><div className="quick-actions"><QuickAction to="/user/bills" icon="₹" label={t('dashboard.payBill')} /><QuickAction to="/user/bills" icon="▤" label={t('dashboard.billHistory')} /><QuickAction to="/user/meter-data" icon="⌁" label={t('dashboard.detailedUsage')} /><QuickAction to="/user/alerts" icon="◉" label={t('dashboard.manageNotifications')} /></div></section>
    </div>
  </>
}

function QuickAction({ to, icon, label }: { to: string; icon: string; label: string }) {
  return <Link to={to} className="quick-action"><span><i>{icon}</i>{label}</span><b>→</b></Link>
}

export function BillsPage() {
  const { t } = useTranslation('pages')
  const { money, date, month } = useFormat()
  const { user } = useAuth()
  const columns: TableColumn<Bill>[] = [
    { key: 'month', title: t('bills.month'), sortable: true, render: (bill) => month(bill.month) },
    { key: 'amount', title: t('bills.amount'), sortable: true, render: (bill) => <strong>{money(bill.amount)}</strong> },
    { key: 'dueDate', title: t('bills.dueDate'), sortable: true, render: (bill) => date(bill.dueDate) },
    { key: 'status', title: t('bills.status'), render: (bill) => <StatusBadge status={bill.status} /> },
  ]
  const statusLabels = { Pending: t('status.Pending'), Paid: t('status.Paid'), Overdue: t('status.Overdue') }
  return <>
    <PageHeader title={t('bills.title')} subtitle={t('bills.subtitle')} />
    <DataTable<Bill> resource="bills" columns={columns} baseQuery={{ userId: user?.id ?? '' }} searchField="month" searchLabel={t('bills.searchMonth')} filterField="status" filterOptions={['Pending', 'Paid', 'Overdue']} filterLabels={statusLabels} sortField="-month" rowAction={(bill) => <div className="row-actions"><Link className="button button-secondary button-small" to={`/user/bills/${bill.id}`}>{t('bills.view')}</Link>{bill.status !== 'Paid' && <Link className="button button-quiet button-small" to={`/user/bills/${bill.id}#payment`}>{t('bills.pay')}</Link>}</div>} />
    <p className="data-note">{t('bills.note')}</p>
    <PaymentHistory userId={user?.id ?? ''} />
  </>
}

export function BillDetailPage() {
  const { t } = useTranslation('pages')
  const { money, date, month } = useFormat()
  const { billId = '' } = useParams()
  const { user } = useAuth()
  const { data: bill, loading, error } = useApiRecord<Bill>('bills', billId)
  const [days, setDays] = useState<BillDay[]>([])
  const [daysReady, setDaysReady] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [payOpen, setPayOpen] = useState(window.location.hash === '#payment')
  const [paid, setPaid] = useState<Payment | null>(null)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const currentBillId = bill?.id

  // All days of the month (not just the 8 in the table) for the PDF and for printing.
  useEffect(() => {
    if (!currentBillId) return
    let active = true
    fetchAll<BillDay>('billDays', { billId: currentBillId, _sort: 'date' })
      .then((rows) => { if (active) setDays(rows) })
      .catch(() => { /* the PDF button tries again */ })
      .finally(() => { if (active) setDaysReady(true) })
    return () => { active = false }
  }, [currentBillId])

  const dailyColumns: TableColumn<BillDay>[] = [
    { key: 'date', title: t('billDetail.date'), sortable: true, render: (row) => date(row.date) },
    { key: 'reading', title: t('billDetail.reading'), render: (row) => row.reading.toFixed(1) },
    { key: 'consumption', title: t('billDetail.consumption'), render: (row) => `${row.consumption.toFixed(1)} kWh` },
    { key: 'cost', title: t('billDetail.cost'), render: (row) => money(row.cost) },
  ]
  if (loading) return <Loader />
  if (error || !bill) return <EmptyState title={t('billDetail.notFound')} message={t('billDetail.notFoundMessage')} />
  const titleMonth = month(bill.month)
  const status = paid ? 'Paid' : bill.status

  const downloadBillPdf = async () => {
    setPdfBusy(true)
    try {
      const rows = days.length > 0 ? days : await fetchAll<BillDay>('billDays', { billId: bill.id, _sort: 'date' })
      const rs = (amount: number, digits = 2) => `Rs. ${new Intl.NumberFormat('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount)}`
      const englishMonth = new Date(`${bill.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
      const { downloadPdf } = await import('../../../shared/utils/pdf') // loaded only when a PDF is made
      downloadPdf({
        filename: `bill-${bill.month}.pdf`,
        title: 'MDMS electricity bill',
        orientation: 'portrait',
        subtitle: `Customer: ${user?.name ?? ''}. Meter: ${bill.meterId}. Billing month: ${englishMonth}. Generated ${new Date().toLocaleDateString('en-IN')}.`,
        sections: [
          { heading: 'Bill summary', head: ['Total amount', 'Due date', 'Status', 'Units used'], body: [[rs(bill.amount), pdfDate(bill.dueDate), status, `${bill.units.toFixed(1)} kWh`]] },
          { heading: 'Charge breakdown', head: ['Energy', 'Fixed', 'Tax', 'Late fee', 'Total'], body: [[rs(bill.energyCharge), rs(bill.fixedCharge), rs(bill.tax), rs(bill.lateFee), rs(bill.amount)]] },
          { heading: 'Daily usage and charges', head: ['Date', 'Reading (kWh)', 'Consumption (kWh)', 'Cost'], body: rows.map((day) => [pdfDate(day.date), day.reading.toFixed(1), day.consumption.toFixed(1), rs(day.cost)]) },
        ],
      })
      setToast({ message: t('billDetail.pdfDone'), tone: 'success' })
    } catch {
      setToast({ message: t('billDetail.pdfFailed'), tone: 'error' })
    } finally {
      setPdfBusy(false)
    }
  }

  return <>
    <PageHeader title={t('billDetail.title')} subtitle={titleMonth} action={<Link className="button button-secondary" to="/user/bills">{t('billDetail.allBills')}</Link>} />
    <div className="content-card"><h2>{t('billDetail.summary')}</h2><div className="detail-grid"><Detail label={t('billDetail.billingMonth')} value={titleMonth} /><Detail label={t('billDetail.totalAmount')} value={money(bill.amount)} /><Detail label={t('billDetail.dueDate')} value={date(bill.dueDate)} /><Detail label={t('billDetail.status')} value={<StatusBadge status={status} />} /></div></div>
    <div className="content-card"><h2>{t('billDetail.breakdown')}</h2><div className="detail-grid">
      <Detail label={t('billDetail.units')} value={`${bill.units.toFixed(1)} kWh`} />
      <Detail label={t('billDetail.energy')} value={money(bill.energyCharge)} />
      <Detail label={t('billDetail.fixed')} value={money(bill.fixedCharge)} />
      <Detail label={t('billDetail.tax')} value={money(bill.tax)} />
      <Detail label={t('billDetail.lateFee')} value={money(bill.lateFee)} />
      <Detail label={t('billDetail.total')} value={money(bill.amount)} />
    </div></div>
    <div className="section-heading"><div><h2>{t('billDetail.daily')}</h2><p>{t('billDetail.dailySub')}</p></div></div>
    <DataTable<BillDay> resource="billDays" columns={dailyColumns} baseQuery={{ billId: bill.id }} sortField="date" />
    <div className="form-actions" id="payment">
      <button className="button button-secondary" disabled={pdfBusy} onClick={() => void downloadBillPdf()}>{pdfBusy ? t('billDetail.preparing') : t('billDetail.downloadPdf')}</button>
      <button className="button button-secondary" disabled={!daysReady} onClick={() => window.print()}>{t('billDetail.print')}</button>
      <button className="button button-primary" disabled={status === 'Paid'} onClick={() => setPayOpen(true)}>{status === 'Paid' ? t('status.Paid') : t('billDetail.payNow')}</button>
    </div>
    <div className="print-only">
      <h1>{t('billDetail.printTitle')}</h1>
      <p>{t('billDetail.customer')}: {user?.name} · {t('billDetail.meter')}: {bill.meterId} · {t('billDetail.billingMonth')}: {titleMonth}</p>
      <p>{t('billDetail.totalAmount')}: {money(bill.amount)} · {t('billDetail.dueDate')}: {date(bill.dueDate)} · {t('billDetail.status')}: {t(`status.${status}`, { defaultValue: status })} · {t('billDetail.units')}: {bill.units.toFixed(1)} kWh</p>
      <p>{t('billDetail.energy')}: {money(bill.energyCharge)} · {t('billDetail.fixed')}: {money(bill.fixedCharge)} · {t('billDetail.tax')}: {money(bill.tax)} · {t('billDetail.lateFee')}: {money(bill.lateFee)}</p>
      <table>
        <thead><tr><th>{t('billDetail.date')}</th><th>{t('billDetail.reading')}</th><th>{t('billDetail.consumption')}</th><th>{t('billDetail.cost')}</th></tr></thead>
        <tbody>{days.map((day) => <tr key={day.id}><td>{date(day.date)}</td><td>{day.reading.toFixed(1)}</td><td>{day.consumption.toFixed(1)}</td><td>{money(day.cost)}</td></tr>)}</tbody>
      </table>
    </div>
    {payOpen && (status !== 'Paid' || paid) && <PaymentPanel bill={bill} onPaid={setPaid} onClose={() => setPayOpen(false)} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

type TableRow = { id: string; meterId: string; date: string; reading: number; difference: number; notes: string }
const RANGES = ['Day', 'Week', 'Month', 'Year'] as const

export function MeterDataPage() {
  const { t } = useTranslation(['pages', 'translation'])
  const { date, locale } = useFormat()
  const { user } = useAuth()
  const userId = user?.id ?? ''
  const [range, setRange] = useState<(typeof RANGES)[number]>('Week')
  const [chartDate, setChartDate] = useState('') // empty = the newest data available
  const [startDate, setStartDate] = useState('2026-10-26')
  const [endDate, setEndDate] = useState('2026-11-25')
  const { data: meter } = useApiList<Meter>('meters', { ownerId: userId })
  const meterId = meter[0]?.id ?? ''
  const { tick, lastSynced } = usePolling(10_000, Boolean(meterId))
  const [hourly, setHourly] = useState<ConsumptionInput[]>([])
  const [daily, setDaily] = useState<ConsumptionInput[]>([])
  const [chartState, setChartState] = useState<{ meterId: string; failed: boolean }>({ meterId: '', failed: false })
  const chartLoading = Boolean(meterId) && chartState.meterId !== meterId
  const chartFailed = chartState.meterId === meterId && chartState.failed

  // Day and Week are calculated from hourly readings (last 15 days), Month and Year from daily readings (last 366 days).
  useEffect(() => {
    if (!meterId) return
    let active = true
    const sinceHour = new Date(Date.now() - 15 * 86_400_000).toISOString()
    const sinceDay = new Date(Date.now() - 366 * 86_400_000).toISOString().slice(0, 10)
    Promise.all([
      fetchAll<HourlyReading>('hourlyReadings', { meterId, 'timestamp:gte': sinceHour }),
      fetchAll<Reading>('readings', { meterId, 'date:gte': sinceDay }),
    ])
      .then(([hours, days]) => {
        if (!active) return
        setHourly(hours.map((row) => ({ timestamp: row.timestamp, consumption: row.consumption })))
        setDaily(days.map((row) => ({ timestamp: `${row.date.slice(0, 10)}T00:00:00Z`, consumption: row.difference })))
        setChartState({ meterId, failed: false })
      })
      .catch(() => { if (active) setChartState({ meterId, failed: true }) })
    return () => { active = false }
  }, [meterId, tick])

  const points = useMemo<ConsumptionPoint[]>(() => {
    const key = range.toLowerCase() as ChartRange
    const source = key === 'day' || key === 'week' ? hourly : daily
    const anchor = chartDate ? new Date(`${chartDate}T00:00:00Z`) : latestDate(source)
    const current = groupConsumption(source, key, anchor)
    const before = groupConsumption(source, key, previousAnchor(key, anchor))
    return current.slice(0, 60).map((bucket, index) => ({ id: `${key}-${index}`, scope: 'user', scopeId: userId, range: key, period: bucket.label, value: bucket.value, previous: before[index]?.value ?? 0 }))
  }, [range, chartDate, hourly, daily, userId])
  const hasData = points.some((point) => point.value > 0)

  const columns: TableColumn<TableRow>[] = [
    { key: 'date', title: t('meterData.date'), sortable: true, render: (row) => date(row.date) },
    { key: 'reading', title: t('meterData.reading'), render: (row) => `${row.reading.toLocaleString('en-IN')} kWh` },
    { key: 'difference', title: t('meterData.difference'), render: (row) => `${row.difference.toFixed(1)} kWh` },
    { key: 'notes', title: t('meterData.notes') },
  ]
  return <><PageHeader title={t('meterData.title')} subtitle={t('meterData.subtitle')} action={<span className="data-note" role="status">{t('translation:common.lastSynced')}: {lastSynced.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>} />
    <section className="content-card">
      <div className="chart-head"><div><h2>{t('meterData.comparison')}</h2><p>{t('meterData.comparisonSub', { meter: meterId || t('meterData.meterReadings') })}</p></div><div className="range-toggle">{RANGES.map((item) => <button type="button" className={range === item ? 'selected' : ''} key={item} onClick={() => setRange(item)}>{t(`ranges.${item}`)}</button>)}</div></div>
      <div className="date-range-row"><label className="field">{t('meterData.chartDate')}<input type="date" value={chartDate} onChange={(event) => setChartDate(event.target.value)} /></label></div>
      <p className="data-note">{t('meterData.chartNote')}</p>
    </section>
    {chartLoading ? <Loader /> : chartFailed ? <EmptyState title={t('meterData.loadError')} message={t('meterData.loadErrorMessage')} /> : <>
      <ChartCard title={t('meterData.trend')} data={points} kind="line" valueLabel={t('meterData.current')} showPrevious />
      {!hasData && <p className="data-note">{t('meterData.noData')}</p>}
    </>}
    <div className="section-heading"><div><h2>{t('meterData.history')}</h2><p>{t('meterData.historySub')}</p></div></div>
    <div className="date-range-row"><label className="field">{t('meterData.from')}<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label className="field">{t('meterData.to')}<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label></div>
    <DataTable<TableRow> resource="readings" columns={columns} baseQuery={{ meterId, 'date:gte': startDate, 'date:lte': endDate }} searchField="date" searchLabel={t('meterData.searchDate')} sortField="-date" />
  </>
}

export function AlertsPage() {
  const { t } = useTranslation('pages')
  const { date } = useFormat()
  const { user } = useAuth()
  const columns: TableColumn<NotificationRecord>[] = [
    { key: 'title', title: t('alerts.notification'), render: (row) => <span className={row.read ? '' : 'notification-unread'}><strong>{row.title}</strong><small className="cell-subtitle">{row.message}</small></span> },
    { key: 'type', title: t('alerts.type') },
    { key: 'read', title: t('alerts.status'), render: (row) => <StatusBadge status={row.read ? 'Read' : 'Unread'} /> },
    { key: 'createdAt', title: t('alerts.received'), sortable: true, render: (row) => date(row.createdAt) },
  ]
  return <><PageHeader title={t('alerts.title')} subtitle={t('alerts.subtitle')} /><DataTable<NotificationRecord> resource="notifications" columns={columns} baseQuery={{ userId: user?.id ?? '' }} searchField="title" searchLabel={t('alerts.search')} filterField="read" filterOptions={['false', 'true']} filterLabels={{ 'false': t('status.Unread'), 'true': t('status.Read') }} sortField="-createdAt" /></>
}

function Detail({ label, value }: { label: string; value: string | ReactNode }) {
  return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div>
}
