import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Truck } from 'lucide-react'

export type AuthMode = 'login' | 'register'
export type AuthValues = { name: string; email: string; password: string }

type Props = {
  mode: AuthMode
  form: AuthValues
  busy: boolean
  notice: string
  onFormChange: (form: AuthValues) => void
  onModeChange: (mode: AuthMode) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

export function AuthScreen({ mode, form, busy, notice, onFormChange, onModeChange, onSubmit }: Props) {
  const registering = mode === 'register'
  const [passwordVisible, setPasswordVisible] = useState(false)
  return (
    <main className="auth-page">
      <header className="auth-brand"><span className="brand-mark"><Truck size={20} /></span><span>fleet<span className="brand-light">track</span></span></header>
      <div className="auth-layout">
        <section className="auth-intro"><span className="auth-kicker">FLEET OPERATIONS</span><h1>FleetTrack</h1><p>Operations workspace</p></section>
        <section className="auth-panel" aria-labelledby="auth-title">
          <div className="auth-heading"><span className="auth-kicker">{registering ? 'NEW ACCOUNT' : 'ACCOUNT ACCESS'}</span><h2 id="auth-title">{registering ? 'Create your account' : 'Welcome back'}</h2><p>{registering ? 'Register with your work email.' : 'Sign in to continue to fleet operations.'}</p></div>
          {notice && <div className="auth-error" role="alert" aria-live="assertive">{notice}</div>}
          <form className="auth-form" onSubmit={onSubmit}>
            {registering && <label>Full name<input required minLength={2} maxLength={80} autoComplete="name" value={form.name} onChange={(event) => onFormChange({ ...form, name: event.target.value })} /></label>}
            <label>Email address<input required type="email" maxLength={254} autoComplete="email" placeholder="you@company.com" value={form.email} onChange={(event) => onFormChange({ ...form, email: event.target.value })} /></label>
            <div className="password-group"><label htmlFor="auth-password">Password</label><div className="password-field"><input id="auth-password" required type={passwordVisible ? 'text' : 'password'} minLength={8} maxLength={72} autoComplete={registering ? 'new-password' : 'current-password'} value={form.password} onChange={(event) => onFormChange({ ...form, password: event.target.value })} /><button type="button" className="password-toggle" aria-label={passwordVisible ? 'Hide password' : 'Show password'} title={passwordVisible ? 'Hide password' : 'Show password'} onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>{registering && <small>Use at least 8 characters.</small>}</div>
            <button type="submit" className="auth-submit" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}</button>
          </form>
          <div className="auth-switch"><span>{registering ? 'Already registered?' : 'New to FleetTrack?'}</span><button type="button" onClick={() => onModeChange(registering ? 'login' : 'register')}>{registering ? 'Back to sign in' : 'Create an account'}</button></div>
        </section>
      </div>
    </main>
  )
}