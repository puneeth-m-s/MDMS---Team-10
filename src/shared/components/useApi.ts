import { useContext, useEffect, useState } from 'react'
import type { Query } from '../../services/dataService'
import { getResourceList, getResourceRecord, getResourcePage } from '../services/resourceRegistry'
import { ServiceFeatureContext } from '../services/ServiceFeatureContext'

const NO_ROWS: unknown[] = [] // one shared empty list, so the value stays the same between renders

export function useApiList<T>(resource: string, query: Query = {}, refreshKey = 0) {
  const feature = useContext(ServiceFeatureContext)
  const queryKey = JSON.stringify(query)
  const key = `${resource}|${queryKey}|${String(feature)}`
  const [state, setState] = useState<{ key: string; data: T[]; failed: boolean }>({ key: '', data: NO_ROWS as T[], failed: false })

  // State is set only when the request finishes, never inside the effect body.
  useEffect(() => {
    let active = true
    getResourceList<T>(resource, JSON.parse(queryKey) as Query, feature)
      .then((rows) => { if (active) setState({ key, data: rows, failed: false }) })
      .catch(() => { if (active) setState((previous) => ({ key, data: previous.data, failed: true })) })
    return () => { active = false }
  }, [resource, queryKey, feature, key, refreshKey])

  const settled = state.key === key
  // `data` keeps the last loaded rows while a new query loads, exactly as before.
  return { data: state.data, loading: !settled, error: settled && state.failed ? 'Data could not be loaded. Check that the API is running.' : '' }
}

export function useApiRecord<T>(resource: string, id: string, refreshKey = 0) {
  const feature = useContext(ServiceFeatureContext)
  const key = `${resource}|${id}|${String(feature)}`
  const [state, setState] = useState<{ key: string; data: T | null; failed: boolean }>({ key: '', data: null, failed: false })

  // State is set only when the request finishes, never inside the effect body.
  useEffect(() => {
    let active = true
    getResourceRecord<T>(resource, id, feature)
      .then((record) => { if (active) setState({ key, data: record, failed: false }) })
      .catch(() => { if (active) setState((previous) => ({ key, data: previous.data, failed: true })) })
    return () => { active = false }
  }, [resource, id, feature, key, refreshKey])

  const settled = state.key === key // the answer belongs to the record being asked for now
  return { data: settled ? state.data : null, loading: !settled, error: settled && state.failed ? 'This record could not be found.' : '' }
}

export function useCount(resource: string, query: Query = {}, refreshKey = 0) {
  const feature = useContext(ServiceFeatureContext)
  const queryKey = JSON.stringify(query)
  const [count, setCount] = useState(0)
  useEffect(() => {
    let active = true
    getResourcePage<unknown>(resource, { ...JSON.parse(queryKey) as Query, _page: 1, _per_page: 1 }, feature).then((page) => { if (active) setCount(page.items) }).catch(() => { if (active) setCount(0) })
    return () => { active = false }
  }, [resource, queryKey, feature, refreshKey])
  return count
}
