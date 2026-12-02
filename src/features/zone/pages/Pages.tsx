import { useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { useApiList, useApiRecord, useCount } from '../../../shared/components/useApi'
import { ChartCard, ConfirmDialog, EmptyState, Loader, Modal, PageHeader, RowActionMenu, SelectInput, StatCard, StatusBadge, TextInput, Toast, Toggle } from '../../../shared/components/ui'
import { useAuth } from '../../../shared/auth/AuthContext'
import { buildConsumptionSeries } from '../../../shared/utils/consumption'
import { downloadCsv, parseCsv } from '../../../shared/utils/csv'
import { printHtmlAsPdf } from '../../../shared/utils/pdf'
import { createAccount, ensureEmailAvailable, setUserStatus } from '../../../shared/services/accounts'
import type { AlertRecord, HourlyReading, Meter, Reading, UserRecord, ZoneSettings } from '../types'
import { createRecord, updateRecord, writeAudit } from '../../../services/mutations'
import { getList } from '../../../services/dataService'

const dateToday = () => new Date().toISOString().slice(0, 10)
const dateDaysAgo = (days: number) => { const date = new Date(); date.setDate(date.getDate() - days); return date.toISOString().slice(0, 10) }
const moneyDate = (date: string) => new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })

export function DashboardPage() {
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? '__no_zone__'
  const [range, setRange] = useState<'Day' | 'Week' | 'Month' | 'Year'>('Week')
  const { data: meters } = useApiList<Meter>('meters', { zoneId })
  const meterIds = meters.map((meter) => meter.id)
  const ids = meterIds.length ? meterIds.join(',') : '__no_meters__'
  const { data: readings } = useApiList<Reading>('readings', { 'meterId:in': ids })
  const { data: hourly } = useApiList<HourlyReading>('hourlyReadings', { 'meterId:in': ids })
  const activeMeters = useCount('meters', { zoneId, status: 'Active' })
  const alerts = useCount('alerts', { zoneId, status: 'Open' })
  const series = buildConsumptionSeries(readings, hourly, 'zone', zoneId, range)
  const latestDate = readings.map((reading) => reading.date).sort().at(-1) ?? ''
  const thisMonth = readings.filter((reading) => reading.date.startsWith(latestDate.slice(0, 7)))
  const average = thisMonth.length ? Math.round(thisMonth.reduce((sum, reading) => sum + reading.difference, 0) / thisMonth.length) : 0
  const navigate = useNavigate()
  return <><PageHeader title="Zone overview" subtitle={`Service area assigned to ${user?.name ?? 'your account'}.`} action={<><button className="button button-secondary" onClick={() => navigate('/zone/reports')}>Generate report</button><button className="button button-primary" onClick={() => navigate('/zone/meters?add=true')}>＋ Add meter</button></>} /><div className="stat-grid three-cards"><StatCard label="Active meters" value={activeMeters.toLocaleString()} hint="Across your zone" tone="green" /><StatCard label="Average usage" value={`${average.toLocaleString()} kWh`} hint="Average daily use in latest month" /><StatCard label="Pending alerts" value={alerts.toLocaleString()} hint="Needs review" tone="amber" /></div><div className="dashboard-grid"><ChartCard title="Zone consumption" data={series} range={range} onRangeChange={(value) => setRange(value as typeof range)} ranges={['Day', 'Week', 'Month', 'Year']} valueLabel="kWh" kind="bar" /><section className="surface-card quick-card"><h2>Zone actions</h2><p>Common tasks for your area.</p><div className="quick-actions"><Link className="quick-action" to="/zone/meters"><span><i>⌁</i>Manage meters</span><b>→</b></Link><Link className="quick-action" to="/zone/users"><span><i>♙</i>View customers</span><b>→</b></Link><Link className="quick-action" to="/zone/reports"><span><i>▥</i>Generate report</span><b>→</b></Link></div></section></div></>
}

