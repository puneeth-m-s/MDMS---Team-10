import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import API from '../../../services/http'
import { PasswordInput, TextInput } from '../../../shared/components/ui'
import { useAuth, dashboardForRole } from '../../../shared/auth/AuthContext'

function AuthBrand() {
  return <div className="auth-brand"><span className="brand-mark">M</span><span>MDMS</span></div>
}

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [saving, setSaving] = useState(false)
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (user) navigate(dashboardForRole(user.role), { replace: true })
  }, [user, navigate])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedEmail = email.trim().toLowerCase()
    const next = {
      email: !normalizedEmail ? 'Email address is required.' : !/^\S+@\S+\.\S+$/.test(normalizedEmail) ? 'Enter a valid email address.' : '',
      password: !password ? 'Password is required.' : '',
    }
    setErrors(next)
    setError('')
    if (next.email || next.password) return
    setSaving(true)
    const result = await login(normalizedEmail, password, remember)
    setSaving(false)
    if (!result.ok) { setError(result.error); return }
    const from = (location.state as { from?: string } | null)?.from
    navigate(from || dashboardForRole(result.user.role), { replace: true })
  }

  return <div className="auth-page"><div className="auth-wrap"><AuthBrand /><section className="auth-card"><p className="eyebrow">WELCOME BACK</p><h1>Sign in to Meterwise</h1><p>Use your registered account to open your workspace.</p><form className="auth-form" onSubmit={submit} noValidate><TextInput label="Email address" value={email} onChange={setEmail} type="email" placeholder="you@example.com" autoComplete="email" error={errors.email} required /><PasswordInput label="Password" value={password} onChange={setPassword} error={errors.password} /><div className="auth-options"><label className="form-check"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />Remember me</label><Link className="text-button" to="/forgot-password">Forgot password?</Link></div>{error && <p className="field-error" role="alert">{error}</p>}<button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Signing in…' : 'Sign in'}</button></form><div className="auth-foot"><span>Access is limited to your assigned workspace.</span></div></section></div></div>
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [mailPreviewAvailable, setMailPreviewAvailable] = useState(false)
  const normalizedEmail = email.trim().toLowerCase()

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) { setError('Enter a valid email address.'); return }
    setError('')
    setSaving(true)
    try {
      const response = await API.post<{ mailPreviewAvailable: boolean }>('/auth/forgot-password', { email: normalizedEmail })
      setMailPreviewAvailable(import.meta.env.DEV && response.data.mailPreviewAvailable)
      setSent(true)
    } catch {
      setError('The recovery service is unavailable. Please try again.')
    } finally { setSaving(false) }
  }

  return <div className="auth-page"><div className="auth-wrap"><AuthBrand /><section className="auth-card">{sent ? <div className="check-email"><div className="email-mark">✉</div><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Check your email</h1><p>If an account exists for <strong>{normalizedEmail}</strong>, a password reset link will be sent.</p>{mailPreviewAvailable && <Link className="button button-primary" to="/dev/mailbox">Open development mail preview</Link>}<div className="auth-foot"><Link className="text-button" to="/login">← Back to Login</Link></div></div> : <><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Forgot password?</h1><p>Enter the email address associated with your account.</p><form className="auth-form" onSubmit={send} noValidate><TextInput label="Email address" value={email} onChange={setEmail} type="email" placeholder="you@example.com" autoComplete="email" error={error} required /><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Sending…' : 'Send reset link'}</button></form><div className="auth-foot"><Link className="text-button" to="/login">← Back to Login</Link></div></>}</section></div></div>
}

export function ResetPasswordPage() {
  const { token = '' } = useParams()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState(false)
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!/^(?=.*[A-Z])(?=.*\d).{8,}$/.test(password)) { setError('Use at least 8 characters, including an uppercase letter and a number.'); return }
    if (password !== confirm) { setError('Passwords do not match.'); return }
    setSaving(true)
    setError('')
    try {
      await API.post('/auth/reset-password', { token, password })
      setUpdated(true)
    } catch (caught) {
      const responseMessage = typeof caught === 'object' && caught && 'response' in caught ? (caught as { response?: { data?: { message?: string } } }).response?.data?.message : undefined
      setError(responseMessage ?? 'This reset link is invalid or has expired. Request a new link.')
    } finally { setSaving(false) }
  }

  return <div className="auth-page"><div className="auth-wrap"><AuthBrand /><section className="auth-card">{updated ? <div className="check-email"><div className="email-mark">✓</div><p className="eyebrow">PASSWORD UPDATED</p><h1>You’re all set</h1><p>Your password has been changed. Sign in with the new password.</p><Link className="button button-primary" to="/login">Continue to Login</Link></div> : <><p className="eyebrow">RESET PASSWORD</p><h1>Choose a new password</h1><p>This one-time link expires after 30 minutes.</p><form className="auth-form" onSubmit={submit} noValidate><PasswordInput label="New password" value={password} onChange={setPassword} hint="At least 8 characters, one uppercase letter and one number." error={error || undefined} required /><PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} required /><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Updating…' : 'Update password'}</button></form><div className="auth-foot"><Link className="text-button" to="/forgot-password">Request a new reset link</Link></div></>}</section></div></div>
}
