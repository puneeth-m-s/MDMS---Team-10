import { useCallback, useState, type FormEvent } from 'react'
// import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../auth/services/AuthContext'
import { ApiError, setMeterActive } from '../../../services/meterApi'
import { setUserActive } from '../../../services/userApi'
import { saveZoneSettings } from '../../../services/settingsApi'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { useApiList, useApiRecord, useCount } from '../../../shared/components/useApi'
import { MeterFormModal } from '../../../shared/components/MeterFormModal'
import { UserFormModal } from '../../../shared/components/UserFormModal'
import { ChartCard, ConfirmDialog, EmptyState, Loader, Modal, PageHeader, RowActionMenu, SelectInput, StatCard, StatusBadge, TextInput, Toast, Toggle } from '../../../shared/components/ui'
import type { AlertRecord, ConsumptionPoint, Meter, Reading, UserRecord, ZoneSettings } from '../types'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { Query } from '../../../services/dataService'
import { fetchAll } from '../../../services/fetchAll'
import { downloadFile, toCsv } from '../../../shared/utils/csv'
import { bulkDeactivateMeters } from '../../../services/meterBulkApi'
import { CsvImportModal } from '../../../shared/components/CsvImportModal'
// import { importMeters, validateMeterImport } from '../../../services/importApi'
import { importCustomers, importMeters, validateCustomerImport, validateMeterImport } from '../../../services/importApi'
import { ReportModal } from '../../../shared/components/ReportModal'

export function DashboardPage() {
  const ZONE_ID = useAuth().user?.zoneId ?? ''
  const [range, setRange] = useState('Week')
  const meters = useCount('meters', { zoneId: ZONE_ID, status: 'Active' })
  const alerts = useCount('alerts', { zoneId: ZONE_ID, status: 'Open' })
  const { data: series } = useApiList<ConsumptionPoint>('chartSeries', { scope: 'zone', scopeId: ZONE_ID, range: range.toLowerCase(), _sort: 'period' })
  const average = series.length ? Math.round(series.reduce((sum, item) => sum + item.value, 0) / series.length) : 0
  const navigate = useNavigate()
  return <><PageHeader title="Zone overview" subtitle="A live snapshot of your service area." action={<><button className="button button-secondary" onClick={() => navigate('/zone/reports?generate=true')}>Generate report</button><button className="button button-primary" onClick={() => navigate('/zone/meters?add=true')}>＋ Add meter</button></>} /><div className="stat-grid three-cards"><StatCard label="Active meters" value={meters.toLocaleString()} hint="Across your zone" tone="green" /><StatCard label="Average usage" value={`${average.toLocaleString()} kWh`} hint="This period’s zone usage" /><StatCard label="Pending alerts" value={alerts.toLocaleString()} hint="Needs review" tone="amber" /></div><div className="dashboard-grid"><ChartCard title="Zone consumption" data={series} range={range} onRangeChange={setRange} ranges={['Week', 'Month']} valueLabel="kWh" kind="bar" /><section className="surface-card quick-card"><h2>Zone actions</h2><p>Common tasks for your area.</p><div className="quick-actions"><Link className="quick-action" to="/zone/meters"><span><i>⌁</i>Manage meters</span><b>→</b></Link><Link className="quick-action" to="/zone/users"><span><i>♙</i>View customers</span><b>→</b></Link><Link className="quick-action" to="/zone/reports?generate=true"><span><i>▥</i>Generate report</span><b>→</b></Link></div></section></div></>
}