export function MetersPage() {
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? '__no_zone__'
  const actor = { id: user?.id ?? '', name: user?.name ?? '' }
  const [showForm, setShowForm] = useState(new URLSearchParams(window.location.search).get('add') === 'true')
  const [showImport, setShowImport] = useState(false)
  const [editingMeter, setEditingMeter] = useState<Meter | null>(null)
  const [pendingMeter, setPendingMeter] = useState<Meter | null>(null)
  const [bulkIds, setBulkIds] = useState<string[]>([])
  const [toast, setToast] = useState('')
  const navigate = useNavigate()
  const columns: TableColumn<Meter>[] = [
    { key: 'id', title: 'Meter ID', sortable: true, render: (row) => <Link className="text-button" to={`/zone/meters/${encodeURIComponent(row.id)}`}>{row.id}</Link> },
    { key: 'ownerName', title: 'Owner', sortable: true }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> },
    { key: 'lastReading', title: 'Last reading', sortable: true, render: (row) => `${row.lastReading.toLocaleString('en-IN')} kWh` },
    { key: 'lastReadingAt', title: 'Last updated', sortable: true, render: (row) => moneyDate(row.lastReadingAt) },
  ]
  const changeStatus = async (meter: Meter, status: 'Active' | 'Deactivated') => {
    await updateRecord<Meter>('meters', meter.id, { status })
    await writeAudit(actor, `${status === 'Active' ? 'Activated' : 'Deactivated'} meter ${meter.id}`, 'Meter')
    setToast(`Meter ${meter.id} ${status === 'Active' ? 'activated' : 'deactivated'}.`)
  }
  const bulkDeactivate = async (ids: string[]) => {
    setBulkIds(ids)
  }
  const confirmBulk = async () => {
    await Promise.all(bulkIds.map(async (id) => {
      const meter = await getList<Meter>('meters', { id })
      if (meter[0]?.status === 'Active') await changeStatus(meter[0], 'Deactivated')
    }))
    setBulkIds([]); setToast(`${bulkIds.length} selected meter(s) were processed.`)
  }
  return <><PageHeader title="Meter management" subtitle="Manage the meters assigned to your zone." action={<><button className="button button-secondary" onClick={() => setShowImport(true)}>Import CSV</button><button className="button button-primary" onClick={() => { setEditingMeter(null); setShowForm(true) }}>＋ Add meter</button></>} /><DataTable<Meter> resource="meters" columns={columns} baseQuery={{ zoneId }} searchField="id" searchLabel="Search meter ID" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="id" exportCsv exportFilename="zone-meters.csv" selectable onBulkAction={bulkDeactivate} rowAction={(meter) => <RowActionMenu actions={[{ label: 'View details', onClick: () => navigate(`/zone/meters/${encodeURIComponent(meter.id)}`) }, { label: 'Edit meter', onClick: () => { setEditingMeter(meter); setShowForm(true) } }, { label: meter.status === 'Active' ? 'Deactivate meter' : 'Activate meter', onClick: () => setPendingMeter(meter) }]} />} />{showForm && <MeterFormModal zoneId={zoneId} actor={actor} meter={editingMeter ?? undefined} onClose={() => { setShowForm(false); setEditingMeter(null); navigate('/zone/meters', { replace: true }) }} onSaved={() => setToast(editingMeter ? 'Meter changes saved.' : 'Meter added.')} />}{showImport && <CsvImportModal zoneId={zoneId} actor={actor} onClose={() => setShowImport(false)} onSaved={(count) => { setShowImport(false); setToast(`${count} record(s) imported.`) }} />}{pendingMeter && <ConfirmDialog title={pendingMeter.status === 'Active' ? 'Deactivate meter?' : 'Activate meter?'} message={`Change ${pendingMeter.id} from ${pendingMeter.status} to ${pendingMeter.status === 'Active' ? 'Deactivated' : 'Active'}?`} onCancel={() => setPendingMeter(null)} onConfirm={() => { void changeStatus(pendingMeter, pendingMeter.status === 'Active' ? 'Deactivated' : 'Active').then(() => setPendingMeter(null)) }} />}{bulkIds.length > 0 && <ConfirmDialog title="Deactivate selected meters?" message={`Deactivate ${bulkIds.length} selected meter(s) in your zone?`} onCancel={() => setBulkIds([])} onConfirm={() => { void confirmBulk() }} />}{toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}</>
}

