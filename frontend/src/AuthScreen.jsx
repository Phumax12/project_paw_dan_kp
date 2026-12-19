import { useState } from 'react'
import { apiRequest } from './api'
import PasswordInput from './PasswordInput'
import useBrowserHistory from './useBrowserHistory'

export default function AuthScreen({ onAuthenticated, onNavigateLanding }) {
  const { view: mode, navigate, replace } = useBrowserHistory('login', '__ruangCetakAuth')
  const [form, setForm] = useState({ username: '', no_whatsapp: '', password: '' })
  const [otpCode, setOtpCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const changeMode = (next) => {
    navigate(next)
    setError('')
    setNotice('')
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (mode === 'otp') {
        await apiRequest('/auth/register/verify', {
          method: 'POST',
          body: { username: form.username.trim(), code: otpCode },
        })
        replace('login')
        setOtpCode('')
        setForm((current) => ({ ...current, no_whatsapp: '', password: '' }))
        setNotice('Akun berhasil dibuat. Silakan masuk dengan akun baru Anda.')
        return
      }
      if (mode === 'register') {
        await apiRequest('/auth/register', {
          method: 'POST',
          body: {
            username: form.username.trim(),
            no_whatsapp: form.no_whatsapp.trim(),
            password: form.password,
          },
        })
        navigate('otp')
        setNotice('Kode OTP dikirim ke WhatsApp Anda.')
        return
      }
      const { token } = await apiRequest('/auth/login', {
        method: 'POST',
        body: { username: form.username.trim(), password: form.password },
      })
      const user = await apiRequest('/auth/me', { token })
      onAuthenticated(token, user)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const resendOtp = async () => {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await apiRequest('/auth/register/resend', {
        method: 'POST',
        body: { username: form.username.trim() },
      })
      setNotice('Kode OTP baru dikirim ke WhatsApp Anda.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <nav className="auth-public-nav" aria-label="Navigasi utama">
        <img className="auth-public-logo" src="/printco-logo.png" alt="Print.co" />
        <div className="auth-public-nav-links">
          <button type="button" onClick={() => onNavigateLanding('info')}>Info</button>
          <button type="button" onClick={() => onNavigateLanding('cara-pesan')}>Cara pesan</button>
          <span className="active" aria-current="page">Login</span>
        </div>
      </nav>
      <section className="auth-art" aria-label="Print.co">
        <div className="art-copy">
          <div className="printco-brand-lockup">
            <img className="printco-hero-logo" src="/printco-logo.png" alt="Logo Print.co" />
            <h1>Send, Print, Done</h1>
          </div>
          <p>Kirim file yang ingin dicetak. Kami urus prosesnya sampai pesanan siap diambil.</p>
        </div>
        <div className="paper-stack" aria-hidden="true">
          <div className="paper paper-back"><span>R / C</span></div>
          <div className="paper paper-middle"><div className="paper-grid" /><span>PRINT<br />MATTERS.</span><small>ORDER NO. 0248</small></div>
          <div className="paper paper-front"><span className="paper-stamp">RC<br /><small>01—26</small></span><i>Studio<br />notes</i><div className="paper-rule" /><div className="paper-rule short" /><div className="paper-rule" /></div>
          <div className="art-caption">KERTAS, WARNA, CERITA <span>01 / 03</span></div>
        </div>
        <div className="auth-art-footer"><span>RAPIH DARI AWAL.</span><span>PALEMBANG, INDONESIA</span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <h2>{mode === 'login' ? 'Login' : mode === 'otp' ? 'Verifikasi OTP' : 'Register'}</h2>
          <p className="auth-intro">{mode === 'login' ? 'Satu tempat untuk semua pekerjaan cetakmu.' : mode === 'otp' ? `Masukkan 6 digit kode yang dikirim ke ${form.no_whatsapp || 'WhatsApp Anda'}.` : 'Buat akun pelanggan hanya dengan tiga data.'}</p>
          <form onSubmit={submit} className="auth-form">
            {mode === 'otp'
              ? <>
                <label htmlFor="otp-code">Kode OTP</label>
                <input id="otp-code" className="otp-input" inputMode="numeric" autoComplete="one-time-code" minLength="6" maxLength="6" pattern="[0-9]{6}" required value={otpCode} onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" />
              </>
              : <>
                <label htmlFor="username">Nama akun</label>
                <input id="username" autoComplete="username" minLength="3" required value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} placeholder="Nama akun Anda" />
                {mode === 'register' && <>
                  <label htmlFor="whatsapp-number">Nomor WhatsApp</label>
                  <input id="whatsapp-number" type="tel" autoComplete="tel" required pattern="\+?[0-9][0-9\s\(\)\-]{7,19}" value={form.no_whatsapp} onChange={(event) => setForm({ ...form, no_whatsapp: event.target.value })} placeholder="+62 812-3456-7890" />
                </>}
                <div className="label-row"><label htmlFor="password">Kata sandi</label>{mode === 'login' && <span>Minimal 8 karakter</span>}</div>
                <PasswordInput id="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength="8" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Masukkan kata sandi" />
              </>}
            {error && <p className="form-message error-message" role="alert">{error}</p>}
            {notice && <p className="form-message success-message" role="status">{notice}</p>}
            <button className="button button-dark auth-submit" disabled={busy} type="submit">
              {busy ? 'Mohon tunggu…' : mode === 'login' ? 'Masuk' : mode === 'otp' ? 'Verifikasi & buat akun' : 'Buat akun'} <span aria-hidden="true">→</span>
            </button>
          </form>
          {mode === 'otp' && <p className="auth-switch">Belum menerima kode? <button type="button" disabled={busy} onClick={resendOtp}>Kirim ulang</button></p>}
          {mode === 'otp' && <p className="auth-switch"><button type="button" onClick={() => changeMode('register')}>Kembali ke register</button></p>}
          {mode !== 'otp' && (
          <p className="auth-switch">
            {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
            <button type="button" onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Daftar sekarang' : 'Masuk di sini'}
            </button>
          </p>
          )}
        </div>
      </section>
    </main>
  )
}