// export function MetersPage() {
//   const [showForm, setShowForm] = useState(new URLSearchParams(window.location.search).get('add') === 'true')
//   const [editingMeter, setEditingMeter] = useState<Meter | null>(null)
//   const [pendingStatus, setPendingStatus] = useState('')
//   const navigate = useNavigate()
//   const columns: TableColumn<Meter>[] = [
//     { key: 'id', title: 'Meter ID', sortable: true, render: (row) => <Link className="text-button" to={`/zone/meters/${encodeURIComponent(row.id)}`}>{row.id}</Link> },
//     { key: 'ownerName', title: 'Owner', sortable: true }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> },
//     { key: 'lastReading', title: 'Last reading', sortable: true, render: (row) => `${row.lastReading.toLocaleString('en-IN')} kWh` },
//     { key: 'lastReadingAt', title: 'Last updated', render: (row) => new Date(row.lastReadingAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) },
//   ]
//   return <><PageHeader title="Meter management" subtitle="Meters assigned to the Mangalore service zone." action={<button className="button button-primary" onClick={() => { setEditingMeter(null); setShowForm(true) }}>＋ Add meter</button>} /><DataTable<Meter> resource="meters" columns={columns} baseQuery={{ zoneId: ZONE_ID }} searchField="id" searchLabel="Search meter ID" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="id" rowAction={(meter) => <RowActionMenu actions={[{ label: 'View details', onClick: () => navigate(`/zone/meters/${encodeURIComponent(meter.id)}`) }, { label: 'Edit meter', onClick: () => { setEditingMeter(meter); setShowForm(true) } }, { label: meter.status === 'Active' ? 'Deactivate meter' : 'Activate meter', onClick: () => setPendingStatus(`${meter.status === 'Active' ? 'Deactivate' : 'Activate'} ${meter.id}`) }]} />} />{showForm && <AddMeterModal meter={editingMeter ?? undefined} onClose={() => { setShowForm(false); setEditingMeter(null); navigate('/zone/meters', { replace: true }) }} />}{pendingStatus && <ConfirmDialog title="Confirm status action" message={`${pendingStatus}? Phase 1 is read-only, so this will not change the meter record.`} onCancel={() => setPendingStatus('')} onConfirm={() => setPendingStatus('')} />}</>
// }

