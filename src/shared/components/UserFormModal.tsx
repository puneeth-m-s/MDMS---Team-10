import { useState, type FormEvent } from 'react'
import { ApiError } from '../../services/meterApi'
import { createCustomer, updateUser } from '../../services/userApi'
import { Modal, TextInput } from './ui'

type UserLike = { id: string; name: string; email: string; phone: string }

// Add a customer (no user; Zone admin only) or edit any user the caller may manage.
export function UserFormModal({ user, onClose, onSaved }: { user?: UserLike; onClose: () => void; onSaved: (message: string, tone?: 'success' | 'error') => void }) {
  const [name, setName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (name.trim().length < 2) next.name = 'Enter the full name (at least 2 characters).'
    if (!email.trim()) next.email = 'Email address is required.'
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = 'Enter a valid email address.'
    if (!phone.trim()) next.phone = 'Phone number is required.'
    else if (!/^\+?[0-9 -]{10,15}$/.test(phone.trim())) next.phone = 'Enter a valid phone number (10 to 15 digits).'
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return

    setSaving(true)
    try {
      const input = { name: name.trim(), email: email.trim(), phone: phone.trim() }
      if (user) {
        await updateUser(user.id, input)
        onSaved(`${input.name} updated.`)
      } else {
        const created = await createCustomer(input)
        if (created.emailSent) onSaved(`${created.name} added. Login details were emailed to ${created.email}.`)
        else onSaved(`${created.name} was added, but the login email could not be sent.`, 'error')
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

  return <Modal title={user ? 'Edit user' : 'Add customer'} onClose={onClose}>
    <p className="page-subtitle">{user ? `User ${user.id}` : 'The customer receives an email with their login and a temporary password.'}</p>
    <form className="form-grid" onSubmit={submit} noValidate>
      <TextInput label="Full name" value={name} onChange={setName} placeholder="e.g. Ananya Rao" error={errors.name} />
      <TextInput label="Email address" value={email} onChange={setEmail} type="email" placeholder="name@example.com" error={errors.email} />
      <TextInput label="Phone number" value={phone} onChange={setPhone} placeholder="10-digit mobile number" error={errors.phone} />
      {formError && <p className="field-error form-span" role="alert">{formError}</p>}
      <div className="form-actions">
        <button type="button" className="button button-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        <button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : user ? 'Save changes' : 'Add customer'}</button>
      </div>
    </form>
  </Modal>
}