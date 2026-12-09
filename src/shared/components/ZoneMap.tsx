import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet'
import { latLngBounds, type LatLngTuple } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { getZoneMap, type ZoneMapRow } from '../../services/mapApi'
import { EmptyState, Loader } from './ui'

// Zooms the map so every zone marker is visible (the zones can be far apart).
function FitBounds({ points }: { points: LatLngTuple[] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length === 0) return
    if (points.length === 1) { map.setView(points[0], 10); return }
    map.fitBounds(latLngBounds(points), { padding: [50, 50] })
  }, [map, points])
  return null
}

const colour = (row: ZoneMapRow) => (row.status !== 'Active' ? '#7b8a82' : row.criticalAlerts > 0 ? '#d64545' : '#14845f')
const monthName = (month: string) => new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })

export function ZoneMap({ refreshKey = 0 }: { refreshKey?: number }) {
  const [rows, setRows] = useState<ZoneMapRow[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let active = true
    getZoneMap()
      .then((data) => { if (active) { setRows(data); setFailed(false) } })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [refreshKey])

  const located = useMemo(() => (rows ?? []).filter((row) => row.latitude != null && row.longitude != null), [rows])
  const points = useMemo<LatLngTuple[]>(() => located.map((row) => [row.latitude as number, row.longitude as number]), [located])

  if (failed && !rows) return <EmptyState title="Could not load zones" message="Check that the API is running." />
  if (!rows) return <Loader />

  const missing = rows.length - located.length
  return <>
    <div className="zone-map">
      <MapContainer center={[20.5, 78.9]} zoom={5} scrollWheelZoom={false} style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <FitBounds points={points} />
        {located.map((row) => <CircleMarker key={row.zoneId} center={[row.latitude as number, row.longitude as number]} radius={12} pathOptions={{ color: '#0b3d2b', weight: 2, fillColor: colour(row), fillOpacity: 0.85 }}>
          <Tooltip direction="top" offset={[0, -10]}>
            <div style={{ fontSize: 12, lineHeight: 1.4 }}>
              <strong>{row.zoneName}</strong>
              <div>Customers: {row.users.toLocaleString('en-IN')} · {row.monthKwh.toLocaleString('en-IN')} kWh</div>
              <div>Critical alerts: {row.criticalAlerts}</div>
            </div>
          </Tooltip>
          <Popup>
            <div style={{ minWidth: 180, fontSize: 13, lineHeight: 1.6 }}>
              <strong style={{ fontSize: 15 }}>{row.zoneName}</strong>
              <div style={{ color: '#4f6258' }}>{row.location}{row.status !== 'Active' ? ' · Deactivated' : ''}</div>
              <div style={{ marginTop: 6 }}>Customers: <strong>{row.users.toLocaleString('en-IN')}</strong></div>
              <div>{monthName(row.month)}: <strong>{row.monthKwh.toLocaleString('en-IN')} kWh</strong></div>
              <div>Critical alerts: <strong style={{ color: row.criticalAlerts > 0 ? '#d64545' : undefined }}>{row.criticalAlerts}</strong></div>
              <div style={{ marginTop: 6 }}><Link to={`/enterprise/zones/${row.zoneId}`}>View zone →</Link></div>
            </div>
          </Popup>
        </CircleMarker>)}
      </MapContainer>
    </div>
    <p className="data-note">Green: no open critical alerts. Red: open critical alerts. Grey: deactivated zone.{missing > 0 ? ` ${missing} zone${missing === 1 ? ' has' : 's have'} no coordinates yet. Add them from Zone management → Edit zone.` : ''}</p>
  </>
}