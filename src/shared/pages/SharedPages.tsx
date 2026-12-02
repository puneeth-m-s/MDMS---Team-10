import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useRouteError } from 'react-router-dom'
import { EmptyState, PasswordInput, TextInput, Toggle, Toast, Tabs, Loader } from '../components/ui'
import { useApiRecord } from '../components/useApi'
import { useAuth } from '../auth/AuthContext'
import { getList } from '../../services/dataService'
import API from '../../services/http'
import { updateRecord, writeAudit } from '../../services/mutations'
import type { MailRecord, UserRecord } from '../types'

export function ProfilePage() {
  const { user, updateSession } = useAuth()
  const userId = user?.id ?? ''
  const { data, loading, error: loadError } = useApiRecord<UserRecord>('users', userId)
  const [tab, setTab] = useState('Profile')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [emailAlerts, setEmailAlerts] = useState(true)
  const [smsAlerts, setSmsAlerts] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(false)

  useEffect(() => {
    if (!data) return
    setName(data.name); setEmail(data.email); setPhone(data.phone)
    setEmailAlerts(data.emailNotifications); setSmsAlerts(data.smsNotifications)
  }, [data])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(''); setSuccess('')
    if (!data || !user) return
    if (tab === 'Profile') {
      if (!name.trim()) { setError('Full name is required.'); return }
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Enter a valid email address.'); return }
      if (!phone.trim()) { setError('Phone number is required.'); return }
      setSaving(true)
      try {
        const normalizedEmail = email.trim().toLowerCase()
        const duplicate = (await getList<UserRecord>('users', { email: normalizedEmail })).some((record) => record.id !== userId)
        if (duplicate) throw new Error('That email address belongs to another account.')
        await updateRecord<UserRecord>('users', userId, { name: name.trim(), email: normalizedEmail, phone: phone.trim() })
        await writeAudit(user, 'Updated profile', 'User')
        updateSession({ name: name.trim(), email: normalizedEmail })
        setSuccess('Your profile was saved.')
      } catch (caught) { setError(caught instanceof Error ? caught.message : 'Could not save your profile.') }
      finally { setSaving(false) }
    } else if (tab === 'Security') {
      if (!/^(?=.*[A-Z])(?=.*\d).{8,}$/.test(password)) { setError('Use at least 8 characters, including an uppercase letter and a number.'); return }
      if (password !== confirm) { setError('New passwords do not match.'); return }
      setSaving(true)
      try {
        await API.post('/auth/change-password', { currentPassword: current, newPassword: password })
        await writeAudit(user, 'Changed password', 'User')
        setCurrent(''); setPassword(''); setConfirm(''); setSuccess('Your password was changed.')
      } catch (caught) {
        const message = typeof caught === 'object' && caught && 'response' in caught ? (caught as { response?: { data?: { message?: string } } }).response?.data?.message : undefined
        setError(message ?? 'Could not update your password.')
      }
      finally { setSaving(false) }
    } else {
      setSaving(true)
      try {
        await updateRecord<UserRecord>('users', userId, { emailNotifications: emailAlerts, smsNotifications: smsAlerts })
        setSuccess('Notification preferences were saved.')
      } catch { setError('Could not save notification preferences.') }
      finally { setSaving(false) }
    }
    setToast(true)
  }

  if (loading) return <Loader />
  if (loadError || !data) return <EmptyState title="Profile unavailable" message={loadError || 'Profile data is unavailable.'} />
  return <div className="profile-page"><div className="page-header"><div><p className="eyebrow">YOUR ACCOUNT</p><h1>Profile & Settings</h1><p className="page-subtitle">Manage your account details and preferences.</p></div></div><div className="content-card profile-content"><Tabs items={['Profile', 'Security', 'Notifications']} active={tab} onChange={(value) => { setTab(value); setError(''); setSuccess('') }} />{tab === 'Profile' ? <form className="form-grid" onSubmit={submit} noValidate><TextInput label="Full name" value={name} onChange={setName} error={error.startsWith('Full name') ? error : undefined} required /><TextInput label="Email address" value={email} onChange={setEmail} type="email" error={error.startsWith('Enter a valid') || error.startsWith('That email') ? error : undefined} required /><TextInput label="Phone number" value={phone} onChange={setPhone} error={error.startsWith('Phone') ? error : undefined} required /><div className="form-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button></div></form> : tab === 'Security' ? <form className="form-grid" onSubmit={submit} noValidate><PasswordInput label="Current password" value={current} onChange={setCurrent} error={error ? error : undefined} required /><PasswordInput label="New password" value={password} onChange={setPassword} hint="At least 8 characters, one uppercase letter and one number." required /><PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} required /><div className="form-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Updating…' : 'Update password'}</button></div></form> : <form onSubmit={submit}><div className="settings-block"><h3>How should we reach you?</h3><p>These preferences are saved with your account.</p><Toggle label="Email notifications" checked={emailAlerts} onChange={setEmailAlerts} /><Toggle label="SMS notifications" checked={smsAlerts} onChange={setSmsAlerts} /></div><div className="form-actions"><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : 'Save preferences'}</button></div></form>}{error && <p className="field-error" role="alert">{error}</p>}{success && <p className="inline-notice">{success}</p>}</div>{toast && success && <Toast onClose={() => setToast(false)}>{success}</Toast>}</div>
}

