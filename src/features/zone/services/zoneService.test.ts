import { afterEach, describe, expect, it, vi } from 'vitest'
import * as dataService from '../../../services/dataService'
import { zoneRecordResources } from './zoneService'

describe('zoneRecordResources', () => {
  afterEach(() => vi.restoreAllMocks())

  it('loads the signed-in zone for the dashboard zone indicator', async () => {
    const zone = { id: 'zone-udupi', name: 'Udupi', status: 'Active' }
    const getOneSpy = vi.spyOn(dataService, 'getOne').mockResolvedValueOnce(zone as never)

    await expect(zoneRecordResources.zones('zone-udupi')).resolves.toEqual(zone)
    expect(getOneSpy).toHaveBeenCalledWith('zones', 'zone-udupi')
  })
})
