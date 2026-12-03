import { useState } from 'react'
import { fetchAll } from '../../services/fetchAll'
import { ApiError } from '../../services/meterApi'
import { downloadFile, toCsv } from '../utils/csv'
import { summarizeByMeter } from '../utils/reportStats'
import { Modal, TextInput } from './ui'

type MeterOption = { id: string; ownerName: string; zoneName?: string; status: string }
type ReadingRow = { meterId: string; date: string; reading: number; difference: number }

const DAY = 24 * 60 * 60 * 1000

export function ReportModal({ meters, defaultMeterId, defaultFrom, defaultTo, onClose, onDone }: {
  meters: MeterOption[]
  defaultMeterId: string
  defaultFrom: string
  defaultTo: string
  onClose: () => void
  onDone: (message: string) => void
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(defaultMeterId ? [defaultMeterId] : []))
  const [from, setFrom] = useState(defaultFrom)
  const [to, setTo] = useState(defaultTo)
  const [format, setFormat] = useState<'pdf' | 'csv'>('pdf')
  const [find, setFind] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const visible = meters.filter((meter) => `${meter.id} ${meter.ownerName}`.toLowerCase().includes(find.trim().toLowerCase()))
  const toggle = (id: string, on: boolean) => setSelected((current) => { const next = new Set(current); if (on) next.add(id); else next.delete(id); return next })

  const generate = async () => {
    setError('')
    if (selected.size === 0) return setError('Choose at least one meter.')
    if (selected.size > 50) return setError('Choose 50 meters or fewer.')
    if (!from || !to) return setError('Choose both dates.')
    if (from > to) return setError('The start date must be on or before the end date.')
    if ((new Date(to).getTime() - new Date(from).getTime()) / DAY > 366) return setError('Choose a period of 366 days or less.')

    setBusy(true)
    try {
      const readings = await fetchAll<ReadingRow>('readings', { 'meterId:in': [...selected].join(','), 'date:gte': from, 'date:lte': to, _sort: 'date' })
      if (readings.length === 0) { setError('There are no readings for these meters in this period.'); return }
      readings.sort((a, b) => a.meterId.localeCompare(b.meterId) || a.date.localeCompare(b.date))
      const owner = new Map(meters.map((meter) => [meter.id, meter.ownerName]))
      const stamp = new Date().toISOString().slice(0, 10)

      if (format === 'csv') {
        downloadFile(`consumption-report-${stamp}.csv`, toCsv(readings, [
          { header: 'Meter ID', value: (row) => row.meterId },
          { header: 'Owner', value: (row) => owner.get(row.meterId) },
          { header: 'Date', value: (row) => row.date },
          { header: 'Reading (kWh)', value: (row) => row.reading },
          { header: 'Consumption (kWh)', value: (row) => row.difference },
        ]))
      } else {
        if (readings.length > 2000) { setError(`${readings.length} readings is too many for a PDF. Choose fewer meters or a shorter period, or use CSV.`); return }
        const { downloadPdf } = await import('../utils/pdf') // loaded only when a PDF is made
        const zoneName = meters.find((meter) => selected.has(meter.id))?.zoneName
        downloadPdf({
          filename: `consumption-report-${stamp}.pdf`,
          title: 'MDMS consumption report',
          subtitle: `${zoneName ? `Zone: ${zoneName}. ` : ''}Period: ${from} to ${to}. ${selected.size} meter${selected.size === 1 ? '' : 's'}, ${readings.length} daily readings. Generated ${new Date().toLocaleString('en-IN')}.`,
          sections: [
            { heading: 'Summary by meter', head: ['Meter ID', 'Owner', 'Days', 'Total (kWh)', 'Average per day (kWh)', 'Peak day (kWh)'], body: summarizeByMeter(readings).map((s) => [s.meterId, owner.get(s.meterId) ?? '', s.days, s.total.toFixed(1), s.average.toFixed(1), s.peak.toFixed(1)]) },
            { heading: 'Daily readings', head: ['Meter ID', 'Date', 'Reading (kWh)', 'Consumption (kWh)'], body: readings.map((r) => [r.meterId, r.date, r.reading.toLocaleString('en-IN'), r.difference.toFixed(1)]) },
          ],
        })
      }
      onDone(`Report created for ${selected.size} meter${selected.size === 1 ? '' : 's'} (${format.toUpperCase()}).`)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'The report could not be created. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Generate report" onClose={busy ? () => {} : onClose}>
    <p className="page-subtitle">Create a CSV or PDF report of daily consumption for the meters and dates you choose.</p>
    <div className="form-grid">
      <label className="field">From<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
      <label className="field">To<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
      <label className="field form-span">Format<select value={format} onChange={(event) => setFormat(event.target.value as 'pdf' | 'csv')}><option value="pdf">PDF (summary and daily readings)</option><option value="csv">CSV (daily readings)</option></select></label>
    </div>
    <div className="settings-block">
      <h3>Meters ({selected.size} selected)</h3>
      <TextInput label="Find a meter" value={find} onChange={setFind} placeholder="Meter ID or owner" />
      <div className="form-actions">
        <button type="button" className="button button-secondary button-small" onClick={() => setSelected((current) => new Set([...current, ...visible.map((meter) => meter.id)]))}>Select shown</button>
        <button type="button" className="button button-secondary button-small" onClick={() => setSelected(new Set())}>Clear</button>
      </div>
      <div style={{ maxHeight: '28vh', overflow: 'auto' }}>
        {visible.map((meter) => <label className="form-check" key={meter.id} style={{ display: 'flex', gap: 8, padding: '4px 0' }}><input type="checkbox" checked={selected.has(meter.id)} onChange={(event) => toggle(meter.id, event.target.checked)} />{meter.id} · {meter.ownerName}{meter.status === 'Active' ? '' : ' (deactivated)'}</label>)}
        {visible.length === 0 && <p className="page-subtitle">No meters match.</p>}
      </div>
    </div>
    {error && <p className="field-error" role="alert">{error}</p>}
    <div className="modal-actions">
      <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button>
      <button type="button" className="button button-primary" disabled={busy} onClick={() => void generate()}>{busy ? 'Creating…' : `Create ${format.toUpperCase()} report`}</button>
    </div>
  </Modal>
}