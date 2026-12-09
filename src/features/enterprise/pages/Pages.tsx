import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import http from '../../../services/http'
import { ApiError, setMeterActive } from '../../../services/meterApi'
import type { Query } from '../../../services/dataService'
import { fetchAll } from '../../../services/fetchAll'
import { saveEnterpriseSettings } from '../../../services/settingsApi'
import { getUserStatus } from '../../../services/statsApi'
import { setUserActive } from '../../../services/userApi'
import { createZone, setZoneActive, updateZone } from '../../../services/zoneApi'
import { DataTable, type TableColumn } from '../../../shared/components/DataTable'
import { MeterFormModal } from '../../../shared/components/MeterFormModal'
import { UserFormModal } from '../../../shared/components/UserFormModal'
import { ZoneHeatmap } from '../../../shared/components/ZoneHeatmap'
import { ZoneMap } from '../../../shared/components/ZoneMap'
import { BillingSummaryCards } from '../../../shared/components/BillingSummaryCards'
import { GenerateBillsPanel } from '../components/GenerateBillsPanel'
import { useApiList, useApiRecord, useCount } from '../../../shared/components/useApi'
import { useZoneComparison, useZoneReport } from '../../../shared/components/useConsumptionSeries'
import { usePolling } from '../../../shared/components/usePolling'
import { ChartCard, ConfirmDialog, EmptyState, Loader, Modal, PageHeader, RowActionMenu, StatCard, StatusBadge, Tabs, TextInput, Toast, Toggle } from '../../../shared/components/ui'
import { useFormat } from '../../../shared/i18n/useFormat'
import { downloadFile, toCsv } from '../../../shared/utils/csv'
import type { AlertRecord, AuditLog, ConsumptionPoint, EnterpriseSettings, Meter, UserRecord, Zone } from '../types'

type Notice = { message: string; tone: 'success' | 'error' } | null