function MeterFormModal({ zoneId, actor, meter, onClose, onSaved }: { zoneId: string; actor: { id: string; name: string }; meter?: Meter; onClose: () => void; onSaved: () => void }) {
  const { data: customers } = useApiList<UserRecord>('users', { zoneId, role: 'end-user', _sort: 'name' })
  const { data: zones } = useApiList<import('../types').Zone>('zones', { id: zoneId })
  const [meterId, setMeterId] = useState(meter?.id ?? '')
  const [ownerId, setOwnerId] = useState(meter?.ownerId ?? '')
  const [address, setAddress] = useState(meter?.address ?? '')
  const [tariff, setTariff] = useState(meter?.tariffCategory ?? 'Domestic')
  const [errors, setErrors] = useState<{ id?: string; owner?: string; address?: string }>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next = { id: meter || meterId.trim() ? '' : 'Meter ID is required.', owner: ownerId ? '' : 'Select a customer.', address: address.trim() ? '' : 'Service address is required.' }
    setErrors(next); setError('')
    if (Object.values(next).some(Boolean)) return
    const owner = customers.find((customer) => customer.id === ownerId)
    const zone = zones[0]
    if (!owner || !zone) { setError('The selected customer or zone could not be loaded.'); return }
    setSaving(true)
    try {
      if (!meter && (await getList<Meter>('meters', { id: meterId.trim() })).length) throw new Error('That meter ID is already in use.')
      const patch = { ownerId, ownerName: owner.name, zoneId, zoneName: zone.name, address: address.trim(), tariffCategory: tariff }
      if (meter) {
        await updateRecord<Meter>('meters', meter.id, patch)
        await writeAudit(actor, `Edited meter ${meter.id}`, 'Meter')
      } else {
        const record: Meter = { id: meterId.trim(), ...patch, status: 'Active', lastReading: 0, lastReadingAt: new Date().toISOString(), installedDate: dateToday() }
        await createRecord('meters', record)
        await writeAudit(actor, `Created meter ${record.id}`, 'Meter')
      }
      onSaved(); onClose()
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save the meter.') }
    finally { setSaving(false) }
  }
  return <Modal title={meter ? 'Edit meter' : 'Add meter'} onClose={onClose}><p className="page-subtitle">Each meter is assigned to one customer and your signed-in zone.</p><form className="form-grid" onSubmit={submit} noValidate>{meter ? <label className="field"><span>Meter ID</span><input value={meterId} disabled /></label> : <TextInput label="Meter ID" value={meterId} onChange={setMeterId} placeholder="MW-0000-1" error={errors.id} required />}<SelectInput label="Customer" value={ownerId} onChange={setOwnerId} options={[{ label: 'Select customer', value: '' }, ...customers.map((customer) => ({ label: customer.name, value: customer.id }))]} error={errors.owner} /><TextInput label="Service address" value={address} onChange={setAddress} placeholder="Street and locality" error={errors.address} required /><SelectInput label="Tariff category" value={tariff} onChange={setTariff} options={[{ label: 'Domestic', value: 'Domestic' }, { label: 'Commercial', value: 'Commercial' }]} /><div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : meter ? 'Save meter' : 'Add meter'}</button></div></form>{error && <p className="field-error" role="alert">{error}</p>}</Modal>
}

interface PreviewRow { values: Record<string, string>; errors: string[] }

