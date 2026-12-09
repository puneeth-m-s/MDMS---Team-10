import { useCallback, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import http from '../../../services/http'
import { importCustomers, importMeters, validateCustomerImport, validateMeterImport } from '../../../services/importApi'
import type { Query } from '../../../services/dataService'
import { fetchAll } from '../../../services/fetchAll'
import { bulkDeactivateMeters } from '../../../services/meterBulkApi'
import { ApiError, setMeterActive } from '../../../services/meterApi'
import { saveZoneSettings } from '../../../services/settingsApi'
import { setUserActive } from '../../../services/userApi'
import { CsvImportModal } from '../../../shared/components/CsvImportModal'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { MeterFormModal } from '../../../shared/components/MeterFormModal'
import { ReportModal } from '../../../shared/components/ReportModal'
import { UserFormModal } from '../../../shared/components/UserFormModal'
import { useAggregateSeries, useConsumptionSeries } from '../../../shared/components/useConsumptionSeries'
import { useApiList, useApiRecord, useCount } from '../../../shared/components/useApi'
import { usePolling } from '../../../shared/components/usePolling'
import { ChartCard, ConfirmDialog, EmptyState, Loader, Modal, PageHeader, RowActionMenu, SelectInput, StatCard, StatusBadge, TextInput, Toast, Toggle } from '../../../shared/components/ui'
import { BillingSummaryCards } from '../../../shared/components/BillingSummaryCards'
import { useFormat } from '../../../shared/i18n/useFormat'
import { downloadFile, toCsv } from '../../../shared/utils/csv'
import { useAuth } from '../../auth/services/AuthContext'
import type { AlertRecord, Meter, Reading, UserRecord, Zone, ZoneSettings } from '../types'
type Notice = { message: string; tone: 'success' | 'error' } | null

// export function DashboardPage() {
//   const { t } = useTranslation(['staff', 'pages'])
//   const { number } = useFormat()
//   const zoneId = useAuth().user?.zoneId ?? ''
//   const { data: zone } = useApiRecord<Zone>('zones', zoneId)
//   const [range, setRange] = useState('Week')
//   const meters = useCount('meters', { zoneId, status: 'Active' })
//   const alerts = useCount('alerts', { zoneId, status: 'Open' })
//   const { points: series } = useAggregateSeries(range)
//   const average = series.length ? Math.round(series.reduce((sum, item) => sum + item.value, 0) / series.length) : 0
//   const navigate = useNavigate()
//   return <>
//     <PageHeader title={t('zdash.title')} subtitle={t('zdash.subtitle', { zone: zone?.name ?? '—', status: zone ? t(`pages:status.${zone.status}`) : '—' })} action={<><button className="button button-secondary" onClick={() => navigate('/zone/reports?generate=true')}>{t('common.generateReport')}</button><button className="button button-primary" onClick={() => navigate('/zone/meters?add=true')}>{t('zdash.addMeter')}</button></>} />
//     <div className="stat-grid three-cards">
//       <StatCard label={t('zdash.activeMeters')} value={number(meters)} hint={t('zdash.activeMetersHint')} tone="green" />
//       <StatCard label={t('zdash.avg')} value={`${number(average)} kWh`} hint={t('zdash.avgHint')} />
//       <StatCard label={t('zdash.pending')} value={number(alerts)} hint={t('zdash.pendingHint')} tone="amber" />
//     </div>
//     <div className="dashboard-grid">
//       <ChartCard title={t('zdash.chart')} data={series} range={range} onRangeChange={setRange} ranges={['Day', 'Week', 'Month', 'Year']} valueLabel="kWh" kind="bar" />
//       <section className="surface-card quick-card"><h2>{t('zdash.actions')}</h2><p>{t('zdash.actionsSub')}</p><div className="quick-actions">
//         <Link className="quick-action" to="/zone/meters"><span><i>⌁</i>{t('zdash.manageMeters')}</span><b>→</b></Link>
//         <Link className="quick-action" to="/zone/users"><span><i>♙</i>{t('zdash.viewCustomers')}</span><b>→</b></Link>
//         <Link className="quick-action" to="/zone/reports?generate=true"><span><i>▥</i>{t('common.generateReport')}</span><b>→</b></Link>
//       </div></section>
//     </div>
//   </>
// }
export function DashboardPage() {
  const { t } = useTranslation(['staff', 'pages', 'translation'])
  const { number, locale } = useFormat()
  const { tick, lastSynced } = usePolling(10_000)
  const zoneId = useAuth().user?.zoneId ?? ''
  const { data: zone } = useApiRecord<Zone>('zones', zoneId)
  const [range, setRange] = useState('Week')
  const meters = useCount('meters', { zoneId, status: 'Active' }, tick)
  const alerts = useCount('alerts', { zoneId, status: 'Open' }, tick)
  const { points: series } = useAggregateSeries(range, '', '', tick)
  const average = series.length ? Math.round(series.reduce((sum, item) => sum + item.value, 0) / series.length) : 0
  const navigate = useNavigate()
  return <>
    <PageHeader title={t('zdash.title', { zone: zone?.name ?? '—', status: zone ? t(`pages:status.${zone.status}`) : '—' })} subtitle={`${t('translation:common.lastSynced')}: ${lastSynced.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`} action={<><button className="button button-secondary" onClick={() => navigate('/zone/reports?generate=true')}>{t('common.generateReport')}</button><button className="button button-primary" onClick={() => navigate('/zone/meters?add=true')}>{t('zdash.addMeter')}</button></>} />
    {zone?.status === 'Deactivated' && <div className="data-note" role="alert">{t('zdash.zoneDeactivated')}</div>}
    <BillingSummaryCards refreshKey={tick} />
    <div className="stat-grid three-cards">
      <StatCard label={t('zdash.activeMeters')} value={number(meters)} hint={t('zdash.activeMetersHint')} tone="green" />
      <StatCard label={t('zdash.avg')} value={`${number(average)} kWh`} hint={t('zdash.avgHint')} />
      <StatCard label={t('zdash.pending')} value={number(alerts)} hint={t('zdash.pendingHint')} tone="amber" />
    </div>
    <div className="dashboard-grid">
      <ChartCard title={t('zdash.chart')} data={series} range={range} onRangeChange={setRange} ranges={['Day', 'Week', 'Month', 'Year']} valueLabel="kWh" kind="bar" />
      <section className="surface-card quick-card"><h2>{t('zdash.actions')}</h2><p>{t('zdash.actionsSub')}</p><div className="quick-actions">
        <Link className="quick-action" to="/zone/meters"><span><i>⌁</i>{t('zdash.manageMeters')}</span><b>→</b></Link>
        <Link className="quick-action" to="/zone/users"><span><i>♙</i>{t('zdash.viewCustomers')}</span><b>→</b></Link>
        <Link className="quick-action" to="/zone/reports?generate=true"><span><i>▥</i>{t('common.generateReport')}</span><b>→</b></Link>
      </div></section>
    </div>
  </>
}

export function MetersPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { short, number } = useFormat()
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? ''
  const [showForm, setShowForm] = useState(new URLSearchParams(window.location.search).get('add') === 'true')
  const [editingMeter, setEditingMeter] = useState<Meter | null>(null)
  const [pending, setPending] = useState<{ meter: Meter; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<Notice>(null)
  const navigate = useNavigate()
  const closeToast = useCallback(() => setToast(null), [])
  const [params] = useSearchParams()
  const [exporting, setExporting] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkOpen, setBulkOpen] = useState(false)
  const [tableKey, setTableKey] = useState(0)
  const [importOpen, setImportOpen] = useState(false)

  const exportCsv = async () => {
    setExporting(true)
    try {
      // Same search, filter and sort as the table on screen.
      const query: Query = { zoneId }
      const text = params.get('q')?.trim()
      const filter = params.get('filter')
      const sort = params.get('sort')
      if (text) query['id:contains'] = text
      if (filter === 'Active' || filter === 'Deactivated') query.status = filter
      query._sort = sort && /^-?[A-Za-z0-9_.]+$/.test(sort) ? sort : 'id'
      const rows = await fetchAll<Meter>('meters', query)
      if (rows.length === 0) {
        setToast({ message: t('zmeters.noMatch'), tone: 'error' })
        return
      }
      const csv = toCsv(rows, [
        { header: 'Meter ID', value: (row) => row.id },
        { header: 'Owner', value: (row) => row.ownerName },
        { header: 'Address', value: (row) => row.address },
        { header: 'Tariff category', value: (row) => row.tariffCategory },
        { header: 'Status', value: (row) => row.status },
        { header: 'Last reading (kWh)', value: (row) => row.lastReading },
        { header: 'Last reading at', value: (row) => row.lastReadingAt },
        { header: 'Installed', value: (row) => row.installedDate },
      ])
      downloadFile(`meters-${new Date().toISOString().slice(0, 10)}.csv`, csv)
      setToast({ message: t('zmeters.exported', { count: rows.length }), tone: 'success' })
    } catch {
      setToast({ message: t('zmeters.failed'), tone: 'error' })
    } finally {
      setExporting(false)
    }
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingMeter(null)
    const next = new URLSearchParams(window.location.search)
    if (next.has('add')) { next.delete('add'); navigate({ search: next.toString() }, { replace: true }) }
  }
  const handleSaved = (message: string) => { closeForm(); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }

  const confirmStatus = async () => {
    if (!pending) return
    setBusy(true)
    try {
      await setMeterActive(pending.meter.id, pending.activate)
      setToast({ message: t(pending.activate ? 'meters.activated' : 'meters.deactivated', { id: pending.meter.id }), tone: 'success' })
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : t('common.tryAgain'), tone: 'error' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  const confirmBulk = async () => {
    setBusy(true)
    try {
      const result = await bulkDeactivateMeters(selectedIds)
      const skipped = result.alreadyDeactivated + result.notFound
      setToast({ message: t('zmeters.bulkDone', { count: result.deactivated }) + (skipped ? t('zmeters.skipped', { count: skipped }) : ''), tone: 'success' })
      setSelectedIds([])
      setTableKey((key) => key + 1) // clears the ticked boxes; page, search and filter stay, because they live in the address bar
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : t('common.tryAgain'), tone: 'error' })
    } finally {
      setBusy(false)
      setBulkOpen(false)
    }
  }

  const columns: TableColumn<Meter>[] = [
    { key: 'id', title: t('f.meterId'), sortable: true, render: (row) => <Link className="text-button" to={`/zone/meters/${encodeURIComponent(row.id)}`}>{row.id}</Link> },
    { key: 'ownerName', title: t('f.owner'), sortable: true }, { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> },
    { key: 'lastReading', title: t('f.lastReading'), sortable: true, render: (row) => `${number(row.lastReading)} kWh` },
    { key: 'lastReadingAt', title: t('f.lastUpdated'), render: (row) => short(row.lastReadingAt) },
  ]
  const statusLabels = { Active: t('pages:status.Active'), Deactivated: t('pages:status.Deactivated') }

  return <>
    <PageHeader title={t('zmeters.title')} subtitle={t('zmeters.subtitle')} action={<><button className="button button-secondary" onClick={() => setImportOpen(true)}>{t('common.importCsv')}</button><button className="button button-secondary" disabled={exporting} onClick={() => void exportCsv()}>{exporting ? t('common.exporting') : t('common.exportCsv')}</button><button className="button button-primary" onClick={() => { setEditingMeter(null); setShowForm(true) }}>{t('zmeters.add')}</button></>} />
    {selectedIds.length > 0 && <div className="bulk-bar"><span>{t('zmeters.selected', { count: selectedIds.length })}</span><span><button type="button" className="button button-secondary button-small" onClick={() => { setSelectedIds([]); setTableKey((key) => key + 1) }}>{t('zmeters.clear')}</button> <button type="button" className="button button-primary button-small" onClick={() => setBulkOpen(true)}>{t('zmeters.deactivateSelected')}</button></span></div>}
    <DataTable<Meter> key={tableKey} selectable onSelectionChange={setSelectedIds} resource="meters" columns={columns} baseQuery={{ zoneId }} refreshKey={refreshKey} searchField="id" searchLabel={t('meters.searchId')} filterField="status" filterOptions={['Active', 'Deactivated']} filterLabels={statusLabels} sortField="id" rowAction={(meter) => <RowActionMenu actions={[{ label: t('common.viewDetails'), onClick: () => navigate(`/zone/meters/${encodeURIComponent(meter.id)}`) }, { label: t('meters.edit'), onClick: () => { setEditingMeter(meter); setShowForm(true) } }, { label: meter.status === 'Active' ? t('meters.deactivate') : t('meters.activate'), onClick: () => setPending({ meter, activate: meter.status !== 'Active' }) }]} />} />
    {showForm && <MeterFormModal meter={editingMeter ?? undefined} zoneId={zoneId} onClose={closeForm} onSaved={handleSaved} />}
    {pending && <ConfirmDialog title={pending.activate ? t('meters.activateTitle') : t('meters.deactivateTitle')} message={pending.activate ? t('meters.activateMsg', { id: pending.meter.id }) : t('meters.deactivateMsg', { id: pending.meter.id })} confirmLabel={pending.activate ? t('common.activate') : t('common.deactivate')} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {bulkOpen && <ConfirmDialog title={t('zmeters.bulkTitle')} message={t('zmeters.bulkMsg', { count: selectedIds.length })} confirmLabel={t('common.deactivate')} busy={busy} onCancel={() => setBulkOpen(false)} onConfirm={confirmBulk} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
    {importOpen && <CsvImportModal title={t('zmeters.importTitle')} noun="meter" intro={t('zmeters.importIntro')} columns={[{ key: 'ownerEmail', label: t('zmeters.colOwnerEmail'), required: true }, { key: 'tariffCategory', label: t('zmeters.colTariff'), required: true }, { key: 'address', label: t('zmeters.colAddress'), required: true }, { key: 'installedDate', label: t('zmeters.colInstalled'), required: false }]} example={['customer@example.com', 'Domestic', '12 MG Road, Mangalore', '2026-11-01']} validate={validateMeterImport} run={importMeters} onClose={() => setImportOpen(false)} onDone={(message) => { setImportOpen(false); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }} />}
  </>
}

export function MeterDetailPage() {
  const { t } = useTranslation('staff')
  const { date, number } = useFormat()
  const zoneId = useAuth().user?.zoneId ?? ''
  const { meterId = '' } = useParams()
  const id = decodeURIComponent(meterId)
  const [range, setRange] = useState('Week')
  const { data: meter, loading, error } = useApiRecord<Meter>('meters', id)
  const { points: chart } = useConsumptionSeries(id, zoneId, range)
  const columns: TableColumn<Reading>[] = [
    { key: 'date', title: t('f.date'), sortable: true, render: (row) => date(row.date) },
    { key: 'reading', title: t('f.reading'), render: (row) => `${number(row.reading)} kWh` },
    { key: 'difference', title: t('f.usage'), render: (row) => `${row.difference.toFixed(1)} kWh` },
    { key: 'notes', title: t('f.notes') },
  ]
  if (loading) return <Loader />
  if (error || !meter) return <EmptyState title={t('zdetail.notFound')} message={t('zdetail.notFoundMsg')} />
  return <>
    <PageHeader title={t('zdetail.title')} subtitle={meter.id} action={<Link to="/zone/meters" className="button button-secondary">{t('zdetail.allMeters')}</Link>} />
    <div className="content-card"><h2>{t('zdetail.info')}</h2><div className="detail-grid"><Detail label={t('f.meterId')} value={meter.id} /><Detail label={t('f.owner')} value={meter.ownerName} /><Detail label={t('f.address')} value={meter.address} /><Detail label={t('f.status')} value={<StatusBadge status={meter.status} />} /><Detail label={t('f.installed')} value={date(meter.installedDate)} /><Detail label={t('f.tariffCategory')} value={meter.tariffCategory} /><Detail label={t('f.lastReading')} value={`${number(meter.lastReading)} kWh`} /></div></div>
    <div className="section-heading"><div><h2>{t('zdetail.usage')}</h2><p>{t('zdetail.usageSub')}</p></div></div>
    <ChartCard title={t('zdetail.chartTitle')} data={chart} range={range} onRangeChange={setRange} ranges={['Day', 'Week', 'Month', 'Year']} valueLabel="kWh" showPrevious />
    <div className="section-heading"><h2>{t('zdetail.recent')}</h2></div>
    <DataTable<Reading> resource="readings" columns={columns} baseQuery={{ meterId: meter.id }} sortField="-date" />
  </>
}

export function UsersPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { user: me } = useAuth()
  const zoneId = me?.zoneId ?? ''
  const [selected, setSelected] = useState<UserRecord | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<UserRecord | null>(null)
  const [pending, setPending] = useState<{ customer: UserRecord; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [importOpen, setImportOpen] = useState(false)
  const [toast, setToast] = useState<Notice>(null)
  const closeToast = useCallback(() => setToast(null), [])

  const closeForm = () => { setShowForm(false); setEditing(null) }
  const handleSaved = (message: string, tone: 'success' | 'error' = 'success') => { closeForm(); setRefreshKey((key) => key + 1); setToast({ message, tone }) }

  const confirmStatus = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const result = await setUserActive(pending.customer.id, pending.activate)
      const extra = result.metersDeactivated ? t('zusers.metersAlso', { count: result.metersDeactivated }) : ''
      setToast({ message: t(pending.activate ? 'zusers.activated' : 'zusers.deactivated', { name: pending.customer.name }) + extra, tone: 'success' })
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : t('common.tryAgain'), tone: 'error' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  const columns: TableColumn<UserRecord>[] = [
    { key: 'id', title: t('f.customerId'), sortable: true }, { key: 'name', title: t('f.name'), sortable: true }, { key: 'email', title: t('f.email') }, { key: 'phone', title: t('f.phone') },
    { key: 'meterCount', title: t('f.meters'), render: (row) => row.meterCount ?? 0 }, { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> },
  ]
  const statusLabels = { Active: t('pages:status.Active'), Deactivated: t('pages:status.Deactivated') }
  return <>
    <PageHeader title={t('zusers.title')} subtitle={t('zusers.subtitle')} action={<><button className="button button-secondary" onClick={() => setImportOpen(true)}>{t('common.importCsv')}</button><button className="button button-primary" onClick={() => { setEditing(null); setShowForm(true) }}>{t('zusers.add')}</button></>} />
    <DataTable<UserRecord> resource="users" columns={columns} baseQuery={{ zoneId, role: 'end-user' }} refreshKey={refreshKey} searchField="name" searchLabel={t('zusers.search')} filterField="status" filterOptions={['Active', 'Deactivated']} filterLabels={statusLabels} sortField="name" rowAction={(customer) => <RowActionMenu actions={[{ label: t('common.viewDetails'), onClick: () => setSelected(customer) }, { label: t('zusers.edit'), onClick: () => { setEditing(customer); setShowForm(true) } }, { label: customer.status === 'Active' ? t('zusers.deactivate') : t('zusers.activate'), onClick: () => setPending({ customer, activate: customer.status !== 'Active' }) }]} />} />
    {selected && <CustomerDetails user={selected} onClose={() => setSelected(null)} />}
    {showForm && <UserFormModal user={editing ?? undefined} onClose={closeForm} onSaved={handleSaved} />}
    {pending && <ConfirmDialog title={pending.activate ? t('zusers.activate') : t('zusers.deactivate')} message={pending.activate ? t('zusers.activateMsg', { name: pending.customer.name }) : t('zusers.deactivateMsg', { name: pending.customer.name })} confirmLabel={pending.activate ? t('common.activate') : t('common.deactivate')} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
    {importOpen && <CsvImportModal title={t('zusers.importTitle')} noun="customer" intro={t('zusers.importIntro')} columns={[{ key: 'name', label: t('zusers.colName'), required: true }, { key: 'email', label: t('zusers.colEmail'), required: true }, { key: 'phone', label: t('zusers.colPhone'), required: true }]} example={['Ananya Rao', 'ananya@example.com', '9845012345']} validate={validateCustomerImport} run={importCustomers} onClose={() => setImportOpen(false)} onDone={(message) => { setImportOpen(false); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }} />}
  </>
}

function CustomerDetails({ user, onClose }: { user: UserRecord; onClose: () => void }) {
  const { t } = useTranslation('staff')
  const { data: meters } = useApiList<Meter>('meters', { ownerId: user.id })
  return <Modal title={t('zusers.customerAndMeters')} onClose={onClose}>
    <div className="detail-grid"><Detail label={t('f.customer')} value={user.name} /><Detail label={t('f.email')} value={user.email} /><Detail label={t('f.phone')} value={user.phone} /></div>
    <div className="settings-block"><h3>{t('zusers.assignedMeters')}</h3>{meters.length ? meters.map((meter) => <div className="meter-list-item" key={meter.id}><strong>{meter.id}</strong><StatusBadge status={meter.status} /></div>) : <Loader />}</div>
  </Modal>
}

export function ReportsPage() {
  const { t } = useTranslation('staff')
  const { date, number } = useFormat()
  const zoneId = useAuth().user?.zoneId ?? ''
  const [params, setParams] = useSearchParams()
  const [toast, setToast] = useState<Notice>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const reportOpen = params.get('generate') === 'true'
  const setReportOpen = (open: boolean) => setParams((previous) => {
    const next = new URLSearchParams(previous)
    if (open) next.set('generate', 'true'); else next.delete('generate')
    return next
  }, { replace: true })
  const [meterId, setMeterId] = useState('')
  const [startDate, setStartDate] = useState('2026-10-26')
  const [endDate, setEndDate] = useState('2026-11-25')
  const { data: meters } = useApiList<Meter>('meters', { zoneId, _sort: 'id' })
  const selectedMeter = meterId || meters[0]?.id || ''
  const query = { meterId: selectedMeter, 'date:gte': startDate, 'date:lte': endDate, _sort: 'date' }
  const { data: readings } = useApiList<Reading>('readings', query)
  const chart = readings.map((reading) => ({ id: reading.id, scope: 'zone' as const, scopeId: zoneId, range: 'month' as const, period: reading.date.slice(5), value: reading.difference, previous: reading.difference * 0.94 }))
  const columns: TableColumn<Reading>[] = [
    { key: 'date', title: t('f.date'), sortable: true, render: (row) => date(row.date) },
    { key: 'reading', title: t('f.reading'), render: (row) => `${number(row.reading)} kWh` },
    { key: 'difference', title: t('f.consumption'), render: (row) => `${row.difference.toFixed(1)} kWh` },
    { key: 'notes', title: t('f.notes') },
  ]
  return <>
    <PageHeader title={t('zreports.title')} subtitle={t('zreports.subtitle')} action={<button className="button button-primary" onClick={() => setReportOpen(true)}>{t('common.generateReport')}</button>} />
    <section className="content-card"><div className="form-grid">
      <SelectInput label={t('zreports.meter')} value={selectedMeter} onChange={setMeterId} options={meters.map((meter) => ({ label: `${meter.id} · ${meter.ownerName}`, value: meter.id }))} />
      <label className="field">{t('f.from')}<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
      <label className="field">{t('f.to')}<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label>
    </div></section>
    <div className="section-heading"><div><h2>{t('zreports.trendTitle')}</h2><p>{t('zreports.trendSub')}</p></div></div>
    <ChartCard title={t('zreports.chartTitle')} data={chart} valueLabel="kWh" />
    <div className="section-heading"><div><h2>{t('zreports.summaryTitle')}</h2><p>{t('zreports.summarySub', { count: readings.length })}</p></div></div>
    <DataTable<Reading> resource="readings" columns={columns} baseQuery={{ meterId: selectedMeter, 'date:gte': startDate, 'date:lte': endDate }} sortField="date" />
    {reportOpen && <ReportModal meters={meters} defaultMeterId={selectedMeter} defaultFrom={startDate} defaultTo={endDate} onClose={() => setReportOpen(false)} onDone={(message) => { setReportOpen(false); setToast({ message, tone: 'success' }) }} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

type AlertWithLifecycle = AlertRecord & { updatedBy?: string | null; updatedAt?: string | null; note?: string | null }
type AlertTab = 'all' | 'critical' | 'warning' | 'resolved'

export function AlertsPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { short, dateTime } = useFormat()
  const navigate = useNavigate()
  const zoneId = useAuth().user?.zoneId ?? ''
  const [tab, setTab] = useState<AlertTab>('all')
  const [selected, setSelected] = useState<AlertWithLifecycle | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<Notice>(null)
  const closeToast = useCallback(() => setToast(null), [])

  const openAlert = (alert: AlertWithLifecycle) => {
    setSelected(alert)
    setNote(alert.note ?? '')
  }

  const updateStatus = async (alert: AlertWithLifecycle, nextStatus: 'Acknowledged' | 'Resolved', customNote?: string) => {
    if (busy) return
    setBusy(true)
    try {
      await http.patch(`/alerts/${alert.id}/status`, { status: nextStatus, note: customNote ?? note })
      setToast({ message: t('zalerts.statusUpdated', { status: t(`pages:status.${nextStatus}`, { defaultValue: nextStatus }) }), tone: 'success' })
      setSelected(null)
      setRefreshKey((k) => k + 1)
    } catch {
      setToast({ message: t('zalerts.statusFailed'), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const columns: TableColumn<AlertWithLifecycle>[] = [
    { key: 'title', title: t('f.alert'), sortable: true, render: (row) => <button type="button" className="text-button" onClick={() => openAlert(row)}>{row.title}</button> },
    { key: 'meterId', title: t('f.meterId') },
    { key: 'severity', title: t('f.severity'), render: (row) => <StatusBadge status={row.severity} /> },
    { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> },
    { key: 'createdAt', title: t('f.created'), render: (row) => short(row.createdAt) },
  ]

  const baseQuery: Query = { zoneId }
  if (tab === 'critical') baseQuery.severity = 'Critical'
  else if (tab === 'warning') baseQuery.severity = 'Warning'
  else if (tab === 'resolved') baseQuery.status = 'Resolved'

  const severityLabels = { Critical: t('pages:status.Critical'), Warning: t('pages:status.Warning') }
  const tabs: { id: AlertTab; label: string }[] = [
    { id: 'all', label: t('zalerts.tabAll') },
    { id: 'critical', label: t('zalerts.tabCritical') },
    { id: 'warning', label: t('zalerts.tabWarning') },
    { id: 'resolved', label: t('zalerts.tabResolved') },
  ]

  return <>
    <PageHeader title={t('zalerts.title')} subtitle={t('zalerts.subtitle')} />
    <div className="tabs" role="tablist" style={{ marginBottom: 14 }}>
      {tabs.map((item) => (
        <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'active' : ''} onClick={() => setTab(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
    <DataTable<AlertWithLifecycle>
      resource="alerts"
      columns={columns}
      baseQuery={baseQuery}
      refreshKey={refreshKey}
      searchField="title"
      searchLabel={t('alerts.search')}
      filterField="severity"
      filterOptions={['Critical', 'Warning']}
      filterLabels={severityLabels}
      sortField="-createdAt"
      rowAction={(row) => row.status === 'Resolved' ? null : (
        <RowActionMenu
          actions={[
            ...(row.status === 'Open' ? [{ label: t('zalerts.acknowledge'), onClick: () => openAlert(row) }] : []),
            { label: t('zalerts.resolve'), onClick: () => openAlert(row) },
          ]}
        />
      )}
    />
    {selected && (
      <Modal title={selected.title} onClose={() => setSelected(null)}>
        <div className="detail-grid" style={{ marginBottom: 14 }}>
          <div className="detail-item"><small>{t('f.meterId')}</small><strong>{selected.meterId}</strong></div>
          <div className="detail-item"><small>{t('f.severity')}</small><strong><StatusBadge status={selected.severity} /></strong></div>
          <div className="detail-item"><small>{t('f.status')}</small><strong><StatusBadge status={selected.status} /></strong></div>
          <div className="detail-item"><small>{t('f.created')}</small><strong>{dateTime(selected.createdAt)}</strong></div>
          {selected.updatedBy && <div className="detail-item"><small>{t('zalerts.updatedBy')}</small><strong>{selected.updatedBy}</strong></div>}
          {selected.updatedAt && <div className="detail-item"><small>{t('f.lastUpdated')}</small><strong>{dateTime(selected.updatedAt)}</strong></div>}
        </div>
        {selected.status !== 'Resolved' ? (
          <div className="form-grid">
            <label className="field form-span">
              {t('zalerts.note')}
              <textarea rows={3} value={note} placeholder={t('zalerts.notePlaceholder')} onChange={(e) => setNote(e.target.value)} />
            </label>
            <div className="form-actions">
              <button type="button" className="button button-secondary" onClick={() => { setSelected(null); navigate(`/zone/meters?search=${encodeURIComponent(selected.meterId)}`) }}>{t('zalerts.viewMeter')}</button>
              {selected.status === 'Open' && (
                <button type="button" className="button button-secondary" disabled={busy} onClick={() => void updateStatus(selected, 'Acknowledged')}>
                  {t('zalerts.acknowledge')}
                </button>
              )}
              <button type="button" className="button button-primary" disabled={busy} onClick={() => void updateStatus(selected, 'Resolved')}>
                {t('zalerts.resolve')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {selected.note && <p className="data-note">{t('zalerts.note')}: {selected.note}</p>}
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={() => { setSelected(null); navigate(`/zone/meters?search=${encodeURIComponent(selected.meterId)}`) }}>{t('zalerts.viewMeter')}</button>
            </div>
          </>
        )}
      </Modal>
    )}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

export function SettingsPage() {
  const { t } = useTranslation('staff')
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? ''
  const settingsId = `settings-${zoneId}`
  const { data: settings, loading, error: loadError } = useApiRecord<ZoneSettings>('zoneSettings', settingsId)
  const [high, setHigh] = useState('')
  const [low, setLow] = useState('')
  const [frequency, setFrequency] = useState('')
  const [inactiveDays, setInactiveDays] = useState('')
  const [email, setEmail] = useState<boolean | null>(null)
  const [sms, setSms] = useState<boolean | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<Notice>(null)
  const closeToast = useCallback(() => setToast(null), [])
  if (loading) return <Loader />
  if (loadError || !settings) return <EmptyState title={t('zsettings.unavailableTitle')} message={loadError || t('zsettings.unavailableMsg')} />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const highValue = Number(high || settings.highConsumption)
    const lowValue = Number(low || settings.lowConsumption)
    const frequencyValue = Number(frequency || settings.abnormalFrequencyHours)
    const inactiveValue = Number(inactiveDays || settings.inactiveMeterDays)
    const next: Record<string, string> = {}
    if (!(highValue > 0)) next.highConsumption = t('zsettings.errPositive')
    if (!(lowValue > 0)) next.lowConsumption = t('zsettings.errPositive')
    if (!next.highConsumption && !next.lowConsumption && highValue <= lowValue) next.highConsumption = t('zsettings.errHighLow')
    if (!Number.isInteger(frequencyValue) || frequencyValue < 1) next.abnormalFrequencyHours = t('zsettings.errHours')
    if (!Number.isInteger(inactiveValue) || inactiveValue < 1) next.inactiveMeterDays = t('zsettings.errDays')
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await saveZoneSettings(settingsId, { highConsumption: highValue, lowConsumption: lowValue, abnormalFrequencyHours: frequencyValue, inactiveMeterDays: inactiveValue, emailEnabled: email ?? settings.emailEnabled, smsEnabled: sms ?? settings.smsEnabled })
      setToast({ message: t('zsettings.saved'), tone: 'success' })
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors)
        setFormError(Object.keys(error.fieldErrors).length > 0 ? '' : error.message)
      } else {
        setFormError(t('common.tryAgain'))
      }
    } finally {
      setSaving(false)
    }
  }

  return <>
    <PageHeader title={t('zsettings.title')} subtitle={t('zsettings.subtitle')} />
    <div className="content-card"><form className="form-grid" onSubmit={submit} noValidate>
      <div className="form-span"><h2>{t('zsettings.thresholds')}</h2><p className="page-subtitle">{t('zsettings.thresholdsSub')}</p></div>
      <TextInput label={t('zsettings.high')} type="number" value={high || String(settings.highConsumption)} onChange={setHigh} error={errors.highConsumption} />
      <TextInput label={t('zsettings.low')} type="number" value={low || String(settings.lowConsumption)} onChange={setLow} error={errors.lowConsumption} />
      <TextInput label={t('zsettings.frequency')} type="number" value={frequency || String(settings.abnormalFrequencyHours)} onChange={setFrequency} error={errors.abnormalFrequencyHours} />
      <TextInput label={t('zsettings.inactive')} type="number" value={inactiveDays || String(settings.inactiveMeterDays)} onChange={setInactiveDays} error={errors.inactiveMeterDays} />
      <div className="form-span settings-block"><h3>{t('zsettings.channels')}</h3><Toggle label={t('settings.email')} checked={email ?? settings.emailEnabled} onChange={setEmail} /><Toggle label={t('settings.sms')} checked={sms ?? settings.smsEnabled} onChange={setSms} /></div>
      {formError && <p className="field-error form-span" role="alert">{formError}</p>}
      <div className="form-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? t('common.saving') : t('settings.save')}</button></div>
    </form></div>
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

function Detail({ label, value }: { label: string; value: string | ReactNode }) {
  return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div>
}