export function DashboardPage() {
  const { t } = useTranslation(['staff', 'translation'])
  const { short, number, locale } = useFormat()
  const { tick, lastSynced } = usePolling(10_000)
  const zones = useCount('zones', {}, tick)
  const meters = useCount('meters', {}, tick)
  const critical = useCount('alerts', { severity: 'Critical', status: 'Open' }, tick)
  const { points: chart } = useZoneComparison(tick)
  const { data: alerts } = useApiList<AlertRecord>('alerts', { severity: 'Critical', _sort: '-createdAt' }, tick)
  return <>
    <PageHeader title={t('dash.title')} subtitle={t('dash.subtitle')} action={<span className="data-note" role="status">{t('translation:common.lastSynced')}: {lastSynced.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>} />
    <BillingSummaryCards refreshKey={tick} />
    <div className="stat-grid three-cards">
      <StatCard label={t('dash.totalZones')} value={number(zones)} hint={t('dash.totalZonesHint')} />
      <StatCard label={t('dash.totalMeters')} value={number(meters)} hint={t('dash.totalMetersHint')} tone="green" />
      <StatCard label={t('dash.critical')} value={number(critical)} hint={t('dash.criticalHint')} tone="amber" />
    </div>
    <GenerateBillsPanel />
    <div className="dashboard-grid">
      <ChartCard title={t('dash.chart')} data={chart} valueLabel="kWh" kind="bar" showPrevious />
      <section className="surface-card quick-card">
        <div className="chart-head"><div><h2>{t('dash.recent')}</h2><p>{t('dash.recentSub')}</p></div><Link className="text-button" to="/enterprise/alerts">{t('common.viewAll')}</Link></div>
        <div className="alert-list">{alerts.slice(0, 4).map((alert) => <div className="alert-list-row" key={alert.id}><span className="alert-mark">!</span><span><strong>{alert.title}</strong><small>{alert.zoneName} · {short(alert.createdAt)}</small></span><StatusBadge status={alert.severity} /></div>)}</div>
      </section>
    </div>
    <section className="content-card zone-map-card"><div className="chart-head"><div><h2>{t('dash.mapTitle')}</h2><p>{t('dash.mapSub')}</p></div></div><ZoneMap refreshKey={tick} /></section>
    <section className="content-card heatmap-card"><ZoneHeatmap /></section>
  </>
}

type ZoneWithCoords = Zone & { latitude?: number | null; longitude?: number | null }

export function ZonesPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const [editingZone, setEditingZone] = useState<ZoneWithCoords | null>(null)
  const [adding, setAdding] = useState(false)
  const [pending, setPending] = useState<{ zone: Zone; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<Notice>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const navigate = useNavigate()

  const closeForm = () => { setAdding(false); setEditingZone(null) }
  const handleSaved = (message: string, tone: 'success' | 'error' = 'success') => { closeForm(); setRefreshKey((key) => key + 1); setToast({ message, tone }) }

  const confirmStatus = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const result = await setZoneActive(pending.zone.id, pending.activate)
      const extra = result.metersDeactivated ? t('zones.metersDeactivated', { count: result.metersDeactivated }) : ''
      setToast({ message: t(pending.activate ? 'zones.activated' : 'zones.deactivated', { name: pending.zone.name }) + extra, tone: 'success' })
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : t('common.tryAgain'), tone: 'error' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  const columns: TableColumn<Zone>[] = [
    { key: 'id', title: t('f.zoneId'), sortable: true }, { key: 'name', title: t('f.zoneName'), sortable: true, render: (zone) => <strong>{zone.name}</strong> },
    { key: 'adminName', title: t('f.assignedAdmin') }, { key: 'meterCount', title: t('f.activeMeters') }, { key: 'status', title: t('f.status'), render: (zone) => <StatusBadge status={zone.status} /> },
  ]
  const statusLabels = { Active: t('pages:status.Active'), Deactivated: t('pages:status.Deactivated') }
  const meters = pending?.zone.meterCount ?? 0
  return <>
    <PageHeader title={t('zones.title')} subtitle={t('zones.subtitle')} action={<button className="button button-primary" onClick={() => setAdding(true)}>{t('zones.add')}</button>} />
    <DataTable<Zone> resource="zones" columns={columns} refreshKey={refreshKey} searchField="name" searchLabel={t('zones.search')} filterField="status" filterOptions={['Active', 'Deactivated']} filterLabels={statusLabels} sortField="name" rowAction={(zone) => <RowActionMenu actions={[{ label: t('common.viewDetails'), onClick: () => navigate(`/enterprise/zones/${zone.id}`) }, { label: t('zones.edit'), onClick: () => setEditingZone(zone) }, { label: zone.status === 'Active' ? t('zones.deactivate') : t('zones.activate'), onClick: () => setPending({ zone, activate: zone.status !== 'Active' }) }]} />} />
    {(adding || editingZone) && <ZoneFormModal zone={editingZone ?? undefined} onClose={closeForm} onSaved={handleSaved} />}
    {pending && <ConfirmDialog title={pending.activate ? t('zones.activateTitle') : t('zones.deactivateTitle')} message={pending.activate ? t('zones.confirmActivate', { name: pending.zone.name }) : t('zones.confirmDeactivate', { name: pending.zone.name, count: meters })} confirmLabel={pending.activate ? t('common.activate') : t('common.deactivate')} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

function ZoneFormModal({ zone, onClose, onSaved }: { zone?: ZoneWithCoords; onClose: () => void; onSaved: (message: string, tone?: 'success' | 'error') => void }) {
  const { t } = useTranslation('staff')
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
    if (name.trim().length < 2) next.name = t('zones.errName')
    if (!location.trim()) next.location = t('zones.errLocation')
    if (!/^\d{6}$/.test(pincode.trim())) next.pincode = t('zones.errPincode')
    if (lat === null || Number.isNaN(lat) || lat < -90 || lat > 90) next.latitude = t('zones.errLat')
    if (lng === null || Number.isNaN(lng) || lng < -180 || lng > 180) next.longitude = t('zones.errLng')
    if (!description.trim()) next.description = t('zones.errDescription')
    if (!zone) {
      if (adminName.trim().length < 2) next.adminName = t('zones.errAdminName')
      if (!adminEmail.trim()) next.adminEmail = t('zones.errEmailRequired')
      else if (!/^\S+@\S+\.\S+$/.test(adminEmail.trim())) next.adminEmail = t('zones.errEmailInvalid')
      if (!/^\+?[0-9 -]{10,15}$/.test(adminPhone.trim())) next.adminPhone = t('zones.errPhone')
    }
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      const input = { name: name.trim(), location: location.trim(), pincode: pincode.trim(), description: description.trim(), latitude: lat, longitude: lng }
      if (zone) {
        await updateZone(zone.id, input)
        onSaved(t('zones.updated', { name: input.name }))
      } else {
        const created = await createZone({ ...input, adminName: adminName.trim(), adminEmail: adminEmail.trim(), adminPhone: adminPhone.trim() })
        if (created.emailSent) onSaved(t('zones.added', { name: created.name, email: created.adminEmail }))
        else onSaved(t('zones.addedNoEmail', { name: created.name }), 'error')
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors)
        setFormError(Object.keys(error.fieldErrors).length > 0 ? '' : error.message)
      } else {
        setFormError(t('common.tryAgain'))
      }
      setSaving(false)
    }
  }

  return <Modal title={zone ? t('zones.formEdit') : t('zones.formAdd')} onClose={onClose}>
    <p className="page-subtitle">{zone ? t('zones.zoneN', { id: zone.id }) : t('zones.formAddSub')}</p>
    <form className="form-grid" onSubmit={submit} noValidate>
      <TextInput label={t('zones.name')} value={name} onChange={setName} placeholder={t('zones.namePh')} error={errors.name} />
      <TextInput label={t('zones.location')} value={location} onChange={setLocation} placeholder={t('zones.locationPh')} error={errors.location} />
      <TextInput label={t('zones.pincode')} value={pincode} onChange={setPincode} placeholder={t('zones.pincodePh')} error={errors.pincode} />
      <TextInput label={t('zones.latitude')} value={latitude} onChange={setLatitude} type="number" placeholder={t('zones.latPh')} error={errors.latitude} />
      <TextInput label={t('zones.longitude')} value={longitude} onChange={setLongitude} type="number" placeholder={t('zones.lngPh')} error={errors.longitude} />
      <label className="field form-span">{t('zones.description')}<textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder={t('zones.descPh')} />{errors.description && <small className="field-error" role="alert">{errors.description}</small>}</label>
      {zone ? <div className="form-span"><p className="page-subtitle">{t('zones.assignedAdmin')}: <strong>{zone.adminName ?? '—'}</strong></p></div> : <>
        <div className="form-span settings-block"><h3>{t('zones.adminAccount')}</h3></div>
        <TextInput label={t('zones.adminName')} value={adminName} onChange={setAdminName} error={errors.adminName} />
        <TextInput label={t('zones.adminEmail')} value={adminEmail} onChange={setAdminEmail} type="email" error={errors.adminEmail} />
        <TextInput label={t('zones.adminPhone')} value={adminPhone} onChange={setAdminPhone} error={errors.adminPhone} />
      </>}
      {formError && <p className="field-error form-span" role="alert">{formError}</p>}
      <div className="form-actions">
        <button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>{t('common.cancel')}</button>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? t('common.saving') : zone ? t('common.saveChanges') : t('zones.formAdd')}</button>
      </div>
    </form>
  </Modal>
}