function UtilityFrame({ code, title, message, actions }: { code: string; title: string; message: string; actions: ReactNode }) {
  return <div className="utility-page"><div className="utility-card"><div className="utility-code">{code} · MDMS</div><h1>{title}</h1><p>{message}</p><div className="utility-actions">{actions}</div></div></div>
}

export function NotFoundPage() {
  return <UtilityFrame code="404" title="We couldn’t find that page" message="The address may be incorrect, or the page may have moved." actions={<><Link className="button button-primary" to="/login">Go to sign in</Link><button className="button button-secondary" onClick={() => window.history.back()}>Go back</button></>} />
}

export function ErrorPage() {
  const error = useRouteError()
  const title = error instanceof Error ? error.message : 'Something went wrong while opening this page.'
  return <UtilityFrame code="500" title="A server error occurred" message={`${title} The page can be reloaded or you can return to sign in.`} actions={<><button className="button button-primary" onClick={() => window.location.reload()}>Reload page</button><Link className="button button-secondary" to="/login">Back to sign in</Link></>} />
}

export function MaintenancePage() {
  return <UtilityFrame code="MAINTENANCE" title="A quick service pause" message="This utility page is available for maintenance notices." actions={<Link className="button button-primary" to="/login">Return to sign in</Link>} />
}

export function AccessDeniedPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const ownDashboard = user ? `/${user.role === 'enterprise' ? 'enterprise' : user.role === 'zone-admin' ? 'zone' : 'user'}/dashboard` : '/login'
  return <UtilityFrame code="ACCESS DENIED" title="This area isn’t available to your account" message="Your account cannot open that workspace. You can return to your dashboard or sign out." actions={<><Link className="button button-primary" to={ownDashboard}>Return to my workspace</Link><button className="button button-secondary" onClick={() => { logout(); navigate('/login', { replace: true }) }}>Log out</button></>} />
}

export function MailboxPage() {
  const [mails, setMails] = useState<MailRecord[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    if (!import.meta.env.DEV) return
    API.get<MailRecord[]>('/mails', { params: { _sort: '-createdAt' } }).then((response) => setMails(response.data)).catch(() => setError('Start the .NET API to view development email.'))
  }, [])
  if (!import.meta.env.DEV) return <NotFoundPage />
  return <div className="page-content"><div className="page-header"><div><p className="eyebrow">DEVELOPMENT ONLY</p><h1>Mail preview</h1><p className="page-subtitle">Email messages are stored here because SMTP is not configured.</p></div><Link className="button button-secondary" to="/login">Back to sign in</Link></div>{error ? <EmptyState title="Mailbox unavailable" message={error} /> : mails.length ? <div className="mail-list">{mails.map((mail) => <article className="content-card mail-item" key={mail.id}><small>{new Date(mail.createdAt).toLocaleString()}</small><h2>{mail.subject}</h2><p><strong>To:</strong> {mail.to}</p><p>{mail.body}</p><Link className="button button-primary button-small" to={mail.link.replace(window.location.origin, '')}>Open link</Link></article>)}</div> : <EmptyState title="No email in the preview yet" message="Credentials and reset messages will appear here when generated." />}</div>
}