// function AddMeterModal({ meter, onClose }: { meter?: Meter; onClose: () => void }) {
//   const { data: users } = useApiList<UserRecord>('users', { zoneId: ZONE_ID, role: 'end-user', _sort: 'name' })
//   const [meterId, setMeterId] = useState(meter?.id ?? '')
//   const [ownerId, setOwnerId] = useState(meter?.ownerId ?? '')
//   const [address, setAddress] = useState(meter?.address ?? '')
//   const [tariff, setTariff] = useState(meter?.tariffCategory ?? 'Domestic')
//   const [errors, setErrors] = useState<{ id?: string; owner?: string; address?: string }>({})
//   const [toast, setToast] = useState(false)
//   const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const next = { id: meterId.trim() ? '' : 'Meter ID is required.', owner: ownerId ? '' : 'Select a customer.', address: address.trim() ? '' : 'Service address is required.' }; setErrors(next); if (Object.values(next).some(Boolean)) return; setToast(true) }
//   return <Modal title={meter ? 'Edit meter' : 'Add meter'} onClose={onClose}><p className="page-subtitle">Assign a meter to a customer in this zone.</p><form className="form-grid" onSubmit={submit} noValidate><TextInput label="Meter ID" value={meterId} onChange={setMeterId} placeholder="MW-0000-1" error={errors.id} /><SelectInput label="Customer" value={ownerId} onChange={setOwnerId} options={[{ label: 'Select customer', value: '' }, ...users.map((user) => ({ label: user.name, value: user.id }))]} error={errors.owner} /><TextInput label="Service address" value={address} onChange={setAddress} placeholder="Street and locality" error={errors.address} /><SelectInput label="Tariff category" value={tariff} onChange={setTariff} options={[{ label: 'Domestic', value: 'Domestic' }, { label: 'Commercial', value: 'Commercial' }]} /><div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary">Validate form</button></div></form>{toast && <Toast onClose={() => setToast(false)}>{meter ? 'Form validated; meter changes were not saved.' : 'Form validated; no meter was saved in Phase 1.'}</Toast>}</Modal>
// }
export function MetersPage() {
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? ''
  const [showForm, setShowForm] = useState(new URLSearchParams(window.location.search).get('add') === 'true')
  const [editingMeter, setEditingMeter] = useState<Meter | null>(null)
  const [pending, setPending] = useState<{ meter: Meter; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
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
        setToast({ message: 'No meters match the current search and filters.', tone: 'error' })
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
      setToast({ message: `Exported ${rows.length} meter${rows.length === 1 ? '' : 's'}.`, tone: 'success' })
    } catch {
      setToast({ message: 'The export failed. Please try again.', tone: 'error' })
    } finally {
      setExporting(false)
    }
  }
  // const closeForm = () => { setShowForm(false); setEditingMeter(null); navigate('/zone/meters', { replace: true }) }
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
      setToast({ message: `Meter ${pending.meter.id} ${pending.activate ? 'activated' : 'deactivated'}.`, tone: 'success' })
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : 'Something went wrong. Please try again.', tone: 'error' })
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
      setToast({ message: `${result.deactivated} meter${result.deactivated === 1 ? '' : 's'} deactivated.${skipped ? ` ${skipped} skipped (already deactivated or not found).` : ''}`, tone: 'success' })
      setSelectedIds([])
      setTableKey((key) => key + 1) // clears the ticked boxes; page, search and filter stay, because they live in the address bar
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : 'Something went wrong. Please try again.', tone: 'error' })
    } finally {
      setBusy(false)
      setBulkOpen(false)
    }
  }

  const columns: TableColumn<Meter>[] = [
    { key: 'id', title: 'Meter ID', sortable: true, render: (row) => <Link className="text-button" to={`/zone/meters/${encodeURIComponent(row.id)}`}>{row.id}</Link> },
    { key: 'ownerName', title: 'Owner', sortable: true }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'lastReading', title: 'Last reading', sortable: true, render: (row) => `${row.lastReading.toLocaleString('en-IN')} kWh` },
    { key: 'lastReadingAt', title: 'Last updated', render: (row) => new Date(row.lastReadingAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) },
  ]
  
  return <><PageHeader title="Meter management" subtitle="Meters assigned to your service zone." action={<><button className="button button-secondary" onClick={() => setImportOpen(true)}>Import CSV</button><button className="button button-secondary" disabled={exporting} onClick={() => void exportCsv()}>{exporting ? 'Exporting…' : 'Export CSV'}</button><button className="button button-primary" onClick={() => { setEditingMeter(null); setShowForm(true) }}>＋ Add meter</button></>} />{selectedIds.length > 0 && <div className="bulk-bar"><span>{selectedIds.length} meter{selectedIds.length === 1 ? '' : 's'} selected</span><span><button type="button" className="button button-secondary button-small" onClick={() => { setSelectedIds([]); setTableKey((key) => key + 1) }}>Clear</button> <button type="button" className="button button-primary button-small" onClick={() => setBulkOpen(true)}>Deactivate selected</button></span></div>}
    <DataTable<Meter> key={tableKey} selectable onSelectionChange={setSelectedIds} resource="meters" columns={columns} baseQuery={{ zoneId }} refreshKey={refreshKey} searchField="id" searchLabel="Search meter ID" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="id" rowAction={(meter) => <RowActionMenu actions={[{ label: 'View details', onClick: () => navigate(`/zone/meters/${encodeURIComponent(meter.id)}`) }, { label: 'Edit meter', onClick: () => { setEditingMeter(meter); setShowForm(true) } }, { label: meter.status === 'Active' ? 'Deactivate meter' : 'Activate meter', onClick: () => setPending({ meter, activate: meter.status !== 'Active' }) }]} />} />
    {showForm && <MeterFormModal meter={editingMeter ?? undefined} zoneId={zoneId} onClose={closeForm} onSaved={handleSaved} />}
    {pending && <ConfirmDialog title={pending.activate ? 'Activate meter' : 'Deactivate meter'} message={pending.activate ? `Activate meter ${pending.meter.id}?` : `Deactivate meter ${pending.meter.id}? It will no longer be counted as an active meter.`} confirmLabel={pending.activate ? 'Activate' : 'Deactivate'} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />} {bulkOpen && <ConfirmDialog title="Deactivate selected meters" message={`Deactivate ${selectedIds.length} selected meter${selectedIds.length === 1 ? '' : 's'}? They will no longer be counted as active meters. You can activate them again one by one.`} confirmLabel="Deactivate" busy={busy} onCancel={() => setBulkOpen(false)} onConfirm={confirmBulk} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}    {importOpen && <CsvImportModal title="Import meters from CSV" noun="meter" intro="Add many meters at once. Each row needs the email of an active customer in your zone." columns={[{ key: 'ownerEmail', label: 'Owner email', required: true }, { key: 'tariffCategory', label: 'Tariff', required: true }, { key: 'address', label: 'Address', required: true }, { key: 'installedDate', label: 'Installed (YYYY-MM-DD)', required: false }]} example={['customer@example.com', 'Domestic', '12 MG Road, Mangalore', '2026-11-01']} validate={validateMeterImport} run={importMeters} onClose={() => setImportOpen(false)} onDone={(message) => { setImportOpen(false); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }} />}</>
}