function CsvImportModal({ zoneId, actor, onClose, onSaved }: { zoneId: string; actor: { id: string; name: string }; onClose: () => void; onSaved: (count: number) => void }) {
  const [kind, setKind] = useState<'customers' | 'meters'>('customers')
  const [rows, setRows] = useState<PreviewRow[]>([])
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const headers = kind === 'customers' ? ['name', 'email', 'phone'] : ['meterId', 'ownerEmail', 'address', 'tariffCategory']
  const loadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setError(''); setRows([])
    try {
      const parsed = parseCsv(await file.text())
      const keys = parsed[0]?.map((key) => key.trim().toLowerCase()) ?? []
      const missing = headers.filter((key) => !keys.includes(key.toLowerCase()))
      if (missing.length) throw new Error(`Missing required columns: ${missing.join(', ')}.`)
      const records = parsed.slice(1).map((cells) => Object.fromEntries(keys.map((key, index) => [key, cells[index] ?? ''])) as Record<string, string>)
      const [customers, meters] = await Promise.all([getList<UserRecord>('users', { zoneId, role: 'end-user' }), getList<Meter>('meters', { zoneId })])
      const seenEmails = new Set<string>()
      const seenMeters = new Set<string>()
      setRows(records.map((record) => {
        const rowErrors: string[] = []
        if (kind === 'customers') {
          const normalized = (record.email ?? '').trim().toLowerCase()
          if (!record.name?.trim() || !record.phone?.trim()) rowErrors.push('Name and phone are required.')
          if (!/^\S+@\S+\.\S+$/.test(normalized)) rowErrors.push('Email is invalid.')
          if (customers.some((customer) => customer.email.toLowerCase() === normalized) || seenEmails.has(normalized)) rowErrors.push('Email already exists.')
          seenEmails.add(normalized)
        } else {
          const id = (record.meterid ?? '').trim()
          const owner = (record.owneremail ?? '').trim().toLowerCase()
          if (!id || !record.address?.trim()) rowErrors.push('Meter ID and address are required.')
          if (meters.some((meter) => meter.id === id) || seenMeters.has(id)) rowErrors.push('Meter ID already exists.')
          if (!customers.some((customer) => customer.email.toLowerCase() === owner)) rowErrors.push('Owner email is not a customer in this zone.')
          seenMeters.add(id)
        }
        return { values: record, errors: rowErrors }
      }))
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not read this CSV file.') }
  }
  const importRows = async () => {
    setSaving(true); setError('')
    try {
      const [customers, zoneRows] = await Promise.all([getList<UserRecord>('users', { zoneId, role: 'end-user' }), getList<import('../types').Zone>('zones', { id: zoneId })])
      for (const row of rows) {
        if (kind === 'customers') {
          await createAccount({ name: row.values.name.trim(), email: row.values.email.trim(), phone: row.values.phone.trim(), role: 'end-user', zoneId }, actor)
        } else {
          const owner = customers.find((customer) => customer.email.toLowerCase() === row.values.owneremail.trim().toLowerCase())
          const zone = zoneRows[0]
          if (!owner || !zone) throw new Error('The owner or zone is no longer available.')
          await createRecord<Meter>('meters', { id: row.values.meterid.trim(), ownerId: owner.id, ownerName: owner.name, zoneId, zoneName: zone.name, status: 'Active', lastReading: 0, lastReadingAt: new Date().toISOString(), installedDate: dateToday(), tariffCategory: row.values.tariffcategory || 'Domestic', address: row.values.address.trim() })
        }
      }
      if (kind === 'meters') {
        await writeAudit(actor, `Imported ${rows.length} meters`, 'Meter')
      }
      onSaved(rows.length)
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'The CSV import failed.') }
    finally { setSaving(false); setConfirm(false) }
  }
  const downloadTemplate = () => downloadCsv(`${kind}-template.csv`, headers, [])
  const invalid = rows.some((row) => row.errors.length > 0)
  return <Modal title="Import CSV" onClose={onClose}><div className="form-grid"><SelectInput label="Import type" value={kind} onChange={(value) => { setKind(value as typeof kind); setRows([]); setError('') }} options={[{ label: 'Customers', value: 'customers' }, { label: 'Meters', value: 'meters' }]} /><button type="button" className="button button-secondary" onClick={downloadTemplate}>Download CSV template</button><label className="field form-span"><span>Choose CSV file</span><input type="file" accept=".csv,text/csv" onChange={(event) => void loadFile(event)} /></label></div>{error && <p className="field-error">{error}</p>}{rows.length > 0 && <><p className="data-note">Preview: {rows.length} row(s). {invalid ? 'Fix all row errors before import.' : 'All rows are valid.'}</p><div className="csv-preview">{rows.map((row, index) => <div className={row.errors.length ? 'csv-preview-row has-error' : 'csv-preview-row'} key={index}><strong>Row {index + 2}</strong><span>{Object.values(row.values).join(' · ')}</span>{row.errors.map((message) => <small key={message}>{message}</small>)}</div>)}</div><button type="button" className="button button-primary" disabled={invalid || saving} onClick={() => setConfirm(true)}>Review import ({rows.length})</button></>}{confirm && <ConfirmDialog title="Confirm CSV import" message={`Import ${rows.length} validated ${kind} record(s) into zone ${zoneId}?`} onCancel={() => setConfirm(false)} onConfirm={() => void importRows()} />}{saving && <p className="data-note">Importing…</p>}</Modal>
}

