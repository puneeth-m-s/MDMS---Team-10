import { useState } from 'react'
import { ApiError } from '../../services/meterApi'
import type { ImportOutcome, ImportValidation } from '../../services/importApi'
import { Modal } from './ui'
import { downloadFile, parseCsv, toCsv } from '../utils/csv'

type Column = { key: string; label: string; required: boolean }
type Row = Record<string, string>

type Props = {
  title: string
  noun: string
  intro: string
  columns: Column[]
  example: string[]
  validate: (rows: Row[]) => Promise<ImportValidation>
  run: (rows: Row[]) => Promise<ImportOutcome>
  onClose: () => void
  onDone: (message: string) => void
}

const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.')

export function CsvImportModal({ title, noun, intro, columns, example, validate, run, onClose, onDone }: Props) {
  const [rows, setRows] = useState<Row[]>([])
  const [validation, setValidation] = useState<ImportValidation | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const downloadTemplate = () =>
    downloadFile(`${noun}-import-template.csv`, toCsv([example], columns.map((column, index) => ({ header: column.key, value: (row: string[]) => row[index] }))))

  const onFile = async (file: File | undefined) => {
    setError('')
    if (!file) return
    if (!/\.csv$/i.test(file.name)) { setError('Choose a .csv file.'); return }
    if (file.size > 1_000_000) { setError('The file is larger than 1 MB.'); return }

    const table = parseCsv(await file.text()).filter((cells) => cells.some((cell) => cell.trim() !== ''))
    if (table.length < 2) { setError('The file needs a header row and at least one data row.'); return }
    const header = table[0].map((name) => name.trim().toLowerCase())
    const missing = columns.filter((column) => column.required && !header.includes(column.key.toLowerCase()))
    if (missing.length > 0) { setError(`Missing column${missing.length === 1 ? '' : 's'}: ${missing.map((column) => column.key).join(', ')}. Download the template to see the format.`); return }

    const data = table.slice(1).map((cells) => Object.fromEntries(columns.map((column) => {
      const index = header.indexOf(column.key.toLowerCase())
      return [column.key, index >= 0 ? (cells[index] ?? '').trim() : '']
    })))
    if (data.length > 500) { setError('Import 500 rows or fewer at a time.'); return }

    setBusy(true)
    try {
      setRows(data)
      setValidation(await validate(data))
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  const doImport = async () => {
    setBusy(true)
    setError('')
    try {
      const outcome = await run(rows)
    onDone(`${outcome.created} ${noun}${outcome.created === 1 ? '' : 's'} imported.${outcome.skipped ? ` ${outcome.skipped} row${outcome.skipped === 1 ? '' : 's'} skipped because of errors.` : ''}${outcome.emailsFailed ? ` ${outcome.emailsFailed} login email${outcome.emailsFailed === 1 ? '' : 's'} could not be sent.` : ''}`)
    } catch (e) {
      setError(messageOf(e))
      setBusy(false)
    }
  }

  return <Modal title={title} onClose={busy ? () => {} : onClose}>
    {!validation ? <>
      <p className="page-subtitle">{intro}</p>
      <p className="page-subtitle">Columns: {columns.map((column) => `${column.key}${column.required ? '' : ' (optional)'}`).join(', ')}.</p>
      <div className="form-actions">
        <button type="button" className="button button-secondary" onClick={downloadTemplate}>Download template</button>
      </div>
      <label className="field"><span>Choose a CSV file</span><input type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => void onFile(event.target.files?.[0])} /></label>
      {busy && <p className="page-subtitle">Checking every row…</p>}
      {error && <p className="field-error" role="alert">{error}</p>}
    </> : <>
      <p className="page-subtitle"><strong>{validation.total}</strong> rows: <strong>{validation.valid}</strong> ready, <strong>{validation.invalid}</strong> with errors. Rows with errors are skipped.</p>
      <div className="table-scroll" style={{ maxHeight: '45vh', overflow: 'auto' }}>
        <table>
          <thead><tr><th>Row</th>{columns.map((column) => <th key={column.key}>{column.label}</th>)}<th>Result</th></tr></thead>
          <tbody>{validation.rows.map((result, index) => <tr key={result.row}>
            <td>{result.row}</td>
            {columns.map((column) => <td key={column.key}>{rows[index]?.[column.key] || '—'}</td>)}
            <td>{result.ok ? '✓ Ready' : <span className="field-error">{Object.values(result.errors).join(' ')}</span>}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="button button-secondary" disabled={busy} onClick={() => { setValidation(null); setRows([]); setError('') }}>Choose another file</button>
        <button type="button" className="button button-primary" disabled={busy || validation.valid === 0} onClick={() => void doImport()}>{busy ? 'Importing…' : `Import ${validation.valid} ${noun}${validation.valid === 1 ? '' : 's'}`}</button>
      </div>
    </>}
  </Modal>
}