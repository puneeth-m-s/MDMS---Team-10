import { useTranslation } from 'react-i18next'
import { useApiRecord } from './useApi'
import { StatusBadge } from './ui'

type ZoneInfo = { id: string; name: string; status: string }

export function ZoneChip({ zoneId }: { zoneId?: string }) {
  const { t } = useTranslation('pages')
  const { data: zone } = useApiRecord<ZoneInfo>('zones', zoneId ?? '')
  if (!zoneId || !zone) return null
  return <div className="zone-chip"><span>{t('zoneChip.label')}</span><strong>{zone.name}</strong><StatusBadge status={zone.status} /></div>
}