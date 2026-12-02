import { useState } from 'react'
import { login, register } from '../../lib/api/auth.js'
import { validateLogin, validateRegistration } from '../../lib/validation/auth.js'
import Icon from '../../components/ui/Icon.jsx'
import { Logo } from '../../components/ui/Brand.jsx'

export default function AuthDialog({ initialMode = 'in', onClose, onAuthenticated }) {
  const [mode, setMode] = useState(initialMode)
  const [role, setRole] = useState('Viewer')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') || '').trim()
    const password = String(form.get('password') || '')
    const displayName = String(form.get('display_name') || '').trim()
    const validationError = mode === 'up'
      ? validateRegistration({ email, password, displayName, role })
      : validateLogin({ email, password })

    if (validationError) {
      setError(validationError)
      return
    }

    setLoading(true)
    setError('')
    try {
      const session = mode === 'up'
        ? await register({ email, password, displayName, role })
        : await login(email, password)
      onAuthenticated(session)
    } catch (requestError) {
      setError(requestError.message || 'Sign in failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode)
    setError('')
  }

  return <div className="authpage on" role="dialog" aria-modal="true" aria-label="Log in or register">
    <aside className="auth-art">
      <Logo />
      <div className="art-mid"><div className="art-eyebrow">Adaptive streaming / MPEG-DASH</div><div className="art-big">Watch it<br />adapt.</div><p>Every video is cut into small segments in three qualities. The player picks the best one your connection can hold, second by second.</p><div className="art-ladder"><span>360p</span><span>480p</span><span className="on">720p</span></div></div>
      <div className="art-foot">CY4049 Network Protocols and Standards</div>
    </aside>
    <section className="auth-form">
      <div className="auth-top"><button className="auth-back" type="button" onClick={onClose}><Icon name="back" />Back to home</button></div>
      <form className="auth-card" onSubmit={submit} noValidate>
        <Logo className="auth-logo" />
        <h1>{mode === 'up' ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-sub">{mode === 'up' ? 'Viewers watch videos. Creators can also upload them.' : 'Log in to keep watching, or to manage your uploads.'}</p>
        <button type="button" className="gbtn" onClick={() => setError('Google sign-in is not configured yet. Use your email and password.')}><span className="gmark">G</span>Continue with Google</button>
        <div className="or"><span>or use email</span></div>
        <div className="mtabs"><button type="button" className={mode === 'in' ? 'on' : ''} onClick={() => switchMode('in')}>Log in</button><button type="button" className={mode === 'up' ? 'on' : ''} onClick={() => switchMode('up')}>Register</button></div>
        {mode === 'up' && <div className="field"><label htmlFor="aName">Display name</label><input id="aName" name="display_name" autoComplete="name" placeholder="Full name" maxLength={80} required /></div>}
        <div className="field"><label htmlFor="aEmail">Email</label><input id="aEmail" name="email" type="email" autoComplete="email" placeholder="you@example.com" maxLength={254} required /></div>
        <div className="field"><div className="lrow"><label htmlFor="aPass">Password</label>{mode === 'in' && <a href="#forgot" onClick={event => { event.preventDefault(); setError('Password reset is not part of the core scope.') }}>Forgot password?</a>}</div><div className="pw"><input id="aPass" name="password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} placeholder="Password" minLength={mode === 'up' ? 8 : undefined} maxLength={72} required /><button type="button" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button></div>{mode === 'up' && <div className="hint">At least 8 characters.</div>}</div>
        {mode === 'up' && <div className="field"><label>Account type</label><div className="roles">{['Viewer', 'Creator'].map(item => <button key={item} type="button" className={`role ${role === item ? 'on' : ''}`} onClick={() => setRole(item)}>{item}<small>{item === 'Viewer' ? 'Watch videos' : 'Upload videos'}</small></button>)}</div></div>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="btn primary auth-go" disabled={loading}>{loading ? 'Please wait…' : mode === 'up' ? 'Create account' : 'Log in'}</button>
        <p className="auth-switch">{mode === 'up' ? 'Already have an account?' : 'New to seethrough?'} <a href="#switch" onClick={event => { event.preventDefault(); switchMode(mode === 'up' ? 'in' : 'up') }}>{mode === 'up' ? 'Log in' : 'Create an account'}</a></p>
        {mode === 'up' && <p className="auth-legal">By creating an account you agree to the Terms and Privacy Policy.</p>}
      </form>
    </section>
  </div>
}