export function MeterDetailPage() {
  const { meterId = '' } = useParams()
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? '__no_zone__'
  const { data: meter, loading, error } = useApiRecord<Meter>('meters', decodeURIComponent(meterId))
  const inScope = meter?.zoneId === zoneId
  const from = dateDaysAgo(30)
  const to = dateToday()
  const { data: readings } = useApiList<Reading>('readings', { meterId: decodeURIComponent(meterId), 'date:gte': from, 'date:lte': to, _sort: 'date' })
  const { data: hourly } = useApiList<HourlyReading>('hourlyReadings', { meterId: decodeURIComponent(meterId), 'timestamp:gte': `${from}T00:00:00.000Z`, 'timestamp:lte': `${to}T23:59:59.999Z` })
  const chart = buildConsumptionSeries(readings, hourly, 'zone', zoneId, 'Month', from, to)
  const columns: TableColumn<Reading>[] = [{ key: 'date', title: 'Date', sortable: true }, { key: 'reading', title: 'Reading', render: (row) => `${row.reading.toLocaleString('en-IN')} kWh` }, { key: 'difference', title: 'Usage', render: (row) => `${row.difference.toFixed(1)} kWh` }, { key: 'notes', title: 'Notes' }]
  if (loading) return <Loader />
  if (error || !meter || !inScope) return <EmptyState title="Meter not found" message="This meter isn’t assigned to your zone." />
  return <><PageHeader title="Meter details" subtitle={meter.id} action={<Link to="/zone/meters" className="button button-secondary">← All meters</Link>} /><div className="content-card"><h2>Meter information</h2><div className="detail-grid"><Detail label="Meter ID" value={meter.id} /><Detail label="Owner" value={meter.ownerName} /><Detail label="Address" value={meter.address} /><Detail label="Status" value={<StatusBadge status={meter.status} />} /><Detail label="Installed" value={meter.installedDate} /><Detail label="Tariff category" value={meter.tariffCategory} /><Detail label="Last reading" value={`${meter.lastReading.toLocaleString('en-IN')} kWh`} /></div></div><div className="section-heading"><h2>Recent usage</h2></div><ChartCard title="Meter usage" data={chart} valueLabel="kWh" /><div className="section-heading"><h2>Recent readings</h2></div><DataTable<Reading> resource="readings" columns={columns} baseQuery={{ meterId: meter.id }} sortField="-date" /></>
}