export function ZoneDetailPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { number } = useFormat()
  const { zoneId = '' } = useParams()
  const { data: zone, loading, error } = useApiRecord<Zone>('zones', zoneId)
  const [tab, setTab] = useState('Meters')
  if (loading) return <Loader />
  if (error || !zone) return <EmptyState title={t('detail.notFound')} />
  const meterColumns: TableColumn<Meter>[] = [{ key: 'id', title: t('f.meterId'), sortable: true }, { key: 'ownerName', title: t('f.owner') }, { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> }, { key: 'lastReading', title: t('f.lastReading'), render: (row) => `${number(row.lastReading)} kWh` }]
  const userColumns: TableColumn<UserRecord>[] = [{ key: 'id', title: t('f.customerId') }, { key: 'name', title: t('f.name') }, { key: 'email', title: t('f.email') }, { key: 'meterCount', title: t('f.meters') }, { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> }]
  return <>
    <PageHeader title={zone.name} subtitle={`${zone.location} · ${zone.pincode}`} action={<Link className="button button-secondary" to="/enterprise/zones">{t('detail.allZones')}</Link>} />
    <div className="stat-grid three-cards"><StatCard label={t('detail.adminCard')} value={zone.adminName ?? '—'} hint={t('detail.adminHint')} /><StatCard label={t('detail.metersCard')} value={String(zone.meterCount ?? 0)} hint={t('detail.metersHint')} tone="green" /><StatCard label={t('detail.statusCard')} value={t(`pages:status.${zone.status}`, { defaultValue: zone.status })} hint={zone.description} tone="violet" /></div>
    <div className="section-heading"><h2>{t('detail.directory')}</h2></div>
    <section className="content-card">
      <Tabs items={['Meters', 'Users']} labels={{ Meters: t('detail.tabMeters'), Users: t('detail.tabUsers') }} active={tab} onChange={setTab} />
      {tab === 'Meters' ? <DataTable<Meter> resource="meters" columns={meterColumns} baseQuery={{ zoneId: zone.id }} searchField="id" searchLabel={t('detail.searchMeter')} sortField="id" /> : <DataTable<UserRecord> resource="users" columns={userColumns} baseQuery={{ zoneId: zone.id, role: 'end-user' }} searchField="name" searchLabel={t('detail.searchCustomers')} sortField="name" />}
    </section>
  </>
}

