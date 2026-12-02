import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { useApiList, useApiRecord, useCount } from '../../../shared/components/useApi'
import { ChartCard, ConfirmDialog, EmptyState, Loader, Modal, PageHeader, RowActionMenu, SelectInput, StatCard, StatusBadge, Tabs, TextInput, Toast, Toggle } from '../../../shared/components/ui'
import { useAuth } from '../../../shared/auth/AuthContext'
import { createAccount, ensureEmailAvailable, setUserStatus } from '../../../shared/services/accounts'
import { downloadCsv } from '../../../shared/utils/csv'
import { printHtmlAsPdf } from '../../../shared/utils/pdf'
import { createRecord, newId, updateRecord, writeAudit } from '../../../services/mutations'
import { getList } from '../../../services/dataService'
import type { AlertRecord, AuditLog, ConsumptionPoint, EnterpriseSettings, Meter, Reading, UserRecord, Zone } from '../types'

const zoneOptions = [{ label: 'All zones', value: '' }, { label: 'Mangalore', value: 'zone-mangalore' }, { label: 'Udupi', value: 'zone-udupi' }, { label: 'Surathkal', value: 'zone-surathkal' }, { label: 'Mulki', value: 'zone-mulki' }]

export function DashboardPage() {
  const { data: zoneRows } = useApiList<Zone>('zones')
  const { data: meterRows } = useApiList<Meter>('meters')
  const { data: userRows } = useApiList<UserRecord>('users')
  const { data: readingRows } = useApiList<Reading>('readings')
  const zones = zoneRows.length
  const meters = meterRows.length
  const critical = useCount('alerts', { severity: 'Critical', status: 'Open' })
  const { data: alerts } = useApiList<AlertRecord>('alerts', { severity: 'Critical', _sort: '-createdAt' })
  const lastReadingDate = readingRows.map((reading) => reading.date).sort().at(-1) ?? ''
  const chart: ConsumptionPoint[] = zoneRows.map((zone) => {
    const zoneMeterIds = new Set(meterRows.filter((meter) => meter.zoneId === zone.id).map((meter) => meter.id))
    const value = readingRows.filter((reading) => zoneMeterIds.has(reading.meterId) && reading.date.startsWith(lastReadingDate.slice(0, 7))).reduce((sum, reading) => sum + reading.difference, 0)
    return { id: `zone-${zone.id}-${lastReadingDate.slice(0, 7)}`, scope: 'enterprise', scopeId: 'all', range: 'month', period: zone.name, zoneName: zone.name, value: Number(value.toFixed(2)) }
  })
  return <>
    <PageHeader title="Enterprise overview" subtitle="A clear view across every service zone." />
    <div className="stat-grid three-cards"><StatCard label="Total zones" value={zones.toLocaleString()} hint="Service areas" /><StatCard label="Total meters" value={meters.toLocaleString()} hint="Across all zones" tone="green" /><StatCard label="Critical alerts" value={critical.toLocaleString()} hint="Open across the organisation" tone="amber" /></div>
    <div className="dashboard-grid"><ChartCard title="Average consumption by zone" data={chart} valueLabel="kWh" kind="bar" /><section className="surface-card quick-card"><div className="chart-head"><div><h2>Recent critical alerts</h2><p>Needs attention across the organisation.</p></div><Link className="text-button" to="/enterprise/alerts">View all</Link></div><div className="alert-list">{alerts.slice(0, 4).map((alert) => <div className="alert-list-row" key={alert.id}><span className="alert-mark">!</span><span><strong>{alert.title}</strong><small>{alert.zoneName} · {new Date(alert.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></span><StatusBadge status={alert.severity} /></div>)}</div></section></div>
    <EnterpriseZoneMap zones={zoneRows} meters={meterRows} users={userRows} readings={readingRows} alerts={alerts} />
  </>
}

type MapsWindow = Window & { google?: { maps: any } }
function EnterpriseZoneMap({ zones, meters, users, readings, alerts }: { zones: Zone[]; meters: Meter[]; users: UserRecord[]; readings: Reading[]; alerts: AlertRecord[] }) {
  const container = useRef<HTMLDivElement>(null)
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined
  const [mapError, setMapError] = useState('')
  useEffect(() => {
    if (!container.current || !zones.length) return
    if (!key) { setMapError('Set VITE_GOOGLE_MAPS_API_KEY to display the interactive Google map.'); return }
    const renderMap = () => {
      const maps = (window as MapsWindow).google?.maps
      if (!maps || !container.current) return
      const map = new maps.Map(container.current, { center: { lat: 12.9, lng: 74.85 }, zoom: 9, mapTypeControl: false, streetViewControl: false })
      const info = new maps.InfoWindow()
      zones.forEach((zone) => {
        if (!Number.isFinite(zone.latitude) || !Number.isFinite(zone.longitude)) return
        const zoneMeters = meters.filter((meter) => meter.zoneId === zone.id)
        const meterIds = new Set(zoneMeters.map((meter) => meter.id))
        const latestMonth = readings.filter((reading) => meterIds.has(reading.meterId)).reduce((month, reading) => reading.date > month ? reading.date : month, '')
        const usage = readings.filter((reading) => meterIds.has(reading.meterId) && reading.date.startsWith(latestMonth.slice(0, 7))).reduce((sum, reading) => sum + reading.difference, 0)
        const zoneAlerts = alerts.filter((alert) => alert.zoneId === zone.id && alert.status === 'Open').length
        const marker = new maps.Marker({ map, position: { lat: zone.latitude, lng: zone.longitude }, title: zone.name, icon: 'https://maps.google.com/mapfiles/ms/icons/red-dot.png' })
        marker.addListener('click', () => { const userCount = users.filter((account) => account.zoneId === zone.id && account.role === 'end-user').length; info.setContent(`<strong>${zone.name}</strong><br>Users: ${userCount}<br>Latest month consumption: ${usage.toFixed(1)} kWh<br>Critical alerts: ${zoneAlerts}`); info.open(map, marker) })
      })
    }
    const w = window as MapsWindow
    if (w.google?.maps) { renderMap(); return }
    const existing = document.querySelector<HTMLScriptElement>('script[data-mdms-google-maps]')
    if (existing) { existing.addEventListener('load', renderMap, { once: true }); return }
    const script = document.createElement('script')
    script.dataset.mdmsGoogleMaps = 'true'
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}`
    script.async = true
    script.onload = renderMap
    script.onerror = () => setMapError('Google Maps could not load. Check the API key and network access.')
    document.head.appendChild(script)
  }, [key, zones, meters, users, readings, alerts])
  return <section className="content-card"><div className="chart-head"><div><h2>Service zones</h2><p>Click a marker to inspect its latest activity.</p></div></div>{mapError ? <div className="empty-state"><h3>Map setup required</h3><p>{mapError}</p></div> : <div ref={container} style={{ height: 360, borderRadius: 14 }} aria-label="Google map of service zones" />}</section>
}
export function ZonesPage() {
  const { user } = useAuth()
  const actor = { id: user?.id ?? '', name: user?.name ?? '' }
  const [editingZone, setEditingZone] = useState<Zone | null>(null)
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState<Zone | null>(null)
  const [toast, setToast] = useState('')
  const navigate = useNavigate()
  const columns: TableColumn<Zone>[] = [
    { key: 'id', title: 'Zone ID', sortable: true },
    { key: 'name', title: 'Zone name', sortable: true, render: (zone) => <strong>{zone.name}</strong> },
    { key: 'adminName', title: 'Assigned admin' }, { key: 'meterCount', title: 'Meters' },
    { key: 'status', title: 'Status', render: (zone) => <StatusBadge status={zone.status} /> },
  ]
  const saveStatus = async () => {
    if (!pending) return
    const status = pending.status === 'Active' ? 'Deactivated' : 'Active'
    await updateRecord<Zone>('zones', pending.id, { status })
    if (status === 'Deactivated') {
      const users = await getList<UserRecord>('users', { zoneId: pending.id })
      const meters = await getList<Meter>('meters', { zoneId: pending.id })
      for (const account of users) if (account.status === 'Active') await setUserStatus(account, 'Deactivated', actor)
      for (const meter of meters) if (meter.status === 'Active') await updateRecord<Meter>('meters', meter.id, { status: 'Deactivated' })
    }
    await writeAudit(actor, `${status} zone ${pending.name}`, 'Zone')
    setToast(`Zone ${pending.name} ${status.toLowerCase()}.`)
    setPending(null)
  }
  return <>
    <PageHeader title="Zone management" subtitle="Create and manage service areas." action={<button className="button button-primary" onClick={() => setAdding(true)}>+ Add zone</button>} />
    <DataTable<Zone> resource="zones" columns={columns} searchField="name" searchLabel="Search zones" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="name" exportCsv exportFilename="zones.csv" rowAction={(zone) => <RowActionMenu actions={[
      { label: 'View details', onClick: () => navigate(`/enterprise/zones/${zone.id}`) },
      { label: 'Edit zone', onClick: () => setEditingZone(zone) },
      { label: zone.status === 'Active' ? 'Deactivate zone' : 'Activate zone', onClick: () => setPending(zone) },
    ]} />} />
    {(adding || editingZone) && <ZoneFormModal zone={editingZone ?? undefined} actor={actor} onClose={() => { setAdding(false); setEditingZone(null) }} onSaved={(message) => { setToast(message); setAdding(false); setEditingZone(null) }} />}
    {pending && <ConfirmDialog title={pending.status === 'Active' ? 'Deactivate zone?' : 'Activate zone?'} message={pending.status === 'Active' ? `Deactivate ${pending.name} and its active users and meters?` : `Activate ${pending.name}?`} onCancel={() => setPending(null)} onConfirm={() => void saveStatus()} />}
    {toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}
  </>
}

function ZoneFormModal({ zone, actor, onClose, onSaved }: { zone?: Zone; actor: { id: string; name: string }; onClose: () => void; onSaved: (message: string) => void }) {
  const { data: admins } = useApiList<UserRecord>('users', { role: 'zone-admin', _sort: 'name' })
  const [name, setName] = useState(zone?.name ?? '')
  const [adminId, setAdminId] = useState(zone?.adminId ?? '')
  const [location, setLocation] = useState(zone?.location ?? '')
  const [pincode, setPincode] = useState(zone?.pincode ?? '')
  const [description, setDescription] = useState(zone?.description ?? '')
  const [latitude, setLatitude] = useState(String(zone?.latitude ?? ''))
  const [longitude, setLongitude] = useState(String(zone?.longitude ?? ''))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim() || !adminId || !location.trim() || !/^\d{6}$/.test(pincode) || !description.trim() || !Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) { setError('Complete each field, enter a valid pincode and map coordinates.'); return }
    const admin = admins.find((item) => item.id === adminId)
    if (!admin) { setError('Select an active zone administrator.'); return }
    setSaving(true); setError('')
    try {
      const values = { name: name.trim(), adminId, adminName: admin.name, location: location.trim(), pincode, description: description.trim(), latitude: Number(latitude), longitude: Number(longitude) }
      if (zone) {
        if (zone.adminId !== adminId) {
          const oldAdmin = await getList<UserRecord>('users', { id: zone.adminId })
          if (oldAdmin[0]?.zoneId === zone.id) await updateRecord<UserRecord>('users', zone.adminId, { zoneId: null })
        }
        await updateRecord<UserRecord>('users', adminId, { zoneId: zone.id })
        await updateRecord<Zone>('zones', zone.id, values)
        await writeAudit(actor, `Updated zone ${zone.name}`, 'Zone')
      } else {
        const record: Zone = { id: newId('zone'), ...values, status: 'Active', meterCount: 0 }
        await createRecord('zones', record)
        await updateRecord<UserRecord>('users', adminId, { zoneId: record.id })
        await writeAudit(actor, `Created zone ${record.name}`, 'Zone')
      }
      onSaved(zone ? 'Zone changes saved.' : 'Zone created.')
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save this zone.') }
    finally { setSaving(false) }
  }
  return <Modal title={zone ? 'Edit zone' : 'Add zone'} onClose={onClose}>
    <form className="form-grid" onSubmit={submit} noValidate>
      <TextInput label="Zone name" value={name} onChange={setName} placeholder="e.g. Mangalore" />
      <SelectInput label="Assigned admin" value={adminId} onChange={setAdminId} options={[{ label: 'Select admin', value: '' }, ...admins.filter((admin) => admin.status === 'Active').map((admin) => ({ label: admin.name, value: admin.id }))]} />
      <TextInput label="Location" value={location} onChange={setLocation} placeholder="District or city" />
      <TextInput label="Pincode" value={pincode} onChange={setPincode} placeholder="6-digit pincode" />
      <TextInput label="Latitude" type="number" value={latitude} onChange={setLatitude} placeholder="12.9141" />
      <TextInput label="Longitude" type="number" value={longitude} onChange={setLongitude} placeholder="74.8560" />
      <label className="field form-span">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label>
      {error && <p className="field-error form-span">{error}</p>}
      <div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save zone'}</button></div>
    </form>
  </Modal>
}
export function ZoneDetailPage() {
  const { zoneId = '' } = useParams()
  const { data: zone, loading, error } = useApiRecord<Zone>('zones', zoneId)
  const [tab, setTab] = useState('Meters')
  if (loading) return <Loader />
  if (error || !zone) return <EmptyState title="Zone not found" />
  const meterColumns: TableColumn<Meter>[] = [{ key: 'id', title: 'Meter ID', sortable: true }, { key: 'ownerName', title: 'Owner' }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }, { key: 'lastReading', title: 'Last reading', render: (row) => `${row.lastReading.toLocaleString('en-IN')} kWh` }]
  const userColumns: TableColumn<UserRecord>[] = [{ key: 'id', title: 'Customer ID' }, { key: 'name', title: 'Name' }, { key: 'email', title: 'Email' }, { key: 'meterCount', title: 'Meters' }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }]
  return <><PageHeader title={zone.name} subtitle={`${zone.location} · ${zone.pincode}`} action={<Link className="button button-secondary" to="/enterprise/zones">← All zones</Link>} /><div className="stat-grid three-cards"><StatCard label="Assigned admin" value={zone.adminName ?? '—'} hint="Zone administrator" /><StatCard label="Total meters" value={String(zone.meterCount ?? 0)} hint="Devices in this zone" tone="green" /><StatCard label="Status" value={zone.status} hint={zone.description} tone="violet" /></div><div className="section-heading"><h2>Zone directory</h2></div><section className="content-card"><Tabs items={['Meters', 'Users']} active={tab} onChange={setTab} />{tab === 'Meters' ? <DataTable<Meter> resource="meters" columns={meterColumns} baseQuery={{ zoneId: zone.id }} searchField="id" searchLabel="Search meter ID" sortField="id" /> : <DataTable<UserRecord> resource="users" columns={userColumns} baseQuery={{ zoneId: zone.id, role: 'end-user' }} searchField="name" searchLabel="Search customers" sortField="name" />}</section></>
}

export function MetersPage() {
  const { user } = useAuth()
  const actor = { id: user?.id ?? '', name: user?.name ?? '' }
  const [zoneId, setZoneId] = useState('')
  const [selectedMeter, setSelectedMeter] = useState<Meter | null>(null)
  const [editingMeter, setEditingMeter] = useState<Meter | null>(null)
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState<Meter | null>(null)
  const [toast, setToast] = useState('')
  const { data: meters } = useApiList<Meter>('meters')
  const { data: readings } = useApiList<Reading>('readings')
  const { data: zones } = useApiList<Zone>('zones')
  const latestDate = readings.map((reading) => reading.date).sort().at(-1) ?? ''
  const zoneChart: ConsumptionPoint[] = zones.map((zone) => {
    const ids = new Set(meters.filter((meter) => meter.zoneId === zone.id).map((meter) => meter.id))
    const value = readings.filter((reading) => ids.has(reading.meterId) && reading.date.startsWith(latestDate.slice(0, 7))).reduce((sum, reading) => sum + reading.difference, 0)
    return { id: `meter-zone-${zone.id}`, scope: 'enterprise', scopeId: 'all', range: 'month', period: zone.name, zoneName: zone.name, value }
  })
  const columns: TableColumn<Meter>[] = [{ key: 'id', title: 'Meter ID', sortable: true }, { key: 'ownerName', title: 'Owner' }, { key: 'zoneName', title: 'Zone', sortable: true }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }, { key: 'lastReading', title: 'Last reading', render: (row) => `${row.lastReading.toLocaleString('en-IN')} kWh` }]
  const filters = zoneId ? { zoneId } : {}
  const saveStatus = async () => {
    if (!pending) return
    const status = pending.status === 'Active' ? 'Deactivated' : 'Active'
    await updateRecord<Meter>('meters', pending.id, { status })
    await writeAudit(actor, `${status === 'Active' ? 'Activated' : 'Deactivated'} meter ${pending.id}`, 'Meter')
    setPending(null); setToast(`Meter ${pending.id} status saved.`)
  }
  return <><PageHeader title="Meter management" subtitle="Manage meters across all service zones." action={<button className="button button-primary" onClick={() => setAdding(true)}>+ Add meter</button>} /><ChartCard title="Average consumption by zone" data={zoneChart} valueLabel="kWh" kind="bar" /><div className="section-heading"><div><h2>All meters</h2><p>Search and filter meters from every service area.</p></div><label className="filter-control"><span>Zone</span><select value={zoneId} onChange={(event) => setZoneId(event.target.value)}>{zoneOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label></div><DataTable<Meter> resource="meters" columns={columns} baseQuery={filters} searchField="id" searchLabel="Search meter ID" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="id" exportCsv exportFilename="enterprise-meters.csv" rowAction={(meter) => <RowActionMenu actions={[{ label: 'View details', onClick: () => setSelectedMeter(meter) }, { label: 'Edit meter', onClick: () => setEditingMeter(meter) }, { label: meter.status === 'Active' ? 'Deactivate meter' : 'Activate meter', onClick: () => setPending(meter) }]} />} />{(adding || editingMeter) && <EnterpriseMeterModal meter={editingMeter ?? undefined} actor={actor} onClose={() => { setAdding(false); setEditingMeter(null) }} onSaved={(message) => { setToast(message); setAdding(false); setEditingMeter(null) }} />}{selectedMeter && <Modal title="Meter details" onClose={() => setSelectedMeter(null)}><div className="detail-grid"><Detail label="Meter ID" value={selectedMeter.id} /><Detail label="Owner" value={selectedMeter.ownerName} /><Detail label="Zone" value={selectedMeter.zoneName ?? '—'} /><Detail label="Status" value={<StatusBadge status={selectedMeter.status} />} /><Detail label="Last reading" value={`${selectedMeter.lastReading.toLocaleString('en-IN')} kWh`} /><Detail label="Tariff" value={selectedMeter.tariffCategory} /></div></Modal>}{pending && <ConfirmDialog title={pending.status === 'Active' ? 'Deactivate meter?' : 'Activate meter?'} message={`${pending.status === 'Active' ? 'Deactivate' : 'Activate'} ${pending.id}?`} onCancel={() => setPending(null)} onConfirm={() => void saveStatus()} />}{toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}</>
}

function EnterpriseMeterModal({ meter, actor, onClose, onSaved }: { meter?: Meter; actor: { id: string; name: string }; onClose: () => void; onSaved: (message: string) => void }) {
  const { data: zones } = useApiList<Zone>('zones', { status: 'Active' })
  const [zoneId, setZoneId] = useState(meter?.zoneId ?? '')
  const [ownerId, setOwnerId] = useState(meter?.ownerId ?? '')
  const [meterId, setMeterId] = useState(meter?.id ?? '')
  const [address, setAddress] = useState(meter?.address ?? '')
  const [tariff, setTariff] = useState(meter?.tariffCategory ?? 'Domestic')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const { data: users } = useApiList<UserRecord>('users', zoneId ? { zoneId, role: 'end-user' } : { role: 'end-user' })
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const zone = zones.find((item) => item.id === zoneId)
    const owner = users.find((item) => item.id === ownerId)
    if (!meterId.trim() || !zone || !owner || !address.trim()) { setError('Provide a meter ID, active zone, active customer and address.'); return }
    setSaving(true); setError('')
    try {
      if (!meter && (await getList<Meter>('meters', { id: meterId.trim() })).length) throw new Error('That meter ID is already in use.')
      const values = { ownerId, ownerName: owner.name, zoneId, zoneName: zone.name, address: address.trim(), tariffCategory: tariff }
      if (meter) {
        await updateRecord<Meter>('meters', meter.id, values)
        await writeAudit(actor, `Edited meter ${meter.id}`, 'Meter')
        onSaved('Meter changes saved.')
      } else {
        await createRecord<Meter>('meters', { id: meterId.trim(), ...values, status: 'Active', lastReading: 0, lastReadingAt: new Date().toISOString(), installedDate: new Date().toISOString().slice(0, 10) })
        await writeAudit(actor, `Created meter ${meterId.trim()}`, 'Meter')
        onSaved('Meter created.')
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save this meter.') }
    finally { setSaving(false) }
  }
  return <Modal title={meter ? 'Edit meter' : 'Add meter'} onClose={onClose}><form className="form-grid" onSubmit={submit} noValidate><label className="field"><span>Meter ID</span><input value={meterId} disabled={Boolean(meter)} onChange={(event) => setMeterId(event.target.value)} /></label><SelectInput label="Zone" value={zoneId} onChange={(value) => { setZoneId(value); setOwnerId('') }} options={[{ label: 'Select zone', value: '' }, ...zones.map((zone) => ({ label: zone.name, value: zone.id }))]} /><SelectInput label="Customer" value={ownerId} onChange={setOwnerId} options={[{ label: 'Select customer', value: '' }, ...users.map((item) => ({ label: item.name, value: item.id }))]} /><TextInput label="Service address" value={address} onChange={setAddress} /><SelectInput label="Tariff category" value={tariff} onChange={setTariff} options={[{ label: 'Domestic', value: 'Domestic' }, { label: 'Commercial', value: 'Commercial' }]} />{error && <p className="field-error form-span">{error}</p>}<div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save meter'}</button></div></form></Modal>
}
export function UsersPage() {
  const { user } = useAuth()
  const actor = { id: user?.id ?? '', name: user?.name ?? '' }
  const [tab, setTab] = useState('Consumers')
  const [year, setYear] = useState(String(new Date().getFullYear()))
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null)
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null)
  const [adding, setAdding] = useState(false)
  const [pendingUser, setPendingUser] = useState<UserRecord | null>(null)
  const [toast, setToast] = useState('')
  const roleQuery = tab === 'Admins' ? { 'role:in': 'enterprise,zone-admin' } : { role: 'end-user' }
  const active = useCount('users', { ...roleQuery, 'createdAt:startsWith': year, status: 'Active' })
  const inactive = useCount('users', { ...roleQuery, 'deactivatedAt:startsWith': year, status: 'Deactivated' })
  const chart: ConsumptionPoint[] = [{ id: 'active', scope: 'enterprise', scopeId: 'all', range: 'year', period: 'Active', value: active }, { id: 'inactive', scope: 'enterprise', scopeId: 'all', range: 'year', period: 'Deactivated', value: inactive }]
  const columns: TableColumn<UserRecord>[] = [
    { key: 'id', title: 'ID', sortable: true }, { key: 'name', title: 'Name', sortable: true },
    { key: 'email', title: 'Email' }, { key: 'role', title: 'Role' },
    { key: 'zoneId', title: 'Zone', render: (row) => row.zoneId?.replace('zone-', '') ?? 'All zones' },
    { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> },
  ]
  return <>
    <PageHeader title="User & role management" subtitle="Create accounts, assign roles and manage access." action={<button className="button button-primary" onClick={() => setAdding(true)}>+ Add user</button>} />
    <div className="enterprise-user-grid">
      <section className="content-card"><div className="chart-head"><div><h2>User status</h2><p>Accounts created and deactivated by year</p></div><select value={year} onChange={(event) => setYear(event.target.value)} aria-label="Account year">{[2026, 2025, 2024, 2023].map((item) => <option key={item}>{item}</option>)}</select></div><ChartCard title="Account status" data={chart} kind="donut" valueLabel="Users" /></section>
      <section className="content-card"><Tabs items={['Admins', 'Consumers']} active={tab} onChange={setTab} /><p className="page-subtitle">{tab === 'Admins' ? 'Enterprise and zone administrator accounts.' : 'Customer accounts across all zones.'}</p>
        <DataTable<UserRecord> resource="users" columns={columns} baseQuery={roleQuery} searchField="name" searchLabel="Search users" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="name" exportCsv exportFilename="users.csv" rowAction={(account) => <RowActionMenu actions={[
          { label: 'View', onClick: () => setSelectedUser(account) },
          { label: 'Edit', onClick: () => setEditingUser(account) },
          { label: account.status === 'Active' ? 'Deactivate' : 'Activate', onClick: () => setPendingUser(account) },
        ]} />} />
      </section>
    </div>
    {(adding || editingUser) && <EnterpriseUserModal user={editingUser ?? undefined} actor={actor} onClose={() => { setAdding(false); setEditingUser(null) }} onSaved={(message) => { setToast(message); setAdding(false); setEditingUser(null) }} />}
    {selectedUser && <Modal title="User details" onClose={() => setSelectedUser(null)}><div className="detail-grid"><Detail label="Name" value={selectedUser.name} /><Detail label="Email" value={selectedUser.email} /><Detail label="Role" value={selectedUser.role} /><Detail label="Zone" value={selectedUser.zoneId?.replace('zone-', '') ?? 'All zones'} /><Detail label="Status" value={<StatusBadge status={selectedUser.status} />} /><Detail label="Created" value={selectedUser.createdAt} /></div></Modal>}
    {pendingUser && <ConfirmDialog title={pendingUser.status === 'Active' ? 'Deactivate user?' : 'Activate user?'} message={`${pendingUser.status === 'Active' ? 'Deactivate' : 'Activate'} ${pendingUser.name}?`} onCancel={() => setPendingUser(null)} onConfirm={() => void setUserStatus(pendingUser, pendingUser.status === 'Active' ? 'Deactivated' : 'Active', actor).then(() => { setPendingUser(null); setToast('User status saved.') })} />}
    {toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}
  </>
}

function EnterpriseUserModal({ user, actor, onClose, onSaved }: { user?: UserRecord; actor: { id: string; name: string }; onClose: () => void; onSaved: (message: string) => void }) {
  const { data: zones } = useApiList<Zone>('zones', { status: 'Active', _sort: 'name' })
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [role, setRole] = useState<UserRecord['role']>(user?.role ?? 'end-user')
  const [zoneId, setZoneId] = useState(user?.zoneId ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!name.trim() || !/^\S+@\S+\.\S+$/.test(email) || !phone.trim() || (role !== 'enterprise' && !zoneId)) { setError('Enter a name, valid email, phone and required zone.'); return }
    setSaving(true); setError('')
    try {
      const normalizedEmail = await ensureEmailAvailable(email, user?.id)
      if (user) {
        const zone = zones.find((item) => item.id === zoneId)
        await updateRecord<UserRecord>('users', user.id, { name: name.trim(), email: normalizedEmail, phone: phone.trim(), role, zoneId: role === 'enterprise' ? null : zoneId || null })
        if (user.role === 'zone-admin' && user.zoneId && (role !== 'zone-admin' || user.zoneId !== zoneId)) {
          const previousZone = await getList<Zone>('zones', { id: user.zoneId })
          if (previousZone[0]?.adminId === user.id) await updateRecord<Zone>('zones', user.zoneId, { adminId: '', adminName: '' })
        }
        if (role === 'zone-admin' && zone) {
          const previousAdmin = await getList<UserRecord>('users', { id: zone.adminId })
          if (zone.adminId && zone.adminId !== user.id && previousAdmin[0]?.zoneId === zone.id) await updateRecord<UserRecord>('users', zone.adminId, { zoneId: null })
          await updateRecord<Zone>('zones', zone.id, { adminId: user.id, adminName: name.trim() })
        }
        await writeAudit(actor, `Updated user ${normalizedEmail}`, 'User')
        onSaved('User changes saved.')
      } else {
        const details = { name: name.trim(), email: normalizedEmail, phone: phone.trim(), role, zoneId: role === 'enterprise' ? null : zoneId || null }
        const created = await createAccount(details, actor)
        if (role === 'zone-admin') {
          const zone = zones.find((item) => item.id === zoneId)
          if (zone) {
            const previousAdmin = await getList<UserRecord>('users', { id: zone.adminId })
            if (zone.adminId && previousAdmin[0]?.zoneId === zone.id) await updateRecord<UserRecord>('users', zone.adminId, { zoneId: null })
            await updateRecord<Zone>('zones', zone.id, { adminId: created.id, adminName: created.name })
          }
        }
        onSaved('User created. Temporary credentials are available in Mail preview.')
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save this user.') }
    finally { setSaving(false) }
  }
  return <Modal title={user ? 'Edit user' : 'Add user'} onClose={onClose}><form className="form-grid" onSubmit={submit} noValidate>
    <TextInput label="Full name" value={name} onChange={setName} /><TextInput label="Email" type="email" value={email} onChange={setEmail} /><TextInput label="Phone" value={phone} onChange={setPhone} />
    <SelectInput label="Role" value={role} onChange={(value) => setRole(value as UserRecord['role'])} options={[{ label: 'End user', value: 'end-user' }, { label: 'Zone admin', value: 'zone-admin' }, { label: 'Enterprise admin', value: 'enterprise' }]} />
    {role !== 'enterprise' && <SelectInput label="Zone" value={zoneId} onChange={setZoneId} options={[{ label: 'Select zone', value: '' }, ...zones.map((zone) => ({ label: zone.name, value: zone.id }))]} />}
    {error && <p className="field-error form-span">{error}</p>}
    <div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save user'}</button></div>
  </form></Modal>
}
export function ReportsPage() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7))
  const { data: meters } = useApiList<Meter>('meters')
  const meterIds = meters.map((meter) => meter.id)
  const query = meterIds.length ? { 'meterId:in': meterIds.join(','), 'date:gte': `${month}-01`, 'date:lte': `${month}-31` } : { meterId: '__no_meters__' }
  const { data: readings } = useApiList<Reading>('readings', query)
  const { data: zones } = useApiList<Zone>('zones')
  const values = zones.map((zone) => {
    const ids = new Set(meters.filter((meter) => meter.zoneId === zone.id).map((meter) => meter.id))
    const value = readings.filter((reading) => ids.has(reading.meterId)).reduce((sum, reading) => sum + reading.difference, 0)
    return { id: `report-${zone.id}`, scope: 'enterprise' as const, scopeId: 'all', range: 'month' as const, period: zone.name, zoneName: zone.name, value: Number(value.toFixed(2)) }
  })
  const total = values.reduce((sum, point) => sum + point.value, 0)
  const selectedMonth = new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
  const exportReport = () => downloadCsv(`enterprise-consumption-${month}.csv`, ['Zone', 'Consumption (kWh)'], values.map((point) => [point.zoneName ?? '', point.value]))
  const printReport = () => printHtmlAsPdf(`Enterprise consumption - ${selectedMonth}`, ['Zone', 'Consumption (kWh)'], values.map((point) => [point.zoneName ?? '', point.value]))
  return <><PageHeader title="Reports & analytics" subtitle="Compare actual meter readings between service zones." action={<div className="row-actions"><label className="filter-control"><span>Month</span><input type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label><button className="button button-secondary" onClick={exportReport}>Export CSV</button><button className="button button-primary" onClick={printReport}>Print / save PDF</button></div>} /><div className="stat-grid"><StatCard label="Reported consumption" value={`${total.toLocaleString('en-IN')} kWh`} hint={selectedMonth} /><StatCard label="Zones in report" value={String(values.length)} hint="Service areas" /></div><ChartCard title={`Consumption by zone · ${selectedMonth}`} data={values} kind="bar" valueLabel="kWh" /><div className="section-heading"><h2>Zone summary</h2></div><div className="content-card"><div className="table-scroll"><table><thead><tr><th>Zone</th><th>Consumption</th></tr></thead><tbody>{values.map((point) => <tr key={point.id}><td>{point.zoneName}</td><td>{point.value.toLocaleString('en-IN')} kWh</td></tr>)}</tbody></table></div></div></>
}
export function AlertsPage() {
  const { user } = useAuth()
  const actor = { id: user?.id ?? '', name: user?.name ?? '' }
  const [status, setStatus] = useState('')
  const [toast, setToast] = useState('')
  const columns: TableColumn<AlertRecord>[] = [{ key: 'title', title: 'Alert', sortable: true }, { key: 'zoneName', title: 'Zone', sortable: true }, { key: 'meterId', title: 'Meter' }, { key: 'severity', title: 'Severity', render: (row) => <StatusBadge status={row.severity} /> }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }, { key: 'createdAt', title: 'Created', render: (row) => new Date(row.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }]
  const baseQuery = status ? { status } : {}
  return <><PageHeader title="Enterprise alerts" subtitle="Critical and warning alerts across all service areas." action={<label className="filter-control"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option>Open</option><option>Resolved</option></select></label>} /><DataTable<AlertRecord> resource="alerts" columns={columns} baseQuery={baseQuery} searchField="title" searchLabel="Search alerts" filterField="severity" filterOptions={['Critical', 'Warning']} sortField="-createdAt" rowAction={(alert) => alert.status === 'Open' ? <button className="button button-secondary button-small" onClick={() => void updateRecord<AlertRecord>('alerts', alert.id, { status: 'Resolved' }).then(() => writeAudit(actor, `Resolved alert ${alert.id}`, 'Alert')).then(() => setToast('Alert marked resolved.'))}>Resolve</button> : <span className="data-note">Resolved</span>} />{toast && <Toast onClose={() => setToast('')}>{toast}</Toast>}</>
}

export function AuditLogsPage() {
  const [date, setDate] = useState(`${new Date().getFullYear()}-01-01`)
  const { data: logs } = useApiList<AuditLog>('auditLogs', { 'timestamp:gte': `${date}T00:00:00.000Z`, _sort: '-timestamp' })
  const columns: TableColumn<AuditLog>[] = [{ key: 'id', title: 'Log ID', sortable: true }, { key: 'timestamp', title: 'Timestamp', sortable: true, render: (row) => new Date(row.timestamp).toLocaleString('en-IN') }, { key: 'userName', title: 'User', sortable: true }, { key: 'action', title: 'Action' }, { key: 'resource', title: 'Resource' }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }]
  const printLogs = () => printHtmlAsPdf('MDMS audit logs', ['Timestamp', 'User', 'Action', 'Resource', 'Status'], logs.map((log) => [new Date(log.timestamp).toLocaleString('en-IN'), log.userName, log.action, log.resource, log.status]))
  return <><PageHeader title="Audit logs" subtitle="Review and export recorded activity across the organisation." action={<button className="button button-primary" onClick={printLogs}>Print / save PDF</button>} /><div className="section-heading"><div><h2>Activity history</h2><p>Search by user, filter by result and choose a date range.</p></div><label className="field date-filter">From date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label></div><DataTable<AuditLog> resource="auditLogs" columns={columns} baseQuery={{ 'timestamp:gte': `${date}T00:00:00.000Z` }} searchField="userName" searchLabel="Search user" filterField="status" filterOptions={['Success', 'Failed']} sortField="-timestamp" exportCsv exportFilename="mdms-audit-logs.csv" /></>
}

export function SettingsPage() {
  const { user } = useAuth()
  const actor = { id: user?.id ?? '', name: user?.name ?? '' }
  const { data, loading, error: loadError } = useApiRecord<EnterpriseSettings>('enterpriseSettings', 'enterprise-default')
  const [retention, setRetention] = useState('')
  const [audit, setAudit] = useState('')
  const [email, setEmail] = useState<boolean | null>(null)
  const [sms, setSms] = useState<boolean | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(false)
  if (loading) return <Loader />
  if (loadError || !data) return <EmptyState title="Settings unavailable" message={loadError || 'Enterprise settings are unavailable.'} />
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const dataRetentionYears = Number(retention || data.dataRetentionYears)
    const auditRetentionYears = Number(audit || data.auditRetentionYears)
    if (!Number.isFinite(dataRetentionYears) || !Number.isFinite(auditRetentionYears) || dataRetentionYears < 1 || auditRetentionYears < 1) { setError('Retention periods must be positive numbers.'); return }
    setSaving(true); setError('')
    try {
      await updateRecord<EnterpriseSettings>('enterpriseSettings', data.id, { dataRetentionYears, auditRetentionYears, emailEnabled: email ?? data.emailEnabled, smsEnabled: sms ?? data.smsEnabled })
      await writeAudit(actor, 'Updated enterprise settings', 'Settings')
      setToast(true)
    } catch { setError('Could not save enterprise settings.') }
    finally { setSaving(false) }
  }
  return <><PageHeader title="Settings & configuration" subtitle="Organisation-wide data retention and notification defaults." /><div className="content-card"><form className="form-grid" onSubmit={submit} noValidate><div className="form-span"><h2>Data policies</h2></div><TextInput label="Data retention (years)" type="number" value={retention || String(data.dataRetentionYears)} onChange={setRetention} /><TextInput label="Audit-log retention (years)" type="number" value={audit || String(data.auditRetentionYears)} onChange={setAudit} /><div className="form-span settings-block"><h3>Default notification channels</h3><Toggle label="Email notifications" checked={email ?? data.emailEnabled} onChange={setEmail} /><Toggle label="SMS notifications" checked={sms ?? data.smsEnabled} onChange={setSms} /></div><div className="form-actions"><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button></div>{error && <p className="field-error form-span">{error}</p>}</form></div>{toast && <Toast onClose={() => setToast(false)}>Enterprise settings saved.</Toast>}</>
}
function Detail({ label, value }: { label: string; value: string | ReactNode }) {
  return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div>
}