export function UsersPage() {
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? '__no_zone__'
  const actor = { id: user?.id ?? '', name: user?.name ?? '' }
  const [selected, setSelected] = useState<UserRecord | null>(null)
  const [editing, setEditing] = useState<UserRecord | null>(null)
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState<UserRecord | null>(null)
  const [bulkIds, setBulkIds] = useState<string[]>([])
  const [toast, setToast] = useState('')
  const columns: TableColumn<UserRecord>[] = [
    { key: 'id', title: 'Customer ID', sortable: true },
    { key: 'name', title: 'Name', sortable: true },
    { key: 'email', title: 'Email' },
    { key: 'phone', title: 'Phone' },
    { key: 'meterCount', title: 'Meters', sortable: true, render: (row) => row.meterCount ?? 0 },
    { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  ]
  const confirmBulk = async () => {
    for (const id of bulkIds) {
      const rows = await getList<UserRecord>('users', { id, zoneId, role: 'end-user' })
      if (rows[0]?.status === 'Active') await setUserStatus(rows[0], 'Deactivated', actor)
    }
    setToast(`${bulkIds.length} selected customer(s) were processed.`)
    setBulkIds([])
  }
  return <>
    <PageHeader title="User management" subtitle="Manage customers assigned to your zone." action={<button className="button button-primary" onClick={() => setAdding(true)}>Add customer</button>} />
    <DataTable<UserRecord>
      resource="users" columns={columns} baseQuery={{ zoneId, role: 'end-user' }}
      searchField="name" searchLabel="Search customers" filterField="status"
      filterOptions={['Active', 'Deactivated']} sortField="name" selectable exportCsv exportFilename="zone-customers.csv"
      onBulkAction={setBulkIds}
      rowAction={(customer) => <RowActionMenu actions={[
        { label: 'View details', onClick: () => setSelected(customer) },
        { label: 'Edit customer', onClick: () => setEditing(customer) },
        { label: customer.status === 'Active' ? 'Deactivate customer' : 'Activate customer', onClick: () => setPending(customer) },
      ]} />}
    />
    {(adding || editing) && <CustomerFormModal zoneId={zoneId} actor={actor} customer={editing ?? undefined} onClose={() => { setAdding(false); setEditing(null) }} onSaved={(message) => { setToast(message); setAdding(false); setEditing(null) }} />}
    {selected && <CustomerDetails user={selected} zoneId={zoneId} onClose={() => setSelected(null)} />}
    {pending && <ConfirmDialog
      title={pending.status === 'Active' ? 'Deactivate customer?' : 'Activate customer?'}
      message={`Change ${pending.name} to ${pending.status === 'Active' ? 'Deactivated' : 'Active'}?`}
      onCancel={() => setPending(null)}
      onConfirm={() => { void setUserStatus(pending, pending.status === 'Active' ? 'Deactivated' : 'Active', actor).then(() => { setPending(null); setToast('Customer status saved.') }) }}
    />}
    {bulkIds.length > 0 && <ConfirmDialog title="Deactivate selected customers?" message={`Deactivate ${bulkIds.length} selected customers in your zone?`} onCancel={() => setBulkIds([])} onConfirm={() => void confirmBulk()} />}
    {toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}
  </>
}
function CustomerFormModal({ zoneId, actor, customer, onClose, onSaved }: { zoneId: string; actor: { id: string; name: string }; customer?: UserRecord; onClose: () => void; onSaved: (message: string) => void }) {
  const [name, setName] = useState(customer?.name ?? '')
  const [email, setEmail] = useState(customer?.email ?? '')
  const [phone, setPhone] = useState(customer?.phone ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError('')
    if (!name.trim()) { setError('Full name is required.'); return }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Enter a valid email address.'); return }
    if (!phone.trim()) { setError('Phone number is required.'); return }
    setSaving(true)
    try {
      const normalizedEmail = await ensureEmailAvailable(email, customer?.id)
      if (customer) {
        await updateRecord<UserRecord>('users', customer.id, { name: name.trim(), email: normalizedEmail, phone: phone.trim() })
        await writeAudit(actor, `Edited customer ${normalizedEmail}`, 'User')
        onSaved('Customer changes saved.')
      } else {
        await createAccount({ name: name.trim(), email: normalizedEmail, phone: phone.trim(), role: 'end-user', zoneId }, actor)
        onSaved('Customer added. Credentials are in the development mail preview.')
      }
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save the customer.') }
    finally { setSaving(false) }
  }
  return <Modal title={customer ? 'Edit customer' : 'Add customer'} onClose={onClose}><p className="page-subtitle">New customer credentials are sent to the development mail preview.</p><form className="form-grid" onSubmit={submit} noValidate><TextInput label="Full name" value={name} onChange={setName} error={error.includes('name') ? error : undefined} required /><TextInput label="Email address" type="email" value={email} onChange={setEmail} error={error.includes('email') || error.includes('Email') ? error : undefined} required /><TextInput label="Phone number" value={phone} onChange={setPhone} error={error.includes('Phone') ? error : undefined} required /><div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : customer ? 'Save customer' : 'Add customer'}</button></div></form>{error && <p className="field-error" role="alert">{error}</p>}</Modal>
}

function CustomerDetails({ user, zoneId, onClose }: { user: UserRecord; zoneId: string; onClose: () => void }) {
  const { data: meters, loading } = useApiList<Meter>('meters', { ownerId: user.id, zoneId })
  return <Modal title="Customer and meters" onClose={onClose}><div className="detail-grid"><Detail label="Customer" value={user.name} /><Detail label="Email" value={user.email} /><Detail label="Phone" value={user.phone} /><Detail label="Meters" value={meters.length} /></div><div className="settings-block"><h3>Assigned meters</h3>{loading ? <Loader /> : meters.length ? meters.map((meter) => <div className="meter-list-item" key={meter.id}><strong>{meter.id}</strong><span>{meter.status}</span></div>) : <p>No meters are assigned.</p>}</div></Modal>
}

export function ReportsPage() {
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? '__no_zone__'
  const [meterId, setMeterId] = useState('')
  const [startDate, setStartDate] = useState(dateDaysAgo(30))
  const [endDate, setEndDate] = useState(dateToday())
  const [range, setRange] = useState<'Day' | 'Week' | 'Month' | 'Year'>('Week')
  const { data: meters } = useApiList<Meter>('meters', { zoneId, _sort: 'id' })
  const selectedMeter = meterId || meters[0]?.id || '__no_meter__'
  const query = { meterId: selectedMeter, 'date:gte': startDate, 'date:lte': endDate, _sort: 'date' }
  const { data: readings } = useApiList<Reading>('readings', query)
  const { data: hourly } = useApiList<HourlyReading>('hourlyReadings', { meterId: selectedMeter, 'timestamp:gte': `${startDate}T00:00:00.000Z`, 'timestamp:lte': `${endDate}T23:59:59.999Z` })
  const chart = buildConsumptionSeries(readings, hourly, 'zone', zoneId, range, startDate, endDate)
  const columns: TableColumn<Reading>[] = [{ key: 'date', title: 'Date', sortable: true }, { key: 'reading', title: 'Reading', render: (row) => `${row.reading.toLocaleString('en-IN')} kWh` }, { key: 'difference', title: 'Consumption', render: (row) => `${row.difference.toFixed(1)} kWh` }, { key: 'notes', title: 'Notes' }]
  const exportPdf = () => printHtmlAsPdf('Zone consumption report', columns.map((column) => column.title), readings.map((row) => [row.date, row.reading, row.difference, row.notes]))
  return <><PageHeader title="Reports & analytics" subtitle="Generate a meter report from your zone’s reading data." action={<><button className="button button-secondary" onClick={() => downloadCsv('zone-consumption-report.csv', columns.map((column) => column.title), readings.map((row) => [row.date, row.reading, row.difference, row.notes]))}>Export CSV</button><button className="button button-primary" onClick={exportPdf}>Generate PDF</button></>} /><section className="content-card"><div className="form-grid"><SelectInput label="Meter" value={selectedMeter} onChange={setMeterId} options={meters.map((meter) => ({ label: `${meter.id} · ${meter.ownerName}`, value: meter.id }))} /><label className="field">From<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label className="field">To<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label><SelectInput label="Chart range" value={range} onChange={(value) => setRange(value as typeof range)} options={['Day', 'Week', 'Month', 'Year'].map((value) => ({ label: value, value }))} /></div></section><ChartCard title="Consumption trend" data={chart} range={range} onRangeChange={(value) => setRange(value as typeof range)} valueLabel="kWh" /><div className="section-heading"><div><h2>Summary by day</h2><p>{readings.length} readings in the selected period.</p></div></div><DataTable<Reading> resource="readings" columns={columns} baseQuery={{ meterId: selectedMeter, 'date:gte': startDate, 'date:lte': endDate }} searchField="date" searchLabel="Search date" sortField="date" exportCsv exportFilename="zone-readings.csv" /></>
}

export function AlertsPage() {
  const { user } = useAuth()
  const actor = { id: user?.id ?? '', name: user?.name ?? '' }
  const zoneId = user?.zoneId ?? '__no_zone__'
  const [severity, setSeverity] = useState('')
  const [status, setStatus] = useState('')
  const [toast, setToast] = useState('')
  const columns: TableColumn<AlertRecord>[] = [{ key: 'title', title: 'Alert', sortable: true }, { key: 'meterId', title: 'Meter ID' }, { key: 'severity', title: 'Severity', render: (row) => <StatusBadge status={row.severity} /> }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }, { key: 'createdAt', title: 'Created', sortable: true, render: (row) => moneyDate(row.createdAt) }]
  const filters = { zoneId, ...(severity ? { severity } : {}), ...(status ? { status } : {}) }
  return <><PageHeader title="Zone alerts" subtitle="Review and resolve alerts from your assigned zone." action={<div className="filter-pair"><label className="filter-control"><span>Severity</span><select value={severity} onChange={(event) => setSeverity(event.target.value)}><option value="">All</option><option>Critical</option><option>Warning</option></select></label><label className="filter-control"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All</option><option>Open</option><option>Resolved</option></select></label></div>} /><DataTable<AlertRecord> resource="alerts" columns={columns} baseQuery={filters} searchField="title" searchLabel="Search alerts" sortField="-createdAt" rowAction={(alert) => alert.status === 'Open' ? <button className="button button-secondary button-small" onClick={() => void updateRecord<AlertRecord>('alerts', alert.id, { status: 'Resolved' }).then(() => writeAudit(actor, `Resolved alert ${alert.id}`, 'Alert')).then(() => setToast('Alert marked resolved.'))}>Resolve</button> : <span className="data-note">Resolved</span>} />{toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}</>
}

