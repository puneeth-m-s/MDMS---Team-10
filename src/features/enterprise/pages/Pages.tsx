// import { useState, type FormEvent, type ReactNode,useCallback } from 'react'
import { useState, useEffect, type FormEvent, type ReactNode, useCallback } from 'react'
import { getUserStatus } from '../../../services/statsApi'
// import { Link, useNavigate, useParams } from 'react-router-dom'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { useApiList, useApiRecord, useCount } from '../../../shared/components/useApi'
import type { AlertRecord, AuditLog, ConsumptionPoint, EnterpriseSettings, Meter, UserRecord, Zone } from '../types'
import { ChartCard, ConfirmDialog, EmptyState, Loader, Modal, PageHeader, RowActionMenu, StatCard, StatusBadge, Tabs, TextInput, Toast, Toggle } from '../../../shared/components/ui'
import { createZone, setZoneActive, updateZone } from '../../../services/zoneApi'
import { ApiError, setMeterActive } from '../../../services/meterApi'
import { setUserActive } from '../../../services/userApi'
import { MeterFormModal } from '../../../shared/components/MeterFormModal'
import { UserFormModal } from '../../../shared/components/UserFormModal'
import { saveEnterpriseSettings } from '../../../services/settingsApi'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import type { Query } from '../../../services/dataService'
import { fetchAll } from '../../../services/fetchAll'
import { downloadFile, toCsv } from '../../../shared/utils/csv'
// import { useZoneComparison } from '../../../shared/components/useConsumptionSeries'
import { useZoneComparison, useZoneReport } from '../../../shared/components/useConsumptionSeries'
// const zoneOptions = [{ label: 'All zones', value: '' }, { label: 'Mangalore', value: 'zone-mangalore' }, { label: 'Udupi', value: 'zone-udupi' }, { label: 'Surathkal', value: 'zone-surathkal' }, { label: 'Mulki', value: 'zone-mulki' }]
import { ZoneMap } from '../../../shared/components/ZoneMap'
import { ZoneHeatmap } from '../../../shared/components/ZoneHeatmap'


