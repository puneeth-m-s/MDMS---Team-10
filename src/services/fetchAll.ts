import { getPage, type Query } from './dataService'

// Reads every page of a resource, so exports include all matching rows and not only the visible page.
export async function fetchAll<T>(resource: string, query: Query = {}): Promise<T[]> {
  const rows: T[] = []
  for (let page = 1; page <= 200; page++) {
    const result = await getPage<T>(resource, { ...query, _page: page, _per_page: 100 })
    rows.push(...result.data)
    if (!result.next || page >= result.pages) break
  }
  return rows
}