export function SettingsPage() {
  const { user } = useAuth()
  const zoneId = user?.zoneId ?? '__no_zone__'
  const { data: settings, loading, error: loadError } = useApiRecord<ZoneSettings>('zoneSettings', `settings-${zoneId}`)
  const [high, setHigh] = useState('')
  const [low, setLow] = useState('')
  const [frequency, setFrequency] = useState('')
  const [inactiveDays, setInactiveDays] = useState('')
  const [email, setEmail] = useState<boolean | null>(null)
  const [sms, setSms] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(false)
  if (loading) return <Loader />
  if (loadError || !settings) return <EmptyState title="Zone settings unavailable" message={loadError || 'Settings are unavailable.'} />
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = [Number(high || settings.highConsumption), Number(low || settings.lowConsumption), Number(frequency || settings.abnormalFrequencyHours), Number(inactiveDays || settings.inactiveMeterDays)]
    if (values.some((value) => !Number.isFinite(value) || value <= 0) || values[0] <= values[1]) { setError('Enter positive values, and keep high consumption above low consumption.'); return }
    setSaving(true); setError('')
    try { await updateRecord<ZoneSettings>('zoneSettings', settings.id, { highConsumption: values[0], lowConsumption: values[1], abnormalFrequencyHours: values[2], inactiveMeterDays: values[3], emailEnabled: email ?? settings.emailEnabled, smsEnabled: sms ?? settings.smsEnabled }); await setToast(true) }
    catch { setError('Could not save zone settings.') }
    finally { setSaving(false) }
  }
  return <><PageHeader title="Zone settings" subtitle="Alert thresholds and notification channels for your zone." /><div className="content-card"><form className="form-grid" onSubmit={submit} noValidate><div className="form-span"><h2>Alert thresholds</h2></div><TextInput label="High consumption (kWh)" type="number" value={high || String(settings.highConsumption)} onChange={setHigh} /><TextInput label="Low consumption (kWh)" type="number" value={low || String(settings.lowConsumption)} onChange={setLow} /><TextInput label="Abnormal reading frequency (hours)" type="number" value={frequency || String(settings.abnormalFrequencyHours)} onChange={setFrequency} /><TextInput label="Inactive meter duration (days)" type="number" value={inactiveDays || String(settings.inactiveMeterDays)} onChange={setInactiveDays} /><div className="form-span settings-block"><h3>Notification channels</h3><Toggle label="Email notifications" checked={email ?? settings.emailEnabled} onChange={setEmail} /><Toggle label="SMS notifications" checked={sms ?? settings.smsEnabled} onChange={setSms} /></div><div className="form-actions"><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button></div></form>{error && <p className="field-error" role="alert">{error}</p>}</div>{toast && <Toast onClose={() => setToast(false)}>Zone settings were saved.</Toast>}</>
}

function Detail({ label, value }: { label: string; value: string | number | ReactNode }) { return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div> }
