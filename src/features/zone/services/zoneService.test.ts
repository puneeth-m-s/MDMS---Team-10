import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getOne } = vi.hoisted(() => ({ getOne: vi.fn() }))
vi.mock('../../../services/dataService', () => ({ getList: vi.fn(), getOne, getPage: vi.fn() }))

import { zoneRecordResources } from './zoneService'

describe('zoneRecordResources', () => {
  beforeEach(() => vi.clearAllMocks())

  it('loads the signed-in zone for the dashboard zone indicator', async () => {
    const zone = { id: 'zone-udupi', name: 'Udupi', status: 'Active' }
    getOne.mockResolvedValue(zone)

    await expect(zoneRecordResources.zones('zone-udupi')).resolves.toEqual(zone)
    expect(getOne).toHaveBeenCalledWith('zones', 'zone-udupi')
  })
})