export function DashboardPage() {
  const zones = useCount('zones')
  const meters = useCount('meters')
  const critical = useCount('alerts', { severity: 'Critical', status: 'Open' })
  // const { data: chart } = useApiList<ConsumptionPoint>('chartSeries', { scope: 'enterprise', scopeId: 'all', range: 'current' })
  const { points: chart } = useZoneComparison()
  const { data: alerts } = useApiList<AlertRecord>('alerts', { severity: 'Critical', _sort: '-createdAt' })
  return <><PageHeader title="Enterprise overview" subtitle="A clear view across every service zone." /><div className="stat-grid three-cards"><StatCard label="Total zones" value={zones.toLocaleString()} hint="Active service areas" /><StatCard label="Total meters" value={meters.toLocaleString()} hint="Across all zones" tone="green" /><StatCard label="Critical alerts" value={critical.toLocaleString()} hint="Open across all zones" tone="amber" /></div><div className="dashboard-grid"><ChartCard title="Average consumption by zone" data={chart} valueLabel="kWh" kind="bar" showPrevious /><section className="surface-card quick-card"><div className="chart-head"><div><h2>Recent critical alerts</h2><p>Needs attention across the organisation.</p></div><Link className="text-button" to="/enterprise/alerts">View all</Link></div><div className="alert-list">{alerts.slice(0, 4).map((alert) => <div className="alert-list-row" key={alert.id}><span className="alert-mark">!</span><span><strong>{alert.title}</strong><small>{alert.zoneName} · {new Date(alert.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></span><StatusBadge status={alert.severity} /></div>)}</div></section></div><section className="content-card zone-map-card"><div className="chart-head"><div><h2>Zones on the map</h2><p>Select a marker to see its customers, this month's consumption and critical alerts.</p></div></div><ZoneMap /></section><section className="content-card heatmap-card"><ZoneHeatmap /></section></>
}

// export function ZonesPage() {
//   const [editingZone, setEditingZone] = useState<Zone | null>(null)
//   const [adding, setAdding] = useState(false)
//   const [pendingStatus, setPendingStatus] = useState('')
//   const navigate = useNavigate()
//   const columns: TableColumn<Zone>[] = [
//     { key: 'id', title: 'Zone ID', sortable: true }, { key: 'name', title: 'Zone name', sortable: true, render: (zone) => <strong>{zone.name}</strong> }, { key: 'adminName', title: 'Assigned admin' }, { key: 'meterCount', title: 'Meters' }, { key: 'status', title: 'Status', render: (zone) => <StatusBadge status={zone.status} /> },
//   ]
//   return <><PageHeader title="Zone management" subtitle="Service areas managed by the enterprise." action={<button className="button button-primary" onClick={() => setAdding(true)}>＋ Add zone</button>} /><DataTable<Zone> resource="zones" columns={columns} searchField="name" searchLabel="Search zones" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="name" rowAction={(zone) => <RowActionMenu actions={[{ label: 'View details', onClick: () => navigate(`/enterprise/zones/${zone.id}`) }, { label: 'Edit zone', onClick: () => setEditingZone(zone) }, { label: zone.status === 'Active' ? 'Deactivate zone' : 'Activate zone', onClick: () => setPendingStatus(`${zone.status === 'Active' ? 'Deactivate' : 'Activate'} ${zone.name}`) }]} />} />{(adding || editingZone) && <ZoneFormModal zone={editingZone ?? undefined} onClose={() => { setAdding(false); setEditingZone(null) }} />}{pendingStatus && <ConfirmDialog title="Confirm status action" message={`${pendingStatus}? Phase 1 is read-only, so this will not change the zone record.`} onCancel={() => setPendingStatus('')} onConfirm={() => setPendingStatus('')} />}</>
// }

// function ZoneFormModal({ zone, onClose }: { zone?: Zone; onClose: () => void }) {
//   const { data: admins } = useApiList<UserRecord>('users', { role: 'zone-admin', _sort: 'name' })
//   const [name, setName] = useState(zone?.name ?? '')
//   const [adminId, setAdminId] = useState(zone?.adminId ?? '')
//   const [location, setLocation] = useState(zone?.location ?? '')
//   const [pincode, setPincode] = useState(zone?.pincode ?? '')
//   const [description, setDescription] = useState(zone?.description ?? '')
//   const [error, setError] = useState('')
//   const [toast, setToast] = useState(false)
//   const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!name.trim() || !adminId || !location.trim() || !/^\d{6}$/.test(pincode) || !description.trim()) { setError('Complete each field and enter a valid six-digit pincode.'); return } setError(''); setToast(true) }
//   return <Modal title={zone ? 'Edit zone' : 'Add zone'} onClose={onClose}><p className="page-subtitle">{zone ? 'Review zone information and validate the form.' : 'Enter the area and assign its zone administrator.'}</p><form className="form-grid" onSubmit={submit} noValidate><TextInput label="Zone name" value={name} onChange={setName} placeholder="e.g. Mangalore" error={error || undefined} /><SelectInput label="Assigned admin" value={adminId} onChange={setAdminId} options={[{ label: 'Select admin', value: '' }, ...admins.map((admin) => ({ label: admin.name, value: admin.id }))]} /><TextInput label="Location" value={location} onChange={setLocation} placeholder="District or city" /><TextInput label="Pincode" value={pincode} onChange={setPincode} placeholder="6-digit pincode" /><label className="field form-span">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the service area" /></label><div className="form-actions"><button type="button" className="button button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button button-primary">Validate form</button></div></form>{error && <p className="field-error">{error}</p>}{toast && <Toast onClose={() => setToast(false)}>{zone ? 'Form validated; zone changes were not saved.' : 'Form validated; no zone was created in Phase 1.'}</Toast>}</Modal>
// }

type ZoneWithCoords = Zone & { latitude?: number | null; longitude?: number | null }

export function ZonesPage() {
  const [editingZone, setEditingZone] = useState<ZoneWithCoords | null>(null)
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState<{ zone: Zone; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const navigate = useNavigate()

  const closeForm = () => { setAdding(false); setEditingZone(null) }
  const handleSaved = (message: string, tone: 'success' | 'error' = 'success') => { closeForm(); setRefreshKey((key) => key + 1); setToast({ message, tone }) }

  const confirmStatus = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const result = await setZoneActive(pending.zone.id, pending.activate)
      const extra = result.metersDeactivated ? ` ${result.metersDeactivated} meter${result.metersDeactivated === 1 ? ' was' : 's were'} deactivated.` : ''
      setToast({ message: `${pending.zone.name} ${pending.activate ? 'activated' : 'deactivated'}.${extra}`, tone: 'success' })
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : 'Something went wrong. Please try again.', tone: 'error' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  const columns: TableColumn<Zone>[] = [
    { key: 'id', title: 'Zone ID', sortable: true }, { key: 'name', title: 'Zone name', sortable: true, render: (zone) => <strong>{zone.name}</strong> }, { key: 'adminName', title: 'Assigned admin' }, { key: 'meterCount', title: 'Active meters' }, { key: 'status', title: 'Status', render: (zone) => <StatusBadge status={zone.status} /> },
  ]
  const meters = pending?.zone.meterCount ?? 0
  return <><PageHeader title="Zone management" subtitle="Service areas managed by the enterprise." action={<button className="button button-primary" onClick={() => setAdding(true)}>＋ Add zone</button>} />
    <DataTable<Zone> resource="zones" columns={columns} refreshKey={refreshKey} searchField="name" searchLabel="Search zones" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="name" rowAction={(zone) => <RowActionMenu actions={[{ label: 'View details', onClick: () => navigate(`/enterprise/zones/${zone.id}`) }, { label: 'Edit zone', onClick: () => setEditingZone(zone) }, { label: zone.status === 'Active' ? 'Deactivate zone' : 'Activate zone', onClick: () => setPending({ zone, activate: zone.status !== 'Active' }) }]} />} />
    {(adding || editingZone) && <ZoneFormModal zone={editingZone ?? undefined} onClose={closeForm} onSaved={handleSaved} />}
    {pending && <ConfirmDialog title={pending.activate ? 'Activate zone' : 'Deactivate zone'} message={pending.activate ? `Activate ${pending.zone.name}? Its meters stay deactivated until the zone admin activates them.` : `Deactivate ${pending.zone.name}? This will deactivate its ${meters} active meter${meters === 1 ? '' : 's'}. No new meters or customers can be added while the zone is deactivated.`} confirmLabel={pending.activate ? 'Activate' : 'Deactivate'} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}</>
}

function ZoneFormModal({ zone, onClose, onSaved }: { zone?: ZoneWithCoords; onClose: () => void; onSaved: (message: string, tone?: 'success' | 'error') => void }) {
  const [name, setName] = useState(zone?.name ?? '')
  const [location, setLocation] = useState(zone?.location ?? '')
  const [pincode, setPincode] = useState(zone?.pincode ?? '')
  const [latitude, setLatitude] = useState(zone?.latitude != null ? String(zone.latitude) : '')
  const [longitude, setLongitude] = useState(zone?.longitude != null ? String(zone.longitude) : '')
  const [description, setDescription] = useState(zone?.description ?? '')
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPhone, setAdminPhone] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const toNumber = (text: string) => (text.trim() === '' ? null : Number(text))

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const lat = toNumber(latitude)
    const lng = toNumber(longitude)
    const next: Record<string, string> = {}
    if (name.trim().length < 2) next.name = 'Enter the zone name (at least 2 characters).'
    if (!location.trim()) next.location = 'Location is required.'
    if (!/^\d{6}$/.test(pincode.trim())) next.pincode = 'Enter a valid six-digit pincode.'
    if (lat === null || Number.isNaN(lat) || lat < -90 || lat > 90) next.latitude = 'Enter a latitude between -90 and 90.'
    if (lng === null || Number.isNaN(lng) || lng < -180 || lng > 180) next.longitude = 'Enter a longitude between -180 and 180.'
    if (!description.trim()) next.description = 'Description is required.'
    if (!zone) {
      if (adminName.trim().length < 2) next.adminName = 'Enter the admin’s full name.'
      if (!adminEmail.trim()) next.adminEmail = 'Admin email address is required.'
      else if (!/^\S+@\S+\.\S+$/.test(adminEmail.trim())) next.adminEmail = 'Enter a valid email address.'
      if (!/^\+?[0-9 -]{10,15}$/.test(adminPhone.trim())) next.adminPhone = 'Enter a valid phone number (10 to 15 digits).'
    }
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      const input = { name: name.trim(), location: location.trim(), pincode: pincode.trim(), description: description.trim(), latitude: lat, longitude: lng }
      if (zone) {
        await updateZone(zone.id, input)
        onSaved(`${input.name} updated.`)
      } else {
        const created = await createZone({ ...input, adminName: adminName.trim(), adminEmail: adminEmail.trim(), adminPhone: adminPhone.trim() })
        if (created.emailSent) onSaved(`${created.name} added. Login details were emailed to ${created.adminEmail}.`)
        else onSaved(`${created.name} was added, but the admin’s login email could not be sent.`, 'error')
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors)
        setFormError(Object.keys(error.fieldErrors).length > 0 ? '' : error.message)
      } else {
        setFormError('Something went wrong. Please try again.')
      }
      setSaving(false)
    }
  }

  return <Modal title={zone ? 'Edit zone' : 'Add zone'} onClose={onClose}>
    <p className="page-subtitle">{zone ? `Zone ${zone.id}` : 'Enter the service area. A zone admin account is created and the login is emailed to them.'}</p>
    <form className="form-grid" onSubmit={submit} noValidate>
      <TextInput label="Zone name" value={name} onChange={setName} placeholder="e.g. Bantwal" error={errors.name} />
      <TextInput label="Location" value={location} onChange={setLocation} placeholder="District or city" error={errors.location} />
      <TextInput label="Pincode" value={pincode} onChange={setPincode} placeholder="6-digit pincode" error={errors.pincode} />
      <TextInput label="Latitude" value={latitude} onChange={setLatitude} type="number" placeholder="e.g. 12.9141" error={errors.latitude} />
      <TextInput label="Longitude" value={longitude} onChange={setLongitude} type="number" placeholder="e.g. 74.8560" error={errors.longitude} />
      <label className="field form-span">Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the service area" />{errors.description && <small className="field-error" role="alert">{errors.description}</small>}</label>
      {zone ? <div className="form-span"><p className="page-subtitle">Assigned admin: <strong>{zone.adminName ?? '—'}</strong></p></div> : <>
        <div className="form-span settings-block"><h3>Zone admin account</h3></div>
        <TextInput label="Admin full name" value={adminName} onChange={setAdminName} error={errors.adminName} />
        <TextInput label="Admin email" value={adminEmail} onChange={setAdminEmail} type="email" error={errors.adminEmail} />
        <TextInput label="Admin phone" value={adminPhone} onChange={setAdminPhone} error={errors.adminPhone} />
      </>}
      {formError && <p className="field-error form-span" role="alert">{formError}</p>}
      <div className="form-actions">
        <button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : zone ? 'Save changes' : 'Add zone'}</button>
      </div>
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