export function MeterDetailPage() {
    const ZONE_ID = useAuth().user?.zoneId ?? ''
  const { meterId = '' } = useParams()
  const { data: meter, loading, error } = useApiRecord<Meter>('meters', decodeURIComponent(meterId))
  const { data: readings } = useApiList<Reading>('readings', { meterId: decodeURIComponent(meterId), 'date:gte': '2026-10-26', 'date:lte': '2026-11-25', _sort: 'date' })
  const chart = readings.map((reading) => ({ id: reading.id, scope: 'zone' as const, scopeId: ZONE_ID, range: 'month' as const, period: reading.date.slice(5), value: reading.difference, previous: reading.difference * 0.92 }))
  const columns: TableColumn<Reading>[] = [{ key: 'date', title: 'Date', sortable: true }, { key: 'reading', title: 'Reading', render: (row) => `${row.reading.toLocaleString('en-IN')} kWh` }, { key: 'difference', title: 'Usage', render: (row) => `${row.difference.toFixed(1)} kWh` }, { key: 'notes', title: 'Notes' }]
  if (loading) return <Loader />
  if (error || !meter) return <EmptyState title="Meter not found" message="Check the meter ID and try again." />
  return <><PageHeader title="Meter details" subtitle={meter.id} action={<Link to="/zone/meters" className="button button-secondary">← All meters</Link>} /><div className="content-card"><h2>Meter information</h2><div className="detail-grid"><Detail label="Meter ID" value={meter.id} /><Detail label="Owner" value={meter.ownerName} /><Detail label="Address" value={meter.address} /><Detail label="Status" value={<StatusBadge status={meter.status} />} /><Detail label="Installed" value={meter.installedDate} /><Detail label="Tariff category" value={meter.tariffCategory} /><Detail label="Last reading" value={`${meter.lastReading.toLocaleString('en-IN')} kWh`} /></div></div><div className="section-heading"><div><h2>Recent usage</h2><p>Readings from the last 30 days.</p></div></div><ChartCard title="Meter usage" data={chart} valueLabel="kWh" showPrevious /><div className="section-heading"><h2>Recent readings</h2></div><DataTable<Reading> resource="readings" columns={columns} baseQuery={{ meterId: meter.id }} sortField="-date" /></>
}
// export function MeterDetailPage() {
//   const { meterId = '' } = useParams()
//   const { data: meter, loading, error } = useApiRecord<Meter>('meters', decodeURIComponent(meterId))
//   const { data: readings } = useApiList<Reading>('readings', { meterId: decodeURIComponent(meterId), 'date:gte': '2026-10-26', 'date:lte': '2026-11-25', _sort: 'date' })
//   const chart = readings.map((reading) => ({ id: reading.id, scope: 'zone' as const, scopeId: ZONE_ID, range: 'month' as const, period: reading.date.slice(5), value: reading.difference, previous: reading.difference * 0.92 }))
//   const columns: TableColumn<Reading>[] = [{ key: 'date', title: 'Date', sortable: true }, { key: 'reading', title: 'Reading', render: (row) => `${row.reading.toLocaleString('en-IN')} kWh` }, { key: 'difference', title: 'Usage', render: (row) => `${row.difference.toFixed(1)} kWh` }, { key: 'notes', title: 'Notes' }]
//   if (loading) return <Loader />
//   if (error || !meter) return <EmptyState title="Meter not found" message="Check the meter ID and try again." />
//   return <><PageHeader title="Meter details" subtitle={meter.id} action={<Link to="/zone/meters" className="button button-secondary">← All meters</Link>} /><div className="content-card"><h2>Meter information</h2><div className="detail-grid"><Detail label="Meter ID" value={meter.id} /><Detail label="Owner" value={meter.ownerName} /><Detail label="Address" value={meter.address} /><Detail label="Status" value={<StatusBadge status={meter.status} />} /><Detail label="Installed" value={meter.installedDate} /><Detail label="Tariff category" value={meter.tariffCategory} /><Detail label="Last reading" value={`${meter.lastReading.toLocaleString('en-IN')} kWh`} /></div></div><div className="section-heading"><div><h2>Recent usage</h2><p>Readings from the last 30 days.</p></div></div><ChartCard title="Meter usage" data={chart} valueLabel="kWh" showPrevious /><div className="section-heading"><h2>Recent readings</h2></div><DataTable<Reading> resource="readings" columns={columns} baseQuery={{ meterId: meter.id }} sortField="-date" /></>
// }

