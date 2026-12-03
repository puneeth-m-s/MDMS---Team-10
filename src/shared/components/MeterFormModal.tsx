import { useState, type FormEvent } from 'react'
import { ApiError, createMeter, updateMeter } from '../../services/meterApi'
import { Modal, SelectInput, TextInput } from './ui'
import { useApiList } from './useApi'

type MeterLike = { id: string; ownerId: string; address: string; tariffCategory: string }
type CustomerOption = { id: string; name: string }

// Add (no meter) or edit (meter given). The owner must be a customer of zoneId.
export function MeterFormModal({ meter, zoneId, onClose, onSaved }: { meter?: MeterLike; zoneId: string; onClose: () => void; onSaved: (message: string) => void }) {
  const { data: users } = useApiList<CustomerOption>('users', { zoneId, role: 'end-user', status: 'Active', _sort: 'name' })
  const [ownerId, setOwnerId] = useState(meter?.ownerId ?? '')
  const [address, setAddress] = useState(meter?.address ?? '')
  const [tariff, setTariff] = useState(meter?.tariffCategory ?? 'Domestic')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (!ownerId) next.ownerId = 'Select a customer.'
    if (address.trim().length < 5) next.address = 'Enter the service address (at least 5 characters).'
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      const input = { ownerId, tariffCategory: tariff, address: address.trim() }
      if (meter) {
        await updateMeter(meter.id, input)
        onSaved(`Meter ${meter.id} updated.`)
      } else {
        const created = await createMeter(input)
        onSaved(`Meter ${created.id} added.`)
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.fieldErrors)
        const hasFields = Object.keys(error.fieldErrors).some((key) => key !== 'zone')
        setFormError(error.fieldErrors.zone ?? (hasFields ? '' : error.message))
      } else {
        setFormError('Something went wrong. Please try again.')
      }
      setSaving(false)
    }
  }

  return <Modal title={meter ? 'Edit meter' : 'Add meter'} onClose={onClose}>
    <p className="page-subtitle">{meter ? `Meter ${meter.id}` : 'Assign a new meter to a customer in your zone. The meter ID is created automatically.'}</p>
    <form className="form-grid" onSubmit={submit} noValidate>
      <SelectInput label="Customer" value={ownerId} onChange={setOwnerId} options={[{ label: 'Select customer', value: '' }, ...users.map((user) => ({ label: user.name, value: user.id }))]} error={errors.ownerId} />
      <TextInput label="Service address" value={address} onChange={setAddress} placeholder="Street and locality" error={errors.address} />
      <SelectInput label="Tariff category" value={tariff} onChange={setTariff} options={[{ label: 'Domestic', value: 'Domestic' }, { label: 'Commercial', value: 'Commercial' }]} error={errors.tariffCategory} />
      {formError && <p className="field-error form-span" role="alert">{formError}</p>}
      <div className="form-actions">
        <button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : meter ? 'Save changes' : 'Add meter'}</button>
      </div>
    </form>
  </Modal>
}