// export function MetersPage() {
//   const [zoneId, setZoneId] = useState('')
//   const [selectedMeter, setSelectedMeter] = useState<Meter | null>(null)
//   const { data: zoneList } = useApiList<Zone>('zones', { _sort: 'name' })
//   const zoneOptions = [{ label: 'All zones', value: '' }, ...zoneList.map((zone) => ({ label: zone.name, value: zone.id }))]
//   const { data: zoneChart } = useApiList<ConsumptionPoint>('chartSeries', { scope: 'enterprise', scopeId: 'all', range: 'current' })
//   const columns: TableColumn<Meter>[] = [{ key: 'id', title: 'Meter ID', sortable: true }, { key: 'ownerName', title: 'Owner' }, { key: 'zoneName', title: 'Zone', sortable: true }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }, { key: 'lastReading', title: 'Last reading', render: (row) => `${row.lastReading.toLocaleString('en-IN')} kWh` }]
//   const filters = zoneId ? { zoneId } : {}
//   return <><PageHeader title="Meter management" subtitle="Meters across all zones, with zone-level comparison." /><ChartCard title="Average consumption by zone" data={zoneChart} valueLabel="kWh" kind="bar" showPrevious /><div className="section-heading"><div><h2>All meters</h2><p>Search and filter meters from every service area.</p></div><label className="filter-control"><span>Zone</span><select value={zoneId} onChange={(event) => setZoneId(event.target.value)}>{zoneOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label></div><DataTable<Meter> resource="meters" columns={columns} baseQuery={filters} searchField="id" searchLabel="Search meter ID" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="id" rowAction={(meter) => <RowActionMenu actions={[{ label: 'View details', onClick: () => setSelectedMeter(meter) }]} />} />{selectedMeter && <Modal title="Meter details" onClose={() => setSelectedMeter(null)}><div className="detail-grid"><Detail label="Meter ID" value={selectedMeter.id} /><Detail label="Owner" value={selectedMeter.ownerName} /><Detail label="Zone" value={selectedMeter.zoneName ?? '—'} /><Detail label="Status" value={<StatusBadge status={selectedMeter.status} />} /><Detail label="Last reading" value={`${selectedMeter.lastReading.toLocaleString('en-IN')} kWh`} /><Detail label="Tariff" value={selectedMeter.tariffCategory} /></div><p className="data-note">Meter updates are read-only in Phase 1.</p></Modal>}</>
// }
export function MetersPage() {
  const [zoneId, setZoneId] = useState('')
  const [selectedMeter, setSelectedMeter] = useState<Meter | null>(null)
  const [editingMeter, setEditingMeter] = useState<Meter | null>(null)
  const [pending, setPending] = useState<{ meter: Meter; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  // const { data: zoneChart } = useApiList<ConsumptionPoint>('chartSeries', { scope: 'enterprise', scopeId: 'all', range: 'current', _r: refreshKey })
  const { points: zoneChart } = useZoneComparison(refreshKey)
  const { data: zoneList } = useApiList<Zone>('zones', { _sort: 'name' })
  const zoneOptions = [{ label: 'All zones', value: '' }, ...zoneList.map((zone) => ({ label: zone.name, value: zone.id }))]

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

  const columns: TableColumn<Meter>[] = [{ key: 'id', title: 'Meter ID', sortable: true, render: (row) => <button type="button" className="text-button" onClick={() => setSelectedMeter(row)}>{row.id}</button> }, { key: 'ownerName', title: 'Owner' }, { key: 'zoneName', title: 'Zone', sortable: true }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }, { key: 'lastReading', title: 'Last reading', render: (row) => `${row.lastReading.toLocaleString('en-IN')} kWh` }]
  const filters = zoneId ? { zoneId } : {}
  return <><PageHeader title="Meter management" subtitle="Meters across all zones, with zone-level comparison." /><ChartCard title="Average consumption by zone" data={zoneChart} valueLabel="kWh" kind="bar" showPrevious /><div className="section-heading"><div><h2>All meters</h2><p>Search and filter meters from every service area.</p></div><label className="filter-control"><span>Zone</span><select value={zoneId} onChange={(event) => setZoneId(event.target.value)}>{zoneOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label></div>
    <DataTable<Meter> resource="meters" columns={columns} baseQuery={filters} refreshKey={refreshKey} searchField="id" searchLabel="Search meter ID" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="id" rowAction={(meter) => <RowActionMenu actions={[{ label: 'View details', onClick: () => setSelectedMeter(meter) }, { label: 'Edit meter', onClick: () => setEditingMeter(meter) }, { label: meter.status === 'Active' ? 'Deactivate meter' : 'Activate meter', onClick: () => setPending({ meter, activate: meter.status !== 'Active' }) }]} />} />
    {selectedMeter && <Modal title="Meter details" onClose={() => setSelectedMeter(null)}><div className="detail-grid"><Detail label="Meter ID" value={selectedMeter.id} /><Detail label="Owner" value={selectedMeter.ownerName} /><Detail label="Zone" value={selectedMeter.zoneName ?? '—'} /><Detail label="Status" value={<StatusBadge status={selectedMeter.status} />} /><Detail label="Last reading" value={`${selectedMeter.lastReading.toLocaleString('en-IN')} kWh`} /><Detail label="Tariff" value={selectedMeter.tariffCategory} /></div></Modal>}
    {editingMeter && <MeterFormModal meter={editingMeter} zoneId={editingMeter.zoneId} onClose={() => setEditingMeter(null)} onSaved={(message) => { setEditingMeter(null); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }} />}
    {pending && <ConfirmDialog title={pending.activate ? 'Activate meter' : 'Deactivate meter'} message={pending.activate ? `Activate meter ${pending.meter.id}?` : `Deactivate meter ${pending.meter.id}? It will no longer be counted as an active meter.`} confirmLabel={pending.activate ? 'Activate' : 'Deactivate'} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}</>
}

// export function UsersPage() {
//   const [tab, setTab] = useState('Consumers')
//   const [year, setYear] = useState('2026')
//   const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null)
//   const roleQuery = tab === 'Admins' ? { 'role:in': 'enterprise,zone-admin' } : { role: 'end-user' }
//   const active = useCount('users', { ...roleQuery, 'joinedAt:startsWith': year, status: 'Active' })
//   const inactive = useCount('users', { ...roleQuery, 'joinedAt:startsWith': year, status: 'Deactivated' })
//   const chart: ConsumptionPoint[] = [{ id: 'active', scope: 'enterprise', scopeId: 'all', range: 'year', period: 'Active', value: active, previous: 0 }, { id: 'inactive', scope: 'enterprise', scopeId: 'all', range: 'year', period: 'Deactivated', value: inactive, previous: 0 }]
//   const columns: TableColumn<UserRecord>[] = [{ key: 'id', title: 'ID', sortable: true }, { key: 'name', title: 'Name', sortable: true }, { key: 'email', title: 'Email' }, { key: 'role', title: 'Role' }, { key: 'zoneId', title: 'Zone', render: (row) => row.zoneId?.replace('zone-', '') ?? 'All zones' }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }]
//   return <><PageHeader title="User & role management" subtitle="View enterprise admins, zone admins and customers." /><div className="enterprise-user-grid"><section className="content-card"><div className="chart-head"><div><h2>User status</h2><p>Active and deactivated users by join year</p></div><select value={year} onChange={(event) => setYear(event.target.value)} aria-label="Join year"><option>2026</option><option>2025</option><option>2024</option></select></div><ChartCard title="Account status" data={chart} kind="donut" valueLabel="Users" /></section><section className="content-card"><Tabs items={['Admins', 'Consumers']} active={tab} onChange={setTab} /><p className="page-subtitle">{tab === 'Admins' ? 'Enterprise and zone administrators.' : 'Customer accounts across all zones.'}</p><DataTable<UserRecord> resource="users" columns={columns} baseQuery={roleQuery} searchField="name" searchLabel="Search users" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="name" rowAction={(user) => <button className="button button-secondary button-small" onClick={() => setSelectedUser(user)}>View</button>} /></section></div>{selectedUser && <Modal title="User details" onClose={() => setSelectedUser(null)}><div className="detail-grid"><Detail label="Name" value={selectedUser.name} /><Detail label="Email" value={selectedUser.email} /><Detail label="Role" value={selectedUser.role} /><Detail label="Zone" value={selectedUser.zoneId?.replace('zone-', '') ?? 'All zones'} /><Detail label="Status" value={<StatusBadge status={selectedUser.status} />} /><Detail label="Joined" value={selectedUser.joinedAt} /></div><p className="data-note">User records are view-only for the Enterprise in Phase 1.</p></Modal>}</>
// }
export function UsersPage() {
  const [tab, setTab] = useState('Consumers')
  const [year, setYear] = useState('2026')
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null)
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null)
  const [pending, setPending] = useState<{ user: UserRecord; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const roleQuery = tab === 'Admins' ? { 'role:in': 'enterprise,zone-admin' } : { role: 'end-user' }
  // const active = useCount('users', { ...roleQuery, 'joinedAt:startsWith': year, status: 'Active', _r: refreshKey })
  // const inactive = useCount('users', { ...roleQuery, 'joinedAt:startsWith': year, status: 'Deactivated', _r: refreshKey })
  const [stats, setStats] = useState({ active: 0, deactivated: 0 })
useEffect(() => {
  let cancelled = false
  getUserStatus(Number(year), tab === 'Admins' ? 'admins' : 'consumers')
    .then((result) => { if (!cancelled) setStats({ active: result.active, deactivated: result.deactivated }) })
    .catch(() => { /* keep the previous numbers */ })
  return () => { cancelled = true }
}, [year, tab, refreshKey])
const active = stats.active
const inactive = stats.deactivated
  const chart: ConsumptionPoint[] = [{ id: 'active', scope: 'enterprise', scopeId: 'all', range: 'year', period: 'Active', value: active, previous: 0 }, { id: 'inactive', scope: 'enterprise', scopeId: 'all', range: 'year', period: 'Deactivated', value: inactive, previous: 0 }]

  const confirmStatus = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const result = await setUserActive(pending.user.id, pending.activate)
      const extra = result.metersDeactivated ? ` ${result.metersDeactivated} meter${result.metersDeactivated === 1 ? ' was' : 's were'} deactivated too.` : ''
      setToast({ message: `${pending.user.name} ${pending.activate ? 'activated' : 'deactivated'}.${extra}`, tone: 'success' })
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : 'Something went wrong. Please try again.', tone: 'error' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  const columns: TableColumn<UserRecord>[] = [{ key: 'id', title: 'ID', sortable: true }, { key: 'name', title: 'Name', sortable: true }, { key: 'email', title: 'Email' }, { key: 'role', title: 'Role' }, { key: 'zoneId', title: 'Zone', render: (row) => row.zoneId?.replace('zone-', '') ?? 'All zones' }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }]
  const deactivateMessage = pending && !pending.activate
    ? pending.user.role === 'end-user'
      ? `Deactivate ${pending.user.name}? They will no longer be able to sign in, and all of their active meters will be deactivated.`
      : `Deactivate ${pending.user.name}? They will no longer be able to sign in.`
    : ''
  return <><PageHeader title="User & role management" subtitle="View, edit and deactivate enterprise admins, zone admins and customers." /><div className="enterprise-user-grid"><section className="content-card"><div className="chart-head"><div><h2>User status</h2><p>Active and deactivated users as at the end of the selected year</p></div><select value={year} onChange={(event) => setYear(event.target.value)} aria-label="Year"><option>2026</option><option>2025</option><option>2024</option></select></div><ChartCard title="Account status" data={chart} kind="donut" valueLabel="Users" /></section><section className="content-card"><Tabs items={['Admins', 'Consumers']} active={tab} onChange={setTab} /><p className="page-subtitle">{tab === 'Admins' ? 'Enterprise and zone administrators.' : 'Customer accounts across all zones.'}</p><DataTable<UserRecord> resource="users" columns={columns} baseQuery={roleQuery} refreshKey={refreshKey} searchField="name" searchLabel="Search users" filterField="status" filterOptions={['Active', 'Deactivated']} sortField="name" rowAction={(user) => <RowActionMenu actions={[{ label: 'View details', onClick: () => setSelectedUser(user) }, { label: 'Edit user', onClick: () => setEditingUser(user) }, { label: user.status === 'Active' ? 'Deactivate user' : 'Activate user', onClick: () => setPending({ user, activate: user.status !== 'Active' }) }]} />} /></section></div>
    {selectedUser && <Modal title="User details" onClose={() => setSelectedUser(null)}><div className="detail-grid"><Detail label="Name" value={selectedUser.name} /><Detail label="Email" value={selectedUser.email} /><Detail label="Role" value={selectedUser.role} /><Detail label="Zone" value={selectedUser.zoneId?.replace('zone-', '') ?? 'All zones'} /><Detail label="Status" value={<StatusBadge status={selectedUser.status} />} /><Detail label="Joined" value={selectedUser.joinedAt} /></div></Modal>}
    {editingUser && <UserFormModal user={editingUser} onClose={() => setEditingUser(null)} onSaved={(message) => { setEditingUser(null); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }} />}
    {pending && <ConfirmDialog title={pending.activate ? 'Activate user' : 'Deactivate user'} message={pending.activate ? `Activate ${pending.user.name}? They will be able to sign in again.${pending.user.role === 'end-user' ? ' Their meters stay deactivated until a zone admin activates them.' : ''}` : deactivateMessage} confirmLabel={pending.activate ? 'Activate' : 'Deactivate'} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}</>
}
export function ReportsPage() {
  const [range, setRange] = useState('Month')
  const [chartDate, setChartDate] = useState('')
  const { points, summary, loading, error } = useZoneReport(range, chartDate)
  const change = (value: number, previous: number) => (previous > 0 ? `${(((value - previous) / previous) * 100).toFixed(1)}%` : '—')
  return <><PageHeader title="Reports & analytics" subtitle="Compare energy consumption between service zones." action={<label className="field date-filter">Date<input type="date" value={chartDate} onChange={(event) => setChartDate(event.target.value)} /></label>} />
    {loading ? <Loader /> : error ? <EmptyState title="Could not load data" message={error} /> : <>
      <ChartCard title={`Zone comparison · ${range}`} data={points} range={range} onRangeChange={setRange} kind="bar" grouped valueLabel="Total kWh" />
      <p className="data-note">Leave the date empty to use the newest data. Day and Week use hourly readings; Month and Year use daily readings.</p>
      <div className="section-heading"><div><h2>Zone summary</h2><p>Total consumption for the selected {range.toLowerCase()} against the one before it.</p></div></div>
      <section className="table-card"><div className="table-scroll"><table>
        <thead><tr><th>Zone</th><th>Consumption</th><th>Previous period</th><th>Change</th></tr></thead>
        <tbody>{summary.map((row) => <tr key={row.zoneName}><td><strong>{row.zoneName}</strong></td><td>{row.value.toLocaleString('en-IN')} kWh</td><td>{row.previous.toLocaleString('en-IN')} kWh</td><td>{change(row.value, row.previous)}</td></tr>)}</tbody>
      </table></div></section>
    </>}</>
}