// export function UsersPage() {
//   const [selected, setSelected] = useState<UserRecord | null>(null)
//   const columns: TableColumn<UserRecord>[] = [
//     { key: 'id', title: 'Customer ID', sortable: true }, { key: 'name', title: 'Name', sortable: true }, { key: 'email', title: 'Email' }, { key: 'phone', title: 'Phone' }, { key: 'meterCount', title: 'Meters', render: (row) => row.meterCount ?? 1 }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> },
//   ]
//   return <><PageHeader title="User management" subtitle="Customers assigned to your zone. Customer records are read-only in Phase 1." /><DataTable<UserRecord> resource="users" columns={columns} baseQuery={{ zoneId: ZONE_ID, role: 'end-user' }} searchField="name" searchLabel="Search customers" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="name" rowAction={(user) => <button className="button button-secondary button-small" onClick={() => setSelected(user)}>View</button>} />{selected && <CustomerDetails user={selected} onClose={() => setSelected(null)} />}</>
// }
export function UsersPage() {
  const { user: me } = useAuth()
  const zoneId = me?.zoneId ?? ''
  const [selected, setSelected] = useState<UserRecord | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<UserRecord | null>(null)
  const [pending, setPending] = useState<{ customer: UserRecord; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [importOpen, setImportOpen] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])

  const closeForm = () => { setShowForm(false); setEditing(null) }
  const handleSaved = (message: string, tone: 'success' | 'error' = 'success') => { closeForm(); setRefreshKey((key) => key + 1); setToast({ message, tone }) }

  const confirmStatus = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const result = await setUserActive(pending.customer.id, pending.activate)
      const extra = result.metersDeactivated ? ` ${result.metersDeactivated} meter${result.metersDeactivated === 1 ? ' was' : 's were'} deactivated too.` : ''
      setToast({ message: `${pending.customer.name} ${pending.activate ? 'activated' : 'deactivated'}.${extra}`, tone: 'success' })
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : 'Something went wrong. Please try again.', tone: 'error' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  const columns: TableColumn<UserRecord>[] = [
    { key: 'id', title: 'Customer ID', sortable: true }, { key: 'name', title: 'Name', sortable: true }, { key: 'email', title: 'Email' }, { key: 'phone', title: 'Phone' }, { key: 'meterCount', title: 'Meters', render: (row) => row.meterCount ?? 0 }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  ]
  return <><PageHeader title="User management" subtitle="Customers assigned to your zone." action={<><button className="button button-secondary" onClick={() => setImportOpen(true)}>Import CSV</button><button className="button button-primary" onClick={() => { setEditing(null); setShowForm(true) }}>＋ Add customer</button></>} />
    <DataTable<UserRecord> resource="users" columns={columns} baseQuery={{ zoneId, role: 'end-user' }} refreshKey={refreshKey} searchField="name" searchLabel="Search customers" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="name" rowAction={(customer) => <RowActionMenu actions={[{ label: 'View details', onClick: () => setSelected(customer) }, { label: 'Edit customer', onClick: () => { setEditing(customer); setShowForm(true) } }, { label: customer.status === 'Active' ? 'Deactivate customer' : 'Activate customer', onClick: () => setPending({ customer, activate: customer.status !== 'Active' }) }]} />} />
    {selected && <CustomerDetails user={selected} onClose={() => setSelected(null)} />}
    {/* {showForm && <CustomerFormModal customer={editing ?? undefined} onClose={closeForm} onSaved={handleSaved} />} */}
    {showForm && <UserFormModal user={editing ?? undefined} onClose={closeForm} onSaved={handleSaved} />}
    {pending && <ConfirmDialog title={pending.activate ? 'Activate customer' : 'Deactivate customer'} message={pending.activate ? `Activate ${pending.customer.name}? They will be able to sign in again. Their meters stay deactivated until you activate them.` : `Deactivate ${pending.customer.name}? They will no longer be able to sign in, and all of their active meters will be deactivated.`} confirmLabel={pending.activate ? 'Activate' : 'Deactivate'} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
    {importOpen && <CsvImportModal title="Import customers from CSV" noun="customer" intro="Add many customers at once. Each one receives an email with a login and a temporary password." columns={[{ key: 'name', label: 'Name', required: true }, { key: 'email', label: 'Email', required: true }, { key: 'phone', label: 'Phone', required: true }]} example={['Ananya Rao', 'ananya@example.com', '9845012345']} validate={validateCustomerImport} run={importCustomers} onClose={() => setImportOpen(false)} onDone={(message) => { setImportOpen(false); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }} />}</>
}

