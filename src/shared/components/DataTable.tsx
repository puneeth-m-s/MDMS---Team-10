import { useContext, useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Query } from '../../services/dataService'
import { getResourceList, getResourcePage } from '../services/resourceRegistry'
import type { PageResult } from '../types'
import { EmptyState, Pagination, Skeleton } from './ui'
import { ServiceFeatureContext } from '../services/ServiceFeatureContext'
import { DATA_CHANGED_EVENT } from '../../services/mutations'
import { downloadCsv } from '../utils/csv'
import { useLanguage } from '../i18n/LanguageContext'

export interface TableColumn<T> {
  key: keyof T | string
  title: string
  render?: (row: T) => ReactNode
  sortable?: boolean
}

interface DataTableProps<T> {
  resource: string
  columns: TableColumn<T>[]
  searchField?: string
  searchLabel?: string
  filterField?: string
  filterOptions?: string[]
  filterLabels?: Record<string, string>
  sortField?: string
  rowAction?: (row: T) => ReactNode
  baseQuery?: Query
  selectable?: boolean
  onSelectionChange?: (ids: string[]) => void
  onBulkAction?: (ids: string[]) => void | Promise<void>
  bulkActionLabel?: string
  exportCsv?: boolean
  exportFilename?: string
}

export function DataTable<T extends { id: string }>({ resource, columns, searchField, searchLabel = 'Search', filterField, filterOptions, filterLabels = {}, sortField, rowAction, baseQuery = {}, selectable = false, onSelectionChange, onBulkAction, bulkActionLabel = 'Deactivate selected', exportCsv = false, exportFilename }: DataTableProps<T>) {
  const { t } = useLanguage()
  const feature = useContext(ServiceFeatureContext)
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = useState(() => Math.max(1, Number(searchParams.get('_page')) || 1))
  const [search, setSearch] = useState(() => searchField ? searchParams.get(`${searchField}:contains`) ?? '' : '')
  const [filter, setFilter] = useState(() => filterField ? searchParams.get(filterField) ?? '' : '')
  const [sort, setSort] = useState(() => searchParams.get('_sort') ?? sortField ?? '')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [result, setResult] = useState<PageResult<T> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const baseQueryKey = JSON.stringify(baseQuery)

  useEffect(() => {
    const next = new URLSearchParams(searchParams)
    next.set('_page', String(page))
    if (sort) next.set('_sort', sort)
    else next.delete('_sort')
    if (searchField) {
      next.delete(`${searchField}:contains`)
      if (search.trim()) next.set(`${searchField}:contains`, search.trim())
    }
    if (filterField) {
      next.delete(filterField)
      if (filter) next.set(filterField, filter)
    }
    const current = searchParams.toString()
    if (next.toString() !== current) setSearchParams(next, { replace: true })
  }, [page, search, filter, sort, searchField, filterField, searchParams, setSearchParams])

  useEffect(() => {
    let active = true
    const load = () => {
      setLoading(true)
      setError('')
      const query: Query = { ...(JSON.parse(baseQueryKey) as Query), _page: page, _per_page: 8 }
      if (sort) query._sort = sort
      if (search.trim() && searchField) query[`${searchField}:contains`] = search.trim()
      if (filter && filterField) query[filterField] = filter
      getResourcePage<T>(resource, query, feature).then((data) => { if (active) setResult(data) }).catch(() => { if (active) setError('Could not load this data. Check that the .NET API is running.') }).finally(() => { if (active) setLoading(false) })
    }
    const timer = window.setTimeout(load, 180)
    window.addEventListener(DATA_CHANGED_EVENT, load)
    return () => { active = false; window.clearTimeout(timer); window.removeEventListener(DATA_CHANGED_EVENT, load) }
  }, [resource, page, search, filter, sort, searchField, filterField, baseQueryKey, feature])

  const exportRows = async () => {
    const query: Query = { ...(JSON.parse(baseQueryKey) as Query) }
    if (sort) query._sort = sort
    if (search.trim() && searchField) query[`${searchField}:contains`] = search.trim()
    if (filter && filterField) query[filterField] = filter
    const rows = await getResourceList<T>(resource, query, feature)
    downloadCsv(exportFilename ?? `${resource}.csv`, columns.map((column) => column.title), rows.map((row) => columns.map((column) => row[column.key as keyof T])))
  }

  const changeSort = (field: string) => { setSort((current) => current === field ? `-${field}` : field); setPage(1) }
  const rows = result?.data ?? []
  const totalPages = result?.pages ?? 0
  const visibleIds = rows.map((row) => row.id)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))
  const updateSelection = (ids: string[]) => { setSelectedIds(ids); onSelectionChange?.(ids) }
  const selectVisible = (checked: boolean) => updateSelection(checked ? [...new Set([...selectedIds, ...visibleIds])] : selectedIds.filter((id) => !visibleIds.includes(id)))

  useEffect(() => { setPage(1); setSelectedIds([]) }, [resource, baseQueryKey])

  return <section className="table-card">
    <div className="table-tools">
      {searchField && <label className="search-control"><span aria-hidden="true">{t('Search')}</span><input aria-label={t(searchLabel)} placeholder={t(searchLabel)} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} /></label>}
      {filterField && filterOptions && <label className="filter-control"><span>{t('Filter')}</span><select aria-label={`${t('Filter')} ${filterField}`} value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1) }}><option value="">{t('All')}</option>{filterOptions.map((option) => <option value={option} key={option}>{t(filterLabels[option] ?? option)}</option>)}</select></label>}
      {exportCsv && <button type="button" className="button button-secondary button-small" onClick={() => void exportRows()}>{t('Export CSV')}</button>}
      {onBulkAction && selectedIds.length > 0 && <button type="button" className="button button-secondary button-small" onClick={() => { void onBulkAction(selectedIds); updateSelection([]) }}>{t(bulkActionLabel)} ({selectedIds.length})</button>}
    </div>
    {loading ? <div className="table-loading"><Skeleton rows={5} /></div> : error ? <EmptyState title="Could not load data" message={error} /> : rows.length === 0 ? <EmptyState /> : <>
      <div className="table-scroll"><table><thead><tr>{selectable && <th><input type="checkbox" aria-label="Select current page" checked={allVisibleSelected} onChange={(event) => selectVisible(event.target.checked)} /></th>}{columns.map((column) => <th key={String(column.key)}>{column.sortable ? <button type="button" className="sort-button" onClick={() => changeSort(String(column.key))}>{t(column.title)}<span>{sort === column.key ? ' ↑' : sort === `-${String(column.key)}` ? ' ↓' : ' ↕'}</span></button> : t(column.title)}</th>)}{rowAction && <th>{t("Actions")}</th>}</tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>{selectable && <td><input type="checkbox" aria-label={`Select ${row.id}`} checked={selectedIds.includes(row.id)} onChange={(event) => updateSelection(event.target.checked ? [...selectedIds, row.id] : selectedIds.filter((id) => id !== row.id))} /></td>}{columns.map((column) => <td key={String(column.key)}>{column.render ? column.render(row) : String(row[column.key as keyof T] ?? '—')}</td>)}{rowAction && <td>{rowAction(row)}</td>}</tr>)}</tbody>
      </table></div>
      <Pagination page={page} pages={totalPages} hasNext={Boolean(result?.next)} onPrevious={() => setPage(page - 1)} onNext={() => setPage(page + 1)} />
    </>}
  </section>
}
