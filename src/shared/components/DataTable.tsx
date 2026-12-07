import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Query } from '../../services/dataService'
import { getResourcePage } from '../services/resourceRegistry'
import type { PageResult } from '../types'
import { EmptyState, Pagination, Skeleton } from './ui'
import { ServiceFeatureContext } from '../services/ServiceFeatureContext'
import { useTranslation } from 'react-i18next'
import '../i18n'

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
  refreshKey?: number
  // Only needed when two tables share one page: gives each its own address-bar keys, e.g. "a_" gives a_page, a_q.
  paramPrefix?: string
}

export function DataTable<T extends { id: string }>({ resource, columns, searchField, searchLabel = 'Search', filterField, filterOptions, filterLabels = {}, sortField, rowAction, baseQuery = {}, selectable = false, onSelectionChange, refreshKey = 0, paramPrefix = '' }: DataTableProps<T>) {
  const { t } = useTranslation()
  const feature = useContext(ServiceFeatureContext)
  const [params, setParams] = useSearchParams()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [result, setResult] = useState<PageResult<T> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const baseQueryKey = JSON.stringify(baseQuery)

  // Table state lives in the address bar, so a refresh or the Back button keeps it.
  const keys = { page: `${paramPrefix}page`, q: `${paramPrefix}q`, filter: `${paramPrefix}filter`, sort: `${paramPrefix}sort` }
  const page = Math.max(1, Math.floor(Number(params.get(keys.page))) || 1)
  const search = params.get(keys.q) ?? ''
  const rawFilter = params.get(keys.filter) ?? ''
  const filter = filterOptions?.includes(rawFilter) ? rawFilter : ''
  const rawSort = params.get(keys.sort) ?? ''
  const sort = /^-?[A-Za-z0-9_.]+$/.test(rawSort) ? rawSort : (sortField ?? '')
  const [searchText, setSearchText] = useState(search) // the box keeps its own text so typing never jumps

  const update = (changes: Record<string, string | null>) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      for (const [key, value] of Object.entries(changes)) {
        if (value === null || value === '') next.delete(key)
        else next.set(key, value)
      }
      return next
    }, { replace: true })
  }

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      setError('')
      const query: Query = { ...(JSON.parse(baseQueryKey) as Query), _page: page, _per_page: 8 }
      if (sort) query._sort = sort
      if (search.trim() && searchField) query[`${searchField}:contains`] = search.trim()
      if (filter && filterField) query[filterField] = filter
      getResourcePage<T>(resource, query, feature).then((data) => { if (active) setResult(data) }).catch(() => { if (active) setError('Could not load this data. Check that the API is running.') }).finally(() => { if (active) setLoading(false) })
    }, 180)
    return () => { active = false; window.clearTimeout(timer) }
  }, [resource, page, search, filter, sort, searchField, filterField, baseQueryKey, feature, refreshKey])

  // Go back to page 1 when the data scope changes (for example another tab), but not on first load,
  // otherwise a refresh would always throw the saved page away.
  const scopeKey = `${resource}|${baseQueryKey}`
  const lastScope = useRef(scopeKey)
  useEffect(() => {
    if (lastScope.current === scopeKey) return
    lastScope.current = scopeKey
    update({ [keys.page]: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey])

  // A saved page number that no longer exists (data changed) falls back to page 1.
  useEffect(() => {
    if (result && result.pages > 0 && page > result.pages) update({ [keys.page]: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, page])

  const changeSort = (field: string) => update({ [keys.sort]: sort === field ? `-${field}` : field, [keys.page]: null })
  const goToPage = (next: number) => update({ [keys.page]: next <= 1 ? null : String(next) })
  const rows = result?.data ?? []
  const totalPages = result?.pages ?? 0
  const visibleIds = rows.map((row) => row.id)
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id))
  const updateSelection = (ids: string[]) => { setSelectedIds(ids); onSelectionChange?.(ids) }
  const selectVisible = (checked: boolean) => updateSelection(checked ? [...new Set([...selectedIds, ...visibleIds])] : selectedIds.filter((id) => !visibleIds.includes(id)))

  return <section className="table-card">
    <div className="table-tools">
      {searchField && <label className="search-control"><span aria-hidden="true">{t('common.search')}</span><input aria-label={searchLabel} placeholder={searchLabel} value={searchText} onChange={(event) => { setSearchText(event.target.value); update({ [keys.q]: event.target.value, [keys.page]: null }) }} /></label>}
      {filterField && filterOptions && <label className="filter-control"><span>{t('common.filter')}</span><select aria-label={`Filter by ${filterField}`} value={filter} onChange={(event) => update({ [keys.filter]: event.target.value, [keys.page]: null })}><option value="">{t('common.all')}</option>{filterOptions.map((option) => <option value={option} key={option}>{filterLabels[option] ?? option}</option>)}</select></label>}
    </div>
    {loading ? <div className="table-loading"><Skeleton rows={5} /></div> : error ? <EmptyState title="Could not load data" message={error} /> : rows.length === 0 ? <EmptyState /> : <>
      <div className="table-scroll"><table><thead><tr>{selectable && <th><input type="checkbox" aria-label="Select current page" checked={allVisibleSelected} onChange={(event) => selectVisible(event.target.checked)} /></th>}{columns.map((column) => <th key={String(column.key)}>{column.sortable ? <button type="button" className="sort-button" onClick={() => changeSort(String(column.key))}>{column.title}<span>{sort === column.key ? ' ↑' : sort === `-${String(column.key)}` ? ' ↓' : ' ↕'}</span></button> : column.title}</th>)}{rowAction && <th>{t('common.actions')}</th>}</tr></thead>
        <tbody>{rows.map((row) => <tr key={row.id}>{selectable && <td><input type="checkbox" aria-label={`Select ${row.id}`} checked={selectedIds.includes(row.id)} onChange={(event) => updateSelection(event.target.checked ? [...selectedIds, row.id] : selectedIds.filter((id) => id !== row.id))} /></td>}{columns.map((column) => <td key={String(column.key)}>{column.render ? column.render(row) : String(row[column.key as keyof T] ?? '—')}</td>)}{rowAction && <td>{rowAction(row)}</td>}</tr>)}</tbody>
      </table></div>
      <Pagination page={page} pages={totalPages} hasNext={Boolean(result?.next)} onPrevious={() => goToPage(page - 1)} onNext={() => goToPage(page + 1)} />
    </>}
  </section>
}