// function CustomerFormModal({ customer, onClose, onSaved }: { customer?: UserRecord; onClose: () => void; onSaved: (message: string, tone?: 'success' | 'error') => void }) {
//   const [name, setName] = useState(customer?.name ?? '')
//   const [email, setEmail] = useState(customer?.email ?? '')
//   const [phone, setPhone] = useState(customer?.phone ?? '')
//   const [errors, setErrors] = useState<Record<string, string>>({})
//   const [formError, setFormError] = useState('')
//   const [saving, setSaving] = useState(false)

//   const submit = async (event: FormEvent<HTMLFormElement>) => {
//     event.preventDefault()
//     const next: Record<string, string> = {}
//     if (name.trim().length < 2) next.name = 'Enter the full name (at least 2 characters).'
//     if (!email.trim()) next.email = 'Email address is required.'
//     else if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'Enter a valid email address.'
//     if (!phone.trim()) next.phone = 'Phone number is required.'
//     else if (!/^\+?[0-9 -]{10,15}$/.test(phone.trim())) next.phone = 'Enter a valid phone number (10 to 15 digits).'
//     setErrors(next)
//     setFormError('')
//     if (Object.keys(next).length > 0) return

//     setSaving(true)
//     try {
//       const input = { name: name.trim(), email: email.trim(), phone: phone.trim() }
//       if (customer) {
//         await updateUser(customer.id, input)
//         onSaved(`${input.name} updated.`)
//       } else {
//         const created = await createCustomer(input)
//         if (created.emailSent) onSaved(`${created.name} added. Login details were emailed to ${created.email}.`)
//         else onSaved(`${created.name} was added, but the login email could not be sent.`, 'error')
//       }
//     } catch (error) {
//       if (error instanceof ApiError) {
//         setErrors(error.fieldErrors)
//         const hasFields = Object.keys(error.fieldErrors).some((key) => key !== 'zone')
//         setFormError(error.fieldErrors.zone ?? (hasFields ? '' : error.message))
//       } else {
//         setFormError('Something went wrong. Please try again.')
//       }
//       setSaving(false)
//     }
//   }

//   return <Modal title={customer ? 'Edit customer' : 'Add customer'} onClose={onClose}>
//     <p className="page-subtitle">{customer ? `Customer ${customer.id}` : 'The customer receives an email with their login and a temporary password.'}</p>
//     <form className="form-grid" onSubmit={submit} noValidate>
//       <TextInput label="Full name" value={name} onChange={setName} placeholder="e.g. Ananya Rao" error={errors.name} />
//       <TextInput label="Email address" value={email} onChange={setEmail} type="email" placeholder="name@example.com" error={errors.email} />
//       <TextInput label="Phone number" value={phone} onChange={setPhone} placeholder="10-digit mobile number" error={errors.phone} />
//       {formError && <p className="field-error form-span" role="alert">{formError}</p>}
//       <div className="form-actions">
//         <button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>Cancel</button>
//         <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : customer ? 'Save changes' : 'Add customer'}</button>
//       </div>
//     </form>
//   </Modal>
// }

function CustomerDetails({ user, onClose }: { user: UserRecord; onClose: () => void }) {
  const { data: meters } = useApiList<Meter>('meters', { ownerId: user.id })
  return <Modal title="Customer and meters" onClose={onClose}><div className="detail-grid"><Detail label="Customer" value={user.name} /><Detail label="Email" value={user.email} /><Detail label="Phone" value={user.phone} /></div><div className="settings-block"><h3>Assigned meters</h3>{meters.length ? meters.map((meter) => <div className="meter-list-item" key={meter.id}><strong>{meter.id}</strong><span>{meter.status}</span></div>) : <Loader />}</div></Modal>
}

export function ReportsPage() {
  const ZONE_ID = useAuth().user?.zoneId ?? ''
  const [params, setParams] = useSearchParams()
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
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
  const { data: meters } = useApiList<Meter>('meters', { zoneId: ZONE_ID, _sort: 'id' })
  const selectedMeter = meterId || meters[0]?.id || ''
  const query = { meterId: selectedMeter, 'date:gte': startDate, 'date:lte': endDate, _sort: 'date' }
  const { data: readings } = useApiList<Reading>('readings', query)
  const chart = readings.map((reading) => ({ id: reading.id, scope: 'zone' as const, scopeId: ZONE_ID, range: 'month' as const, period: reading.date.slice(5), value: reading.difference, previous: reading.difference * 0.94 }))
  const columns: TableColumn<Reading>[] = [{ key: 'date', title: 'Date', sortable: true }, { key: 'reading', title: 'Reading', render: (row) => `${row.reading.toLocaleString('en-IN')} kWh` }, { key: 'difference', title: 'Consumption', render: (row) => `${row.difference.toFixed(1)} kWh` }, { key: 'notes', title: 'Notes' }]
  return <><PageHeader title="Reports & analytics" subtitle="Review consumption trends for a selected meter and date range." action={<button className="button button-primary" onClick={() => setReportOpen(true)}>Generate report</button>} /><section className="content-card"><div className="form-grid"><SelectInput label="Meter" value={selectedMeter} onChange={setMeterId} options={meters.map((meter) => ({ label: `${meter.id} · ${meter.ownerName}`, value: meter.id }))} /><label className="field">From<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label className="field">To<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label></div></section><div className="section-heading"><div><h2>Energy use trend</h2><p>Selected meter consumption over time.</p></div></div><ChartCard title="Consumption trend" data={chart} valueLabel="kWh" showPrevious /><div className="section-heading"><div><h2>Summary by day</h2><p>{readings.length} readings in selected period.</p></div></div><DataTable<Reading> resource="readings" columns={columns} baseQuery={{ meterId: selectedMeter, 'date:gte': startDate, 'date:lte': endDate }} sortField="date" />{reportOpen && <ReportModal meters={meters} defaultMeterId={selectedMeter} defaultFrom={startDate} defaultTo={endDate} onClose={() => setReportOpen(false)} onDone={(message) => { setReportOpen(false); setToast({ message, tone: 'success' }) }} />}{toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}</>
}

export function AlertsPage() {
  const ZONE_ID = useAuth().user?.zoneId ?? ''
  const [status, setStatus] = useState('')
  const columns: TableColumn<AlertRecord>[] = [{ key: 'title', title: 'Alert', sortable: true }, { key: 'meterId', title: 'Meter ID' }, { key: 'severity', title: 'Severity', render: (row) => <StatusBadge status={row.severity} /> }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }, { key: 'createdAt', title: 'Created', render: (row) => new Date(row.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }]
  const baseQuery = status ? { zoneId: ZONE_ID, status } : { zoneId: ZONE_ID }
  return <><PageHeader title="Zone alerts" subtitle="Review meter and consumption alerts for your zone." action={<label className="filter-control"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option>Open</option><option>Resolved</option></select></label>} /><DataTable<AlertRecord> resource="alerts" columns={columns} baseQuery={baseQuery} searchField="title" searchLabel="Search alerts" filterField="severity" filterOptions={['Critical', 'Warning']} sortField="-createdAt" /></>
}

// export function SettingsPage() {
//   const { data: settings, loading, error: loadError } = useApiRecord<ZoneSettings>('zoneSettings', `settings-${ZONE_ID}`)
//   const [high, setHigh] = useState('')
//   const [low, setLow] = useState('')
//   const [frequency, setFrequency] = useState('')
//   const [inactiveDays, setInactiveDays] = useState('')
//   const [email, setEmail] = useState<boolean | null>(null)
//   const [sms, setSms] = useState<boolean | null>(null)
//   const [toast, setToast] = useState(false)
//   const [error, setError] = useState('')
//   if (loading) return <Loader />
//   if (loadError || !settings) return <EmptyState title="Zone settings unavailable" message={loadError || 'Settings are unavailable.'} />
//   const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const highValue = Number(high || settings.highConsumption); const lowValue = Number(low || settings.lowConsumption); const frequencyValue = Number(frequency || settings.abnormalFrequencyHours); const inactiveValue = Number(inactiveDays || settings.inactiveMeterDays); if ([highValue, lowValue, frequencyValue, inactiveValue].some((value) => value <= 0) || highValue <= lowValue) { setError('Enter positive values, and keep high consumption above low consumption.'); return } setError(''); setToast(true) }
//   return <><PageHeader title="Zone settings" subtitle="Alert thresholds and notification channels for Mangalore." /><div className="content-card"><form className="form-grid" onSubmit={submit} noValidate><div className="form-span"><h2>Alert thresholds</h2><p className="page-subtitle">Loaded from JSON Server. Changes are not saved in Phase 1.</p></div><TextInput label="High consumption (kWh/day)" type="number" value={high || String(settings.highConsumption)} onChange={setHigh} error={error || undefined} /><TextInput label="Low consumption (kWh/day)" type="number" value={low || String(settings.lowConsumption)} onChange={setLow} /><TextInput label="Abnormal reading frequency (hours)" type="number" value={frequency || String(settings.abnormalFrequencyHours)} onChange={setFrequency} /><TextInput label="Inactive meter duration (days)" type="number" value={inactiveDays || String(settings.inactiveMeterDays)} onChange={setInactiveDays} /><div className="form-span settings-block"><h3>Notification channels</h3><Toggle label="Email notifications" checked={email ?? settings.emailEnabled} onChange={setEmail} /><Toggle label="SMS notifications" checked={sms ?? settings.smsEnabled} onChange={setSms} /></div><div className="form-actions"><button className="button button-primary" type="submit">Validate settings</button></div></form></div>{error && <p className="field-error">{error}</p>}{toast && <Toast onClose={() => setToast(false)}>Settings validated; values were not saved in Phase 1.</Toast>}</>
// }

export function SettingsPage() {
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
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  if (loading) return <Loader />
  if (loadError || !settings) return <EmptyState title="Zone settings unavailable" message={loadError || 'Settings are unavailable.'} />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const highValue = Number(high || settings.highConsumption)
    const lowValue = Number(low || settings.lowConsumption)
    const frequencyValue = Number(frequency || settings.abnormalFrequencyHours)
    const inactiveValue = Number(inactiveDays || settings.inactiveMeterDays)
    const next: Record<string, string> = {}
    if (!(highValue > 0)) next.highConsumption = 'Enter a value above 0.'
    if (!(lowValue > 0)) next.lowConsumption = 'Enter a value above 0.'
    if (!next.highConsumption && !next.lowConsumption && highValue <= lowValue) next.highConsumption = 'High consumption must be above low consumption.'
    if (!Number.isInteger(frequencyValue) || frequencyValue < 1) next.abnormalFrequencyHours = 'Enter a whole number of hours (1 or more).'
    if (!Number.isInteger(inactiveValue) || inactiveValue < 1) next.inactiveMeterDays = 'Enter a whole number of days (1 or more).'
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await saveZoneSettings(settingsId, { highConsumption: highValue, lowConsumption: lowValue, abnormalFrequencyHours: frequencyValue, inactiveMeterDays: inactiveValue, emailEnabled: email ?? settings.emailEnabled, smsEnabled: sms ?? settings.smsEnabled })
      setToast({ message: 'Zone settings saved.', tone: 'success' })
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors)
        setFormError(Object.keys(error.fieldErrors).length > 0 ? '' : error.message)
      } else {
        setFormError('Something went wrong. Please try again.')
      }
    } finally {
      setSaving(false)
    }
  }

  return <><PageHeader title="Zone settings" subtitle="Alert thresholds and notification channels for your zone." /><div className="content-card"><form className="form-grid" onSubmit={submit} noValidate><div className="form-span"><h2>Alert thresholds</h2><p className="page-subtitle">These values are used to decide when a meter raises an alert.</p></div><TextInput label="High consumption (kWh/day)" type="number" value={high || String(settings.highConsumption)} onChange={setHigh} error={errors.highConsumption} /><TextInput label="Low consumption (kWh/day)" type="number" value={low || String(settings.lowConsumption)} onChange={setLow} error={errors.lowConsumption} /><TextInput label="Abnormal reading frequency (hours)" type="number" value={frequency || String(settings.abnormalFrequencyHours)} onChange={setFrequency} error={errors.abnormalFrequencyHours} /><TextInput label="Inactive meter duration (days)" type="number" value={inactiveDays || String(settings.inactiveMeterDays)} onChange={setInactiveDays} error={errors.inactiveMeterDays} /><div className="form-span settings-block"><h3>Notification channels</h3><Toggle label="Email notifications" checked={email ?? settings.emailEnabled} onChange={setEmail} /><Toggle label="SMS notifications" checked={sms ?? settings.smsEnabled} onChange={setSms} /></div>{formError && <p className="field-error form-span" role="alert">{formError}</p>}<div className="form-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button></div></form></div>{toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}</>
}
function Detail({ label, value }: { label: string; value: string | import('react').ReactNode }) { return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div> }