export function MetersPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { number } = useFormat()
  const [zoneId, setZoneId] = useState('')
  const [selectedMeter, setSelectedMeter] = useState<Meter | null>(null)
  const [editingMeter, setEditingMeter] = useState<Meter | null>(null)
  const [pending, setPending] = useState<{ meter: Meter; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<Notice>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const { points: zoneChart } = useZoneComparison(refreshKey)
  const { data: zoneList } = useApiList<Zone>('zones', { _sort: 'name' })
  const zoneOptions = [{ label: t('f.allZones'), value: '' }, ...zoneList.map((zone) => ({ label: zone.name, value: zone.id }))]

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

  const columns: TableColumn<Meter>[] = [
    { key: 'id', title: t('f.meterId'), sortable: true, render: (row) => <button type="button" className="text-button" onClick={() => setSelectedMeter(row)}>{row.id}</button> },
    { key: 'ownerName', title: t('f.owner') }, { key: 'zoneName', title: t('f.zone'), sortable: true }, { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> },
    { key: 'lastReading', title: t('f.lastReading'), render: (row) => `${number(row.lastReading)} kWh` },
  ]
  const filters = zoneId ? { zoneId } : {}
  const statusLabels = { Active: t('pages:status.Active'), Deactivated: t('pages:status.Deactivated') }
  return <>
    <PageHeader title={t('meters.title')} subtitle={t('meters.subtitle')} />
    <ChartCard title={t('dash.chart')} data={zoneChart} valueLabel="kWh" kind="bar" showPrevious />
    <div className="section-heading"><div><h2>{t('meters.allMeters')}</h2><p>{t('meters.allMetersSub')}</p></div><label className="filter-control"><span>{t('meters.zoneFilter')}</span><select value={zoneId} onChange={(event) => setZoneId(event.target.value)}>{zoneOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label></div>
    <DataTable<Meter> resource="meters" columns={columns} baseQuery={filters} refreshKey={refreshKey} searchField="id" searchLabel={t('meters.searchId')} filterField="status" filterOptions={['Active', 'Deactivated']} filterLabels={statusLabels} sortField="id" rowAction={(meter) => <RowActionMenu actions={[{ label: t('common.viewDetails'), onClick: () => setSelectedMeter(meter) }, { label: t('meters.edit'), onClick: () => setEditingMeter(meter) }, { label: meter.status === 'Active' ? t('meters.deactivate') : t('meters.activate'), onClick: () => setPending({ meter, activate: meter.status !== 'Active' }) }]} />} />
    {selectedMeter && <Modal title={t('meters.details')} onClose={() => setSelectedMeter(null)}><div className="detail-grid"><Detail label={t('f.meterId')} value={selectedMeter.id} /><Detail label={t('f.owner')} value={selectedMeter.ownerName} /><Detail label={t('f.zone')} value={selectedMeter.zoneName ?? '—'} /><Detail label={t('f.status')} value={<StatusBadge status={selectedMeter.status} />} /><Detail label={t('f.lastReading')} value={`${number(selectedMeter.lastReading)} kWh`} /><Detail label={t('f.tariff')} value={selectedMeter.tariffCategory} /></div></Modal>}
    {editingMeter && <MeterFormModal meter={editingMeter} zoneId={editingMeter.zoneId} onClose={() => setEditingMeter(null)} onSaved={(message) => { setEditingMeter(null); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }} />}
    {pending && <ConfirmDialog title={pending.activate ? t('meters.activateTitle') : t('meters.deactivateTitle')} message={pending.activate ? t('meters.activateMsg', { id: pending.meter.id }) : t('meters.deactivateMsg', { id: pending.meter.id })} confirmLabel={pending.activate ? t('common.activate') : t('common.deactivate')} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

export function UsersPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { date } = useFormat()
  const [tab, setTab] = useState('Consumers')
  const [year, setYear] = useState('2026')
  const [selectedUser, setSelectedUser] = useState<UserRecord | null>(null)
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null)
  const [pending, setPending] = useState<{ user: UserRecord; activate: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<Notice>(null)
  const closeToast = useCallback(() => setToast(null), [])
  const roleQuery = tab === 'Admins' ? { 'role:in': 'enterprise,zone-admin' } : { role: 'end-user' }
  const [stats, setStats] = useState({ active: 0, deactivated: 0 })

  useEffect(() => {
    let cancelled = false
    getUserStatus(Number(year), tab === 'Admins' ? 'admins' : 'consumers')
      .then((result) => { if (!cancelled) setStats({ active: result.active, deactivated: result.deactivated }) })
      .catch(() => { /* keep the previous numbers */ })
    return () => { cancelled = true }
  }, [year, tab, refreshKey])

  const chart: ConsumptionPoint[] = [
    { id: 'active', scope: 'enterprise', scopeId: 'all', range: 'year', period: t('pages:status.Active'), value: stats.active, previous: 0 },
    { id: 'inactive', scope: 'enterprise', scopeId: 'all', range: 'year', period: t('pages:status.Deactivated'), value: stats.deactivated, previous: 0 },
  ]

  const confirmStatus = async () => {
    if (!pending) return
    setBusy(true)
    try {
      const result = await setUserActive(pending.user.id, pending.activate)
      const extra = result.metersDeactivated ? t('users.metersAlso', { count: result.metersDeactivated }) : ''
      setToast({ message: t(pending.activate ? 'users.activated' : 'users.deactivated', { name: pending.user.name }) + extra, tone: 'success' })
      setRefreshKey((key) => key + 1)
    } catch (error) {
      setToast({ message: error instanceof ApiError ? error.message : t('common.tryAgain'), tone: 'error' })
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  const columns: TableColumn<UserRecord>[] = [
    { key: 'id', title: t('f.id'), sortable: true }, { key: 'name', title: t('f.name'), sortable: true }, { key: 'email', title: t('f.email') }, { key: 'role', title: t('f.role') },
    { key: 'zoneId', title: t('f.zone'), render: (row) => row.zoneId?.replace('zone-', '') ?? t('f.allZones') }, { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> },
  ]
  const deactivateMessage = pending && !pending.activate
    ? pending.user.role === 'end-user' ? t('users.deactivateCustomer', { name: pending.user.name }) : t('users.deactivateAdmin', { name: pending.user.name })
    : ''
  const statusLabels = { Active: t('pages:status.Active'), Deactivated: t('pages:status.Deactivated') }
  return <>
    <PageHeader title={t('users.title')} subtitle={t('users.subtitle')} />
    <div className="enterprise-user-grid">
      <section className="content-card">
        <div className="chart-head"><div><h2>{t('users.statusTitle')}</h2><p>{t('users.statusSub')}</p></div><select value={year} onChange={(event) => setYear(event.target.value)} aria-label={t('users.year')}><option>2026</option><option>2025</option><option>2024</option></select></div>
        <ChartCard title={t('users.chartTitle')} data={chart} kind="donut" valueLabel={t('users.valueLabel')} />
      </section>
      <section className="content-card">
        <Tabs items={['Admins', 'Consumers']} labels={{ Admins: t('users.tabAdmins'), Consumers: t('users.tabConsumers') }} active={tab} onChange={setTab} />
        <p className="page-subtitle">{tab === 'Admins' ? t('users.adminsNote') : t('users.consumersNote')}</p>
        <DataTable<UserRecord> resource="users" columns={columns} baseQuery={roleQuery} refreshKey={refreshKey} searchField="name" searchLabel={t('users.search')} filterField="status" filterOptions={['Active', 'Deactivated']} filterLabels={statusLabels} sortField="name" rowAction={(user) => <RowActionMenu actions={[{ label: t('common.viewDetails'), onClick: () => setSelectedUser(user) }, { label: t('users.edit'), onClick: () => setEditingUser(user) }, { label: user.status === 'Active' ? t('users.deactivate') : t('users.activate'), onClick: () => setPending({ user, activate: user.status !== 'Active' }) }]} />} />
      </section>
    </div>
    {selectedUser && <Modal title={t('users.details')} onClose={() => setSelectedUser(null)}><div className="detail-grid"><Detail label={t('f.name')} value={selectedUser.name} /><Detail label={t('f.email')} value={selectedUser.email} /><Detail label={t('f.role')} value={selectedUser.role} /><Detail label={t('f.zone')} value={selectedUser.zoneId?.replace('zone-', '') ?? t('f.allZones')} /><Detail label={t('f.status')} value={<StatusBadge status={selectedUser.status} />} /><Detail label={t('f.joined')} value={date(selectedUser.joinedAt)} /></div></Modal>}
    {editingUser && <UserFormModal user={editingUser} onClose={() => setEditingUser(null)} onSaved={(message) => { setEditingUser(null); setRefreshKey((key) => key + 1); setToast({ message, tone: 'success' }) }} />}
    {pending && <ConfirmDialog title={pending.activate ? t('users.activateTitle') : t('users.deactivateTitle')} message={pending.activate ? t('users.activateMsg', { name: pending.user.name }) + (pending.user.role === 'end-user' ? t('users.activateMetersExtra') : '') : deactivateMessage} confirmLabel={pending.activate ? t('common.activate') : t('common.deactivate')} busy={busy} onCancel={() => setPending(null)} onConfirm={confirmStatus} />}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

export function ReportsPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { number } = useFormat()
  const [range, setRange] = useState('Month')
  const [chartDate, setChartDate] = useState('')
  const { points, summary, loading, error } = useZoneReport(range, chartDate)
  const rangeLabel = t(`pages:ranges.${range}`, { defaultValue: range })
  const change = (value: number, previous: number) => (previous > 0 ? `${(((value - previous) / previous) * 100).toFixed(1)}%` : '—')
  return <>
    <PageHeader title={t('reports.title')} subtitle={t('reports.subtitle')} action={<label className="field date-filter">{t('reports.date')}<input type="date" value={chartDate} onChange={(event) => setChartDate(event.target.value)} /></label>} />
    {loading ? <Loader /> : error ? <EmptyState title={t('reports.loadError')} message={error} /> : <>
      <ChartCard title={t('reports.chartTitle', { range: rangeLabel })} data={points} range={range} onRangeChange={setRange} kind="bar" grouped valueLabel={t('reports.valueLabel')} />
      <p className="data-note">{t('reports.note')}</p>
      <div className="section-heading"><div><h2>{t('reports.summary')}</h2><p>{t('reports.summarySub', { range: rangeLabel })}</p></div></div>
      <section className="table-card"><div className="table-scroll"><table>
        <thead><tr><th>{t('f.zone')}</th><th>{t('reports.consumption')}</th><th>{t('reports.previous')}</th><th>{t('reports.change')}</th></tr></thead>
        <tbody>{summary.map((row) => <tr key={row.zoneName}><td><strong>{row.zoneName}</strong></td><td>{number(row.value)} kWh</td><td>{number(row.previous)} kWh</td><td>{change(row.value, row.previous)}</td></tr>)}</tbody>
      </table></div></section>
    </>}
  </>
}

type AlertWithLifecycle = AlertRecord & { updatedBy?: string | null; updatedAt?: string | null; note?: string | null }

export function AlertsPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { short, dateTime } = useFormat()
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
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

  const updateStatus = async (alert: AlertWithLifecycle, nextStatus: 'Acknowledged' | 'Resolved') => {
    if (busy) return
    setBusy(true)
    try {
      await http.patch(`/alerts/${alert.id}/status`, { status: nextStatus, note })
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
    { key: 'zoneName', title: t('f.zone'), sortable: true },
    { key: 'meterId', title: t('f.meter') },
    { key: 'severity', title: t('f.severity'), render: (row) => <StatusBadge status={row.severity} /> },
    { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> },
    { key: 'createdAt', title: t('f.created'), render: (row) => short(row.createdAt) },
  ]
  const baseQuery = status ? { status } : {}
  const severityLabels = { Critical: t('pages:status.Critical'), Warning: t('pages:status.Warning') }
  return <>
    <PageHeader title={t('alerts.title')} subtitle={t('alerts.subtitle')} action={<label className="filter-control"><span>{t('alerts.statusFilter')}</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">{t('f.allStatuses')}</option><option value="Open">{t('pages:status.Open')}</option><option value="Acknowledged">{t('pages:status.Acknowledged', { defaultValue: 'Acknowledged' })}</option><option value="Resolved">{t('pages:status.Resolved')}</option></select></label>} />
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
          <div className="detail-item"><small>{t('f.zone')}</small><strong>{selected.zoneName}</strong></div>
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
              <button type="button" className="button button-secondary" onClick={() => { setSelected(null); navigate(`/enterprise/meters?search=${encodeURIComponent(selected.meterId)}`) }}>{t('zalerts.viewMeter')}</button>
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
              <button type="button" className="button button-secondary" onClick={() => { setSelected(null); navigate(`/enterprise/meters?search=${encodeURIComponent(selected.meterId)}`) }}>{t('zalerts.viewMeter')}</button>
            </div>
          </>
        )}
      </Modal>
    )}
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

// export function AuditLogsPage() {
//   const { t } = useTranslation(['staff', 'pages'])
//   const { dateTime } = useFormat()
//   const [params, setParams] = useSearchParams()
//   const [exporting, setExporting] = useState<'' | 'csv' | 'pdf'>('')
//   const [toast, setToast] = useState<Notice>(null)
//   const closeToast = useCallback(() => setToast(null), [])

//   // The From date lives in the address bar, like the other filters, so a refresh keeps it.
//   const fromParam = params.get('from') ?? ''
//   const date = /^\d{4}-\d{2}-\d{2}$/.test(fromParam) ? fromParam : '2026-11-01'
//   const setDate = (value: string) => setParams((previous) => {
//     const next = new URLSearchParams(previous)
//     if (value) next.set('from', value); else next.delete('from')
//     next.delete('page')
//     return next
//   }, { replace: true })

//   const columns: TableColumn<AuditLog>[] = [
//     { key: 'id', title: t('f.logId'), sortable: true }, { key: 'timestamp', title: t('f.timestamp'),

export function AuditLogsPage() {
  const { t } = useTranslation(['staff', 'pages'])
  const { dateTime } = useFormat()
  const [params, setParams] = useSearchParams()
  const [exporting, setExporting] = useState<'' | 'csv' | 'pdf'>('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [toast, setToast] = useState<Notice>(null)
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

  const columns: TableColumn<AuditLog>[] = [
    { key: 'id', title: t('f.logId'), sortable: true },
    { key: 'timestamp', title: t('f.timestamp'), sortable: true, render: (row) => dateTime(row.timestamp) },
    { key: 'userName', title: t('f.user'), sortable: true },
    { key: 'action', title: t('f.action') },
    { key: 'resource', title: t('f.resource') },
    { key: 'status', title: t('f.status'), render: (row) => <StatusBadge status={row.status} /> },
  ]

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
        setToast({ message: t('audit.noMatch'), tone: 'error' })
        return
      }
      const stamp = new Date().toISOString().slice(0, 10)

      // The files themselves stay in English: they are records, and the PDF font cannot draw Kannada.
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
          setToast({ message: t('audit.tooMany', { count: rows.length }), tone: 'error' })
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
      await http.post('/auditLogs/export', { format, resource: 'Audit logs' }).catch(() => {})
      setRefreshKey((key) => key + 1)
      setToast({ message: t('audit.exported', { count: rows.length, format: format.toUpperCase() }), tone: 'success' })
    } catch {
      setToast({ message: t('audit.failed'), tone: 'error' })
    } finally {
      setExporting('')
    }
  }

  const statusLabels = { Success: t('pages:status.Success'), Failed: t('pages:status.Failed') }
  return <>
    <PageHeader title={t('audit.title')} subtitle={t('audit.subtitle')} action={<><button className="button button-secondary" disabled={exporting !== ''} onClick={() => void exportLogs('csv')}>{exporting === 'csv' ? t('common.exporting') : t('common.exportCsv')}</button><button className="button button-secondary" disabled={exporting !== ''} onClick={() => void exportLogs('pdf')}>{exporting === 'pdf' ? t('common.exporting') : t('common.exportPdf')}</button></>} />
    <div className="section-heading"><div><h2>{t('audit.activity')}</h2><p>{t('audit.activitySub')}</p></div><label className="field date-filter">{t('audit.fromDate')}<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label></div>
    <DataTable<AuditLog> resource="auditLogs" columns={columns} baseQuery={{ 'timestamp:gte': `${date}T00:00:00.000Z` }} refreshKey={refreshKey} searchField="userName" searchLabel={t('audit.search')} filterField="status" filterOptions={['Success', 'Failed']} filterLabels={statusLabels} sortField="-timestamp" />
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

export function SettingsPage() {
  const { t } = useTranslation('staff')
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
  const [toast, setToast] = useState<Notice>(null)
  const closeToast = useCallback(() => setToast(null), [])
  if (loading) return <Loader />
  if (loadError || !data) return <EmptyState title={t('settings.unavailableTitle')} message={loadError || t('settings.unavailableMsg')} />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const retentionValue = Number(retention || data.dataRetentionYears)
    const logoutValue = Number(logout || data.autoLogoutMinutes)
    const auditValue = Number(audit || data.auditRetentionYears)
    const zoneValue = (timeZone || data.timeZone).trim()
    const languageValue = (language || data.language).trim()
    const currencyValue = (currency || data.currency).trim().toUpperCase()
    const next: Record<string, string> = {}
    if (!Number.isInteger(retentionValue) || retentionValue < 1) next.dataRetentionYears = t('settings.errYears')
    if (!Number.isInteger(logoutValue) || logoutValue < 1) next.autoLogoutMinutes = t('settings.errMinutes')
    if (!Number.isInteger(auditValue) || auditValue < 1) next.auditRetentionYears = t('settings.errYears')
    if (!zoneValue) {
      next.timeZone = t('settings.errTimeZone')
    } else {
      try { new Intl.DateTimeFormat('en-IN', { timeZone: zoneValue }) } catch { next.timeZone = t('settings.errTimeZone') }
    }
    if (!languageValue) next.language = t('settings.errLanguage')
    if (!/^[A-Z]{3}$/.test(currencyValue)) {
      next.currency = t('settings.errCurrency')
    } else {
      try { new Intl.NumberFormat('en-IN', { style: 'currency', currency: currencyValue }) } catch { next.currency = t('settings.errCurrency') }
    }
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      await saveEnterpriseSettings('enterprise-default', { dataRetentionYears: retentionValue, autoLogoutMinutes: logoutValue, auditRetentionYears: auditValue, timeZone: zoneValue, language: languageValue, currency: currencyValue, emailEnabled: email ?? data.emailEnabled, smsEnabled: sms ?? data.smsEnabled })
      setToast({ message: t('settings.saved'), tone: 'success' })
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
    <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />
    <div className="content-card"><form className="form-grid" onSubmit={submit} noValidate>
      <div className="form-span"><h2>{t('settings.policies')}</h2><p className="page-subtitle">{t('settings.policiesSub')}</p></div>
      <TextInput label={t('settings.retention')} type="number" value={retention || String(data.dataRetentionYears)} onChange={setRetention} error={errors.dataRetentionYears} />
      <TextInput label={t('settings.autoLogout')} type="number" value={logout || String(data.autoLogoutMinutes)} onChange={setLogout} error={errors.autoLogoutMinutes} />
      <TextInput label={t('settings.auditRetention')} type="number" value={audit || String(data.auditRetentionYears)} onChange={setAudit} error={errors.auditRetentionYears} />
      <div className="form-span settings-block"><h3>{t('settings.localisation')}</h3></div>
      <TextInput label={t('settings.timeZone')} value={timeZone || data.timeZone} onChange={setTimeZone} error={errors.timeZone} />
      <TextInput label={t('settings.language')} value={language || data.language} onChange={setLanguage} error={errors.language} />
      <TextInput label={t('settings.currency')} value={currency || data.currency} onChange={setCurrency} error={errors.currency} />
      <div className="form-span settings-block"><h3>{t('settings.notifDefaults')}</h3><Toggle label={t('settings.email')} checked={email ?? data.emailEnabled} onChange={setEmail} /><Toggle label={t('settings.sms')} checked={sms ?? data.smsEnabled} onChange={setSms} /></div>
      {formError && <p className="field-error form-span" role="alert">{formError}</p>}
      <div className="form-actions"><button type="submit" className="button button-primary" disabled={saving}>{saving ? t('common.saving') : t('settings.save')}</button></div>
    </form></div>
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </>
}

function Detail({ label, value }: { label: string; value: string | ReactNode }) {
  return <div className="detail-item"><small>{label}</small><strong>{value}</strong></div>
}
