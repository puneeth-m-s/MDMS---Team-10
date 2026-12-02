import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { useApiList, useApiRecord } from '../../../shared/components/useApi'
import { ChartCard, EmptyState, Loader, PageHeader, SelectInput, StatCard, StatusBadge } from '../../../shared/components/ui'
import { useAuth } from '../../../shared/auth/AuthContext'
import { buildConsumptionSeries } from '../../../shared/utils/consumption'
import { printHtmlAsPdf } from '../../../shared/utils/pdf'
import { updateRecord } from '../../../services/mutations'
import { getList } from '../../../services/dataService'
import type { Bill, BillDay, HourlyReading, Meter, NotificationRecord, Reading, UserRecord, Zone } from '../types'

const formatMoney = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount)
const formatDate = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

export function DashboardPage() {
  const { user } = useAuth()
  const [range, setRange] = useState<'Day' | 'Week' | 'Month' | 'Year'>('Week')
  const [selectedMeterId, setSelectedMeterId] = useState('')
  const userId = user?.id ?? '__no_user__'
  const { data: profile } = useApiRecord<UserRecord>('users', userId)
  const { data: zone } = useApiRecord<Zone>('zones', profile?.zoneId ?? '__no_zone__')
  const { data: meters } = useApiList<Meter>('meters', { ownerId: userId })
  const meter = meters.find((item) => item.id === selectedMeterId) ?? meters[0]
  const meterId = meter?.id ?? '__no_meter__'
  const { data: readings } = useApiList<Reading>('readings', { meterId, _sort: 'date' })
  const { data: hourly } = useApiList<HourlyReading>('hourlyReadings', { meterId, _sort: 'timestamp' })
  const series = buildConsumptionSeries(readings, hourly, 'user', userId, range)
  const { data: bills } = useApiList<Bill>('bills', { userId, _sort: '-month' })
  const latestBill = bills[0]
  const lastPaid = bills.find((bill) => bill.status === 'Paid')
  const outstanding = bills.filter((bill) => bill.status !== 'Paid').reduce((sum, bill) => sum + bill.amount, 0)
  const latestReading = readings.at(-1)
  const zoneName = zone?.name ?? 'your service area'
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return <>
    <div className="welcome-card"><div><p className="eyebrow">{today.toUpperCase()}</p><h2>Welcome back, {profile?.name?.split(' ')[0] ?? user?.name?.split(' ')[0] ?? 'there'}</h2><p>Your energy, made easier to understand.</p></div><div className="welcome-meta"><div><small>Last synced</small><strong>{meter ? new Date(meter.lastReadingAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}</strong></div><div><small>Data source</small><strong>{meter?.id ?? 'Meter pending'}</strong></div></div></div>
    <PageHeader title="Your energy overview" subtitle={`Here is what is happening at your home in ${zoneName}.`} />
    <div className="stat-grid"><StatCard label="Current consumption" value={latestReading ? `${latestReading.difference.toFixed(1)} kWh` : '—'} hint="Latest daily usage" /><StatCard label="This month's bill" value={latestBill ? formatMoney(latestBill.amount) : '—'} hint={latestBill ? `Due ${formatDate(latestBill.dueDate)}` : 'No bill available'} tone="green" /><StatCard label="Outstanding balance" value={formatMoney(outstanding)} hint="Across unpaid bills" tone="amber" /><StatCard label="Last payment" value={lastPaid ? formatMoney(lastPaid.amount) : '—'} hint={lastPaid?.paidOn ? `Paid ${formatDate(lastPaid.paidOn)}` : 'No payment recorded'} tone="violet" /></div>
    {meters.length > 1 && <div className="date-range-row"><SelectInput label="Meter" value={meterId} onChange={setSelectedMeterId} options={meters.map((item) => ({ label: item.id, value: item.id }))} /></div>}
    <div className="dashboard-grid"><ChartCard title="Consumption overview" data={series} range={range} onRangeChange={(value) => setRange(value as typeof range)} ranges={['Day', 'Week', 'Month', 'Year']} valueLabel="kWh" /><section className="surface-card quick-card"><h2>Quick actions</h2><p>Jump to the things you need most.</p><div className="quick-actions"><QuickAction to="/user/bills" icon="₹" label="View bills" /><QuickAction to="/user/bills" icon="▤" label="View bill history" /><QuickAction to="/user/meter-data" icon="⌁" label="View detailed usage" /><QuickAction to="/user/alerts" icon="◉" label="Manage notifications" /></div></section></div>
  </>
}
function QuickAction({ to, icon, label }: { to: string; icon: string; label: string }) {
  return <Link to={to} className="quick-action"><span><i>{icon}</i>{label}</span><b>→</b></Link>
}

export function BillsPage() {
  const { user } = useAuth()
  const columns: TableColumn<Bill>[] = [
    { key: 'month', title: 'Billing month', sortable: true, render: (bill) => new Date(`${bill.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) },
    { key: 'amount', title: 'Amount', sortable: true, render: (bill) => <strong>{formatMoney(bill.amount)}</strong> },
    { key: 'dueDate', title: 'Due date', sortable: true, render: (bill) => formatDate(bill.dueDate) },
    { key: 'status', title: 'Status', render: (bill) => <StatusBadge status={bill.status} /> },
  ]
  return <><PageHeader title="My bills" subtitle="Review your billing history and payment status." /><DataTable<Bill> resource="bills" columns={columns} baseQuery={{ userId: user?.id ?? '__no_user__' }} searchField="month" searchLabel="Search billing month" filterField="status" filterOptions={['Pending', 'Paid', 'Overdue']} sortField="-month" rowAction={(bill) => <Link className="button button-secondary button-small" to={`/user/bills/${bill.id}`}>View</Link>} /><p className="data-note">All bills are generated on the 1st of every month.</p></>
}
export function BillDetailPage() {
  const { user } = useAuth()
  const { billId = '' } = useParams()
  const { data: bill, loading, error } = useApiRecord<Bill>('bills', billId)
  const { data: days } = useApiList<BillDay>('billDays', bill ? { billId: bill.id, _sort: 'date' } : { billId: '__no_bill__' })
  const dailyColumns: TableColumn<BillDay>[] = [
    { key: 'date', title: 'Date', sortable: true, render: (row) => formatDate(row.date) },
    { key: 'reading', title: 'Reading (kWh)', render: (row) => row.reading.toFixed(1) },
    { key: 'consumption', title: 'Consumption', render: (row) => `${row.consumption.toFixed(1)} kWh` },
    { key: 'cost', title: 'Cost', render: (row) => formatMoney(row.cost) },
  ]
  if (loading) return <Loader />
  if (error || !bill || bill.userId !== user?.id) return <EmptyState title="Bill not found" message="This bill is unavailable for your account." />
  const titleMonth = new Date(`${bill.month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const printBill = () => printHtmlAsPdf(`Bill ${titleMonth}`, ['Date', 'Reading (kWh)', 'Consumption', 'Cost'], days.map((day) => [formatDate(day.date), day.reading.toFixed(1), `${day.consumption.toFixed(1)} kWh`, formatMoney(day.cost)]))
  return <><PageHeader title="Bill details" subtitle={titleMonth} action={<Link className="button button-secondary" to="/user/bills">Back to bills</Link>} /><div className="content-card"><h2>Bill summary</h2><div className="detail-grid"><Detail label="Billing month" value={titleMonth} /><Detail label="Total amount" value={formatMoney(bill.amount)} /><Detail label="Due date" value={formatDate(bill.dueDate)} /><Detail label="Status" value={<StatusBadge status={bill.status} />} /></div></div><div className="section-heading"><div><h2>Daily usage & charges</h2><p>Meter readings recorded during this billing month.</p></div></div><DataTable<BillDay> resource="billDays" columns={dailyColumns} baseQuery={{ billId: bill.id }} sortField="date" /><div className="form-actions"><button className="button button-secondary" onClick={printBill}>Print / save PDF</button></div></>
}
export function MeterDataPage() {
  const { user } = useAuth()
  const [range, setRange] = useState<'Day' | 'Week' | 'Month' | 'Year'>('Month')
  const [startDate, setStartDate] = useState('2026-11-01')
  const [endDate, setEndDate] = useState('2026-11-30')
  const [selectedMeterId, setSelectedMeterId] = useState('')
  const userId = user?.id ?? '__no_user__'
  const { data: meters } = useApiList<Meter>('meters', { ownerId: userId })
  const meterId = meters.some((item) => item.id === selectedMeterId) ? selectedMeterId : meters[0]?.id ?? ''
  const readingQuery = meterId ? { meterId, 'date:gte': startDate, 'date:lte': endDate, _sort: 'date' } : { meterId: '__no_meter__' }
  const hourlyQuery = meterId ? { meterId, 'timestamp:gte': `${startDate}T00:00:00.000Z`, 'timestamp:lte': `${endDate}T23:59:59.999Z`, _sort: 'timestamp' } : { meterId: '__no_meter__' }
  const { data: chartReadings } = useApiList<Reading>('readings', readingQuery)
  const { data: hourly } = useApiList<HourlyReading>('hourlyReadings', hourlyQuery)
  const points = buildConsumptionSeries(chartReadings, hourly, 'user', userId, range, startDate, endDate)
  const columns: TableColumn<Reading>[] = [
    { key: 'date', title: 'Date', sortable: true, render: (row) => formatDate(row.date) },
    { key: 'reading', title: 'Reading', render: (row) => `${row.reading.toLocaleString('en-IN')} kWh` },
    { key: 'difference', title: 'Consumption', render: (row) => `${row.difference.toFixed(1)} kWh` },
    { key: 'notes', title: 'Notes' },
  ]
  return <><PageHeader title="Meter data" subtitle="Explore readings and consumption for your meters." /><section className="content-card">{meters.length > 1 && <div className="date-range-row"><SelectInput label="Meter" value={meterId} onChange={setSelectedMeterId} options={meters.map((item) => ({ label: item.id, value: item.id }))} /></div>}<div className="chart-head"><div><h2>Consumption trend</h2><p>{meterId || 'Meter readings'} · selected date range</p></div><div className="range-toggle">{(['Day', 'Week', 'Month', 'Year'] as const).map((item) => <button type="button" className={range === item ? 'selected' : ''} key={item} onClick={() => setRange(item)}>{item}</button>)}</div></div><div className="date-range-row"><label className="field">From<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label className="field">To<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label></div></section><ChartCard title="Consumption trend" data={points} kind="line" valueLabel="kWh" /><div className="section-heading"><div><h2>Reading history</h2><p>Detailed meter readings for the selected range.</p></div></div><DataTable<Reading> resource="readings" columns={columns} baseQuery={{ meterId: meterId || '__no_meter__', 'date:gte': startDate, 'date:lte': endDate }} searchField="date" searchLabel="Search date" sortField="-date" /></>
}
export function AlertsPage() {
  const { user } = useAuth()
  const userId = user?.id ?? '__no_user__'
  const columns: TableColumn<NotificationRecord>[] = [
    { key: 'title', title: 'Notification', render: (row) => <span className={row.read ? '' : 'notification-unread'}><strong>{row.title}</strong><small className="cell-subtitle">{row.message}</small></span> },
    { key: 'type', title: 'Type' }, { key: 'read', title: 'Status', render: (row) => <StatusBadge status={row.read ? 'Read' : 'Unread'} /> },
    { key: 'createdAt', title: 'Received', sortable: true, render: (row) => new Date(row.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) },
  ]
  const markAllRead = async () => {
    const unread = await getList<NotificationRecord>('notifications', { userId, read: false })
    for (const item of unread) await updateRecord<NotificationRecord>('notifications', item.id, { read: true })
  }
  return <><PageHeader title="Alerts & notifications" subtitle="Updates about your bills, usage and service." action={<button className="button button-secondary" onClick={() => void markAllRead()}>Mark all read</button>} /><DataTable<NotificationRecord> resource="notifications" columns={columns} baseQuery={{ userId }} searchField="title" searchLabel="Search notifications" filterField="read" filterOptions={['true', 'false']} filterLabels={{ true: 'Read', false: 'Unread' }} sortField="-createdAt" rowAction={(item) => item.read ? <span className="data-note">Read</span> : <button className="button button-secondary button-small" onClick={() => void updateRecord<NotificationRecord>('notifications', item.id, { read: true })}>Mark read</button>} /></>
}
function Detail({ label, value }: { label: string; value: string | ReactNode }) {
  return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div>
}
