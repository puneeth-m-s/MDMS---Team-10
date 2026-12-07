import { useCallback, useEffect, useRef,useState, type FormEvent, type ReactNode } from 'react'
import { Link, useRouteError } from 'react-router-dom'
import { EmptyState, PasswordInput, TextInput, Toggle, Toast, Tabs, Loader } from '../components/ui'
import type { UserRole } from '../types'
import { useAuth } from '../../features/auth/services/AuthContext'
import { ApiError } from '../../services/meterApi'
import { changePassword, getProfile, saveNotifications, saveProfile, type Profile } from '../../services/profileApi'

export function ProfilePage() {
  const { updateUser } = useAuth()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [tab, setTab] = useState('Profile')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [emailAlerts, setEmailAlerts] = useState(false)
  const [smsAlerts, setSmsAlerts] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)
  const closeToast = useCallback(() => setToast(null), [])

  useEffect(() => {
    let cancelled = false
    getProfile()
      .then((p) => {
        if (cancelled) return
        setProfile(p); setName(p.name); setPhone(p.phone ?? ''); setEmailAlerts(p.emailEnabled); setSmsAlerts(p.smsEnabled)
      })
      .catch((e) => { if (!cancelled) setLoadError(e instanceof ApiError ? e.message : 'Could not load your profile.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  const fail = (error: unknown) => {
    if (error instanceof ApiError) {
      setErrors(error.fieldErrors)
      setFormError(Object.keys(error.fieldErrors).length > 0 ? '' : error.message)
    } else {
      setFormError('Something went wrong. Please try again.')
    }
  }

  const run = async (validate: () => Record<string, string>, action: () => Promise<void>) => {
    const next = validate()
    setErrors(next)
    setFormError('')
    if (Object.keys(next).length > 0) return
    setSaving(true)
    try { await action() } catch (error) { fail(error) } finally { setSaving(false) }
  }

  const submitDetails = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void run(
      () => {
        const next: Record<string, string> = {}
        if (name.trim().length < 2) next.name = 'Enter your full name (at least 2 characters).'
        if (!/^\+?[0-9 -]{10,15}$/.test(phone.trim())) next.phone = 'Enter a valid phone number (10 to 15 digits).'
        return next
      },
      async () => {
        const saved = await saveProfile({ name: name.trim(), phone: phone.trim() })
        setProfile(saved); setName(saved.name); setPhone(saved.phone ?? '')
        updateUser({ name: saved.name })
        setToast({ message: 'Profile updated.', tone: 'success' })
      },
    )
  }

  const submitPassword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void run(
      () => {
        const next: Record<string, string> = {}
        if (!current) next.currentPassword = 'Enter your current password.'
        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password)) next.newPassword = 'Use at least 8 characters with an upper-case letter, a lower-case letter and a number.'
        if (password !== confirm) next.confirm = 'The two passwords do not match.'
        return next
      },
      async () => {
        await changePassword({ currentPassword: current, newPassword: password })
        setCurrent(''); setPassword(''); setConfirm('')
        setToast({ message: 'Password changed.', tone: 'success' })
      },
    )
  }

  const submitPrefs = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void run(
      () => ({}),
      async () => {
        const saved = await saveNotifications({ emailEnabled: emailAlerts, smsEnabled: smsAlerts })
        setProfile(saved)
        setToast({ message: 'Notification preferences saved.', tone: 'success' })
      },
    )
  }

  const actions = (label: string) => <div className="form-actions"><button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : label}</button></div>
  const formMessage = formError && <p className="field-error form-span" role="alert">{formError}</p>

  return <div className="profile-page">
    <div className="page-header"><div><p className="eyebrow">YOUR ACCOUNT</p><h1>Profile & Settings</h1><p className="page-subtitle">Manage your account details and preferences.</p></div></div>
    <div className="content-card profile-content">
      <Tabs items={['Profile', 'Security', 'Notifications']} active={tab} onChange={(value) => { setTab(value); setErrors({}); setFormError('') }} />
      {loading ? <Loader />
        : loadError || !profile ? <EmptyState title="Profile unavailable" message={loadError || 'Profile data is unavailable.'} />
        : tab === 'Profile' ? <form className="form-grid" onSubmit={submitDetails} noValidate>
            <p className="page-subtitle form-span">Signed in as {profile.email}. Your email is your login, so it can’t be changed here.</p>
            <TextInput label="Full name" value={name} onChange={setName} error={errors.name} />
            <TextInput label="Phone number" value={phone} onChange={setPhone} error={errors.phone} />
            {formMessage}{actions('Save changes')}
          </form>
        : tab === 'Security' ? <form className="form-grid" onSubmit={submitPassword} noValidate>
            <PasswordInput label="Current password" value={current} onChange={setCurrent} error={errors.currentPassword} />
            <PasswordInput label="New password" value={password} onChange={setPassword} hint="At least 8 characters, with an upper-case letter, a lower-case letter and a number." error={errors.newPassword} />
            <PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} error={errors.confirm} />
            {formMessage}{actions('Update password')}
          </form>
        : <form onSubmit={submitPrefs}>
            <div className="settings-block"><h3>How should we reach you?</h3><p>Choose how you want to receive alerts.</p>
              <Toggle label="Email notifications" checked={emailAlerts} onChange={setEmailAlerts} />
              <Toggle label="SMS notifications" checked={smsAlerts} onChange={setSmsAlerts} /></div>
            {formMessage}{actions('Save preferences')}
          </form>}
    </div>
    {toast && <Toast tone={toast.tone} onClose={closeToast}>{toast.message}</Toast>}
  </div>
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
  return <UtilityFrame code="MAINTENANCE" title="A quick service pause" message="This utility page is available for maintenance notices in Phase 1." actions={<Link className="button button-primary" to="/login">Return to sign in</Link>} />
}

const homeFor: Record<UserRole, string> = { 'end-user': '/user/dashboard', 'zone-admin': '/zone/dashboard', enterprise: '/enterprise/dashboard' }

export function AccessDeniedPage() {
  const { user, logout } = useAuth()
  return <UtilityFrame
    code="ACCESS DENIED"
    title="This area isn’t available"
    message={user ? 'Your account does not have permission to open that page.' : 'Please sign in to continue.'}
    actions={user
      ? <><Link className="button button-primary" to={homeFor[user.role]}>Go to my dashboard</Link><button className="button button-secondary" onClick={logout}>Sign out</button></>
      : <Link className="button button-primary" to="/login">Go to sign in</Link>}
  />
  
}
export function SessionExpiredPage() {
  const { logout } = useAuth()
  const done = useRef(false)
  // The session is cleared here, after the user has already left the protected area, so the route guard never interferes.
  useEffect(() => {
    if (done.current) return
    done.current = true
    logout()
  }, [logout])
  return <UtilityFrame
    code="SESSION EXPIRED"
    title="You were signed out"
    message="For your security you were signed out after a period of inactivity. Sign in again to continue."
    actions={<Link className="button button-primary" to="/login">Sign in again</Link>}
  />
}