export function AlertsPage() {
  const [status, setStatus] = useState('')
  const columns: TableColumn<AlertRecord>[] = [{ key: 'title', title: 'Alert', sortable: true }, { key: 'zoneName', title: 'Zone', sortable: true }, { key: 'meterId', title: 'Meter' }, { key: 'severity', title: 'Severity', render: (row) => <StatusBadge status={row.severity} /> }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }, { key: 'createdAt', title: 'Created', render: (row) => new Date(row.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) }]
  const baseQuery = status ? { status } : {}
  return <><PageHeader title="Enterprise alerts" subtitle="Critical and warning alerts across all service areas." action={<label className="filter-control"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option>Open</option><option>Resolved</option></select></label>} /><DataTable<AlertRecord> resource="alerts" columns={columns} baseQuery={baseQuery} searchField="title" searchLabel="Search alerts" filterField="severity" filterOptions={['Critical', 'Warning']} sortField="-createdAt" /></>
}

export function AuditLogsPage() {
  const [params, setParams] = useSearchParams()
  const [exporting, setExporting] = useState<'' | 'csv' | 'pdf'>('')
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])

  // The From date lives in the address bar, like the other filters, so a refresh keeps it.
  const fromParam = params.get('from') ?? ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? fromParam : '2026-11-01'
  const setDate = (value: string) => setParams((previous) => {
    const next = new URLSearchParams(previous)
    if (value) next.set('from', value); else next.delete('from')
    next.delete('page')
    return next
  }, { replace: true })

  const columns: TableColumn<AuditLog>[] = [{ key: 'id', title: 'Log ID', sortable: true }, { key: 'timestamp', title: 'Timestamp', sortable: true, render: (row) => new Date(row.timestamp).toLocaleString('en-IN') }, { key: 'userName', title: 'User', sortable: true }, { key: 'action', title: 'Action' }, { key: 'resource', title: 'Resource' }, { key: 'status', title: 'Status', render: (row) => <StatusBadge status={row.status} /> }]

  const exportLogs = async (format: 'csv' | 'pdf') => {
    setExporting(format)
    try {
      // Same date, search, status filter and sort as the table on screen.
      const query: Query = { 'timestamp:gte': `${date}T00:00:00.000Z` }
      const text = params.get('q')?.trim()
      const status = params.get('filter')
      const sort = params.get('sort')
      if (text) query['userName:contains'] = text
      if (status === 'Success' || status === 'Failed') query.status = status
      query._sort = sort && /^-?[A-Za-z0-9_.]+$/.test(sort) ? sort : '-timestamp'

      const rows = await fetchAll<AuditLog>('auditLogs', query)
      if (rows.length === 0) {
        setToast({ message: 'No audit logs match the current filters.', tone: 'error' })
        return
      }
      const stamp = new Date().toISOString().slice(0, 10)

      if (format === 'csv') {
        const csv = toCsv(rows, [
          { header: 'Log ID', value: (row) => row.id },
          { header: 'Timestamp', value: (row) => row.timestamp },
          { header: 'User', value: (row) => row.userName },
          { header: 'Action', value: (row) => row.action },
          { header: 'Resource', value: (row) => row.resource },
          { header: 'Status', value: (row) => row.status },
        ])
        downloadFile(`audit-logs-${stamp}.csv`, csv)
      } else {
        if (rows.length > 2000) {
          setToast({ message: `${rows.length} logs is too many for a PDF. Narrow the filters or export CSV.`, tone: 'error' })
          return
        }
        const { downloadTablePdf } = await import('../../../shared/utils/pdf') // loaded only when someone exports a PDF
        const filters = [`from ${date}`, text ? `user contains "${text}"` : '', status === 'Success' || status === 'Failed' ? `status ${status}` : ''].filter(Boolean).join(', ')
        downloadTablePdf({
          filename: `audit-logs-${stamp}.pdf`,
          title: 'MDMS audit logs',
          subtitle: `Filters: ${filters}. ${rows.length} entries. Generated ${new Date().toLocaleString('en-IN')}.`,
          columns: [
            { header: 'Log ID', value: (row: AuditLog) => row.id },
            { header: 'Timestamp', value: (row) => new Date(row.timestamp).toLocaleString('en-IN') },
            { header: 'User', value: (row) => row.userName },
            { header: 'Action', value: (row) => row.action },
            { header: 'Resource', value: (row) => row.resource },
            { header: 'Status', value: (row) => row.status },
          ],
          rows,
        })
      }
      setToast({ message: `Exported ${rows.length} log${rows.length === 1 ? '' : 's'} as ${format.toUpperCase()}.`, tone: 'success' })
    } catch {
      setToast({ message: 'The export failed. Please try again.', tone: 'error' })
    } finally {
      setExporting('')
    }
  }

  return <><PageHeader title="Audit logs" subtitle="Review recorded activity across the organisation." action={<><button className="button button-secondary" disabled={exporting !== ''} onClick={() => void exportLogs('csv')}>{exporting === 'csv' ? 'Exporting…' : 'Export CSV'}</button><button className="button button-secondary" disabled={exporting !== ''} onClick={() => void exportLogs('pdf')}>{exporting === 'pdf' ? 'Exporting…' : 'Export PDF'}</button></>} /><div className="section-heading"><div><h2>Activity history</h2><p>Search by user, filter by result and choose a date range.</p></div><label className="field date-filter">From date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label></div><DataTable<AuditLog> resource="auditLogs" columns={columns} baseQuery={{ 'timestamp:gte': `${date}T00:00:00.000Z` }} searchField="userName" searchLabel="Search user" filterField="status" filterOptions={['Success', 'Failed']} sortField="-timestamp" />{toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}</>
}
export function SettingsPage() {
  const { data, loading, error: loadError } = useApiRecord<EnterpriseSettings>('enterpriseSettings', 'enterprise-default')
  const [retention, setRetention] = useState('')
  const [logout, setLogout] = useState('')
  const [audit, setAudit] = useState('')
  const [timeZone, setTimeZone] = useState('')
  const [language, setLanguage] = useState('')
  const [currency, setCurrency] = useState('')
  const [email, setEmail] = useState<boolean | null>(null)
  const [sms, setSms] = useState<boolean | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])
  if (loading) return <Loader />
  if (loadError || !data) return <EmptyState title="Settings unavailable" message={loadError || 'Enterprise settings are unavailable.'} />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const retentionValue = Number(retention || data.dataRetentionYears)
    const logoutValue = Number(logout || data.autoLogoutMinutes)
    const auditValue = Number(audit || data.auditRetentionYears)
    const zoneValue = (timeZone || data.timeZone).trim()
    const languageValue = (language || data.language).trim()
    const currencyValue = (currency || data.currency).trim()
    const next: Record<string, string> = {}
    if (!Number.isInteger(retentionValue) || retentionValue < 1) next.dataRetentionYears = 'Enter a whole number of years (1 or more).'
    if (!Number.isInteger(logoutValue) || logoutValue < 1) next.autoLogoutMinutes = 'Enter a whole number of minutes (1 or more).'
    if (!Number.isInteger(auditValue) || auditValue < 1) next.auditRetentionYears = 'Enter a whole number of years (1 or more).'
    if (!zoneValue) next.timeZone = 'Time zone is required.'
    if (!languageValue) next.language = 'Language is required.'
    if (!currencyValue) next.currency = 'Currency is required.'
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await saveEnterpriseSettings('enterprise-default', { dataRetentionYears: retentionValue, autoLogoutMinutes: logoutValue, auditRetentionYears: auditValue, timeZone: zoneValue, language: languageValue, currency: currencyValue, emailEnabled: email ?? data.emailEnabled, smsEnabled: sms ?? data.smsEnabled })
      setToast({ message: 'Organisation settings saved.', tone: 'success' })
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

  return <><PageHeader title="Settings & configuration" subtitle="Organisation-wide policies and localisation preferences." /><div className="content-card"><form className="form-grid" onSubmit={submit} noValidate><div className="form-span"><h2>Policies and retention</h2><p className="page-subtitle">Changes apply to the whole organisation.</p></div><TextInput label="Data retention (years)" type="number" value={retention || String(data.dataRetentionYears)} onChange={setRetention} error={errors.dataRetentionYears} /><TextInput label="Auto-logout timer (minutes)" type="number" value={logout || String(data.autoLogoutMinutes)} onChange={setLogout} error={errors.autoLogoutMinutes} /><TextInput label="Audit-log retention (years)" type="number" value={audit || String(data.auditRetentionYears)} onChange={setAudit} error={errors.auditRetentionYears} /><div className="form-span settings-block"><h3>Localisation</h3></div><TextInput label="Time zone" value={timeZone || data.timeZone} onChange={setTimeZone} error={errors.timeZone} /><TextInput label="Default language" value={language || data.language} onChange={setLanguage} error={errors.language} /><TextInput label="Currency" value={currency || data.currency} onChange={setCurrency} error={errors.currency} /><div className="form-span settings-block"><h3>Notification defaults</h3><Toggle label="Email notifications" checked={email ?? data.emailEnabled} onChange={setEmail} /><Toggle label="SMS notifications" checked={sms ?? data.smsEnabled} onChange={setSms} /></div>{formError && <p className="field-error form-span" role="alert">{formError}</p>}<div className="form-actions"><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</button></div></form></div>{toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}</>
}
// export function SettingsPage() {
//   const { data, loading, error: loadError } = useApiRecord<EnterpriseSettings>('enterpriseSettings', 'enterprise-default')
//   const [retention, setRetention] = useState('')
//   const [logout, setLogout] = useState('')
//   const [audit, setAudit] = useState('')
//   const [timeZone, setTimeZone] = useState('')
//   const [language, setLanguage] = useState('')
//   const [currency, setCurrency] = useState('')
//   const [email, setEmail] = useState<boolean | null>(null)
//   const [sms, setSms] = useState<boolean | null>(null)
//   const [error, setError] = useState('')
//   const [toast, setToast] = useState(false)
//   if (loading) return <Loader />
//   if (loadError || !data) return <EmptyState title="Settings unavailable" message={loadError || 'Enterprise settings are unavailable.'} />
//   const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (Number(retention || data.dataRetentionYears) < 1 || Number(logout || data.autoLogoutMinutes) < 1 || Number(audit || data.auditRetentionYears) < 1) { setError('Retention periods and auto-logout must be positive numbers.'); return } setError(''); setToast(true) }
//   return <><PageHeader title="Settings & configuration" subtitle="Organisation-wide policies and localisation preferences." /><div className="content-card"><form className="form-grid" onSubmit={submit} noValidate><div className="form-span"><h2>Policies and retention</h2><p className="page-subtitle">Values are loaded from the API. Updates are not saved in Phase 1.</p></div><TextInput label="Data retention (years)" type="number" value={retention || String(data.dataRetentionYears)} onChange={setRetention} error={error || undefined} /><TextInput label="Auto-logout timer (minutes)" type="number" value={logout || String(data.autoLogoutMinutes)} onChange={setLogout} /><TextInput label="Audit-log retention (years)" type="number" value={audit || String(data.auditRetentionYears)} onChange={setAudit} /><div className="form-span settings-block"><h3>Localisation</h3></div><TextInput label="Time zone" value={timeZone || data.timeZone} onChange={setTimeZone} /><TextInput label="Default language" value={language || data.language} onChange={setLanguage} /><TextInput label="Currency" value={currency || data.currency} onChange={setCurrency} /><div className="form-span settings-block"><h3>Notification defaults</h3><Toggle label="Email notifications" checked={email ?? data.emailEnabled} onChange={setEmail} /><Toggle label="SMS notifications" checked={sms ?? data.smsEnabled} onChange={setSms} /></div><div className="form-actions"><button type="submit" className="button button-primary">Validate settings</button></div></form></div>{error && <p className="field-error">{error}</p>}{toast && <Toast onClose={() => setToast(false)}>Settings validated; no organisation settings were saved in Phase 1.</Toast>}</>
// }

function Detail({ label, value }: { label: string; value: string | ReactNode }) {
  return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div>
}
