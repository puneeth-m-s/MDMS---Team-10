import { useCallback, useState, type FormEvent } from 'react'
import { PasswordInput, TextInput, Toast } from '../../../shared/components/ui'
import type { UserRole } from '../../../shared/types'
// import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { LoginError, useAuth } from '../services/AuthContext'
import { ApiError } from '../../../services/meterApi'
import { forgotPassword, resetPassword } from '../../../services/authApi'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
function AuthBrand() {
  return <div className="auth-brand"><span className="brand-mark">M</span><span>MDMS</span></div>
}

const destinations: Record<UserRole, string> = { 'end-user': '/user/dashboard', 'zone-admin': '/zone/dashboard', enterprise: '/enterprise/dashboard' }

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const { login } = useAuth()
  const from = (location.state as { from?: string } | null)?.from // set by the route guard in 3.2

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedEmail = email.trim().toLowerCase()
    const next = {
      email: !normalizedEmail ? 'Email address is required.' : !/^\S+@\S+\.\S+$/.test(normalizedEmail) ? 'Enter a valid email address.' : '',
      password: !password ? 'Password is required.' : '',
    }
    setErrors(next)
    setFormError('')
    if (next.email || next.password) return

    setSubmitting(true)
    try {
      const user = await login(normalizedEmail, password, remember)
      const home = destinations[user.role]
      // Go back to the page they tried to open, but only inside their own area.
      const area = home.split('/')[1]
      const canReturn = from && (from.startsWith(`/${area}/`) || from === '/profile')
      navigate(canReturn ? from : home, { replace: true })
    } catch (error) {
      if (error instanceof LoginError && error.code === 'UNKNOWN_EMAIL') setErrors({ email: error.message })
      else if (error instanceof LoginError && error.code === 'WRONG_PASSWORD') setErrors({ password: error.message })
      else setFormError(error instanceof LoginError ? error.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return <div className="auth-page"><div className="auth-wrap"><AuthBrand /><section className="auth-card"><p className="eyebrow">WELCOME BACK</p><h1>Sign in to Meterwise</h1><p>Manage your meter data from one clear workspace.</p>{params.get('expired') && <p className="inline-notice">Your session has ended. Please sign in again.</p>}<form className="auth-form" onSubmit={submit} noValidate><TextInput label="Email address" value={email} onChange={setEmail} type="email" placeholder="you@example.com" autoComplete="email" error={errors.email} /><PasswordInput label="Password" value={password} onChange={setPassword} error={errors.password} />{formError && <p className="field-error">{formError}</p>}<div className="auth-options"><label className="form-check"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />Remember me</label><Link className="text-button" to="/forgot-password">Forgot password?</Link></div><button type="submit" className="button button-primary" disabled={submitting}>{submitting ? 'Signing in…' : <>Sign in <span>→</span></>}</button></form><div className="auth-foot"><span>Secure access to your energy data</span></div></section></div></div>
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [toast, setToast] = useState('')
  const closeToast = useCallback(() => setToast(''), [])

  const request = async (resend: boolean) => {
    setSending(true)
    setError('')
    try {
      await forgotPassword(email.trim())
      if (resend) setToast('If that email is registered, a new link has been sent.')
      else setSent(true)
    } catch (e) {
      const message = e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'
      if (resend) setToast(message)
      else setError(message)
    } finally {
      setSending(false)
    }
  }

  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) { setError('Enter a valid email address.'); return }
    void request(false)
  }

  return <div className="auth-page"><div className="auth-wrap"><AuthBrand /><section className="auth-card">{sent
    ? <div className="check-email"><div className="email-mark">✉</div><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Check your email</h1><p>If an account exists for <strong>{email}</strong>, a reset link is on its way. The link works once and expires in 30 minutes.</p><button className="button button-secondary resend-button" type="button" disabled={sending} onClick={() => void request(true)}>{sending ? 'Sending…' : 'Resend reset link'}</button><div className="auth-foot"><Link className="text-button" to="/login">← Back to Login</Link></div></div>
    : <><p className="eyebrow">ACCOUNT RECOVERY</p><h1>Forgot password?</h1><p>Enter the email address associated with your account.</p><form className="auth-form" onSubmit={send} noValidate><TextInput label="Email address" value={email} onChange={setEmail} type="email" placeholder="you@example.com" autoComplete="email" error={error} /><button type="submit" className="button button-primary" disabled={sending}>{sending ? 'Sending…' : 'Send reset link'}</button></form><div className="auth-foot"><Link className="text-button" to="/login">← Back to Login</Link></div></>}</section>{toast && <Toast onClose={closeToast}>{toast}</Toast>}</div></div>
}

export function ResetPasswordPage() {
 const { token = '' } = useParams()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({})
  const [formError, setFormError] = useState('')
  const [invalid, setInvalid] = useState(!token)
  const [updated, setUpdated] = useState(false)
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next = {
      password: !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(password) ? 'Use at least 8 characters with an upper-case letter, a lower-case letter and a number.' : '',
      confirm: confirm !== password ? 'Passwords do not match.' : '',
    }
    setErrors(next)
    setFormError('')
    if (next.password || next.confirm) return

    setSaving(true)
    try {
      await resetPassword(token, password)
      setUpdated(true)
    } catch (e) {
      if (e instanceof ApiError && e.fieldErrors.newPassword) setErrors({ password: e.fieldErrors.newPassword })
      else if (e instanceof ApiError && e.message.toLowerCase().includes('expired')) setInvalid(true)
      else setFormError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="auth-page"><div className="auth-wrap"><AuthBrand /><section className="auth-card">{invalid
    ? <div className="check-email"><div className="email-mark">!</div><p className="eyebrow">LINK PROBLEM</p><h1>This link isn’t valid</h1><p>It may have expired (links last 30 minutes) or already been used.</p><Link className="button button-primary" to="/forgot-password">Request a new link</Link><div className="auth-foot"><Link className="text-button" to="/login">← Back to Login</Link></div></div>
    : updated
      ? <div className="check-email"><div className="email-mark">✓</div><p className="eyebrow">PASSWORD UPDATED</p><h1>You’re all set</h1><p>Your password has been changed. You can sign in with it now.</p><Link className="button button-primary" to="/login">Continue to Login</Link></div>
      : <><p className="eyebrow">RESET PASSWORD</p><h1>Choose a new password</h1><form className="auth-form" onSubmit={submit} noValidate><PasswordInput label="New password" value={password} onChange={setPassword} hint="At least 8 characters, with an upper-case letter, a lower-case letter and a number." error={errors.password} /><PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} error={errors.confirm} />{formError && <p className="field-error">{formError}</p>}<button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Updating…' : 'Update password'}</button></form></>}</section></div></div>
}