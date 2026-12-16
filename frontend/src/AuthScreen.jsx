import { useState } from 'react'
import { apiRequest } from './api'
import useBrowserHistory from './useBrowserHistory'

const PrinterMark = () => <span className="brand-mark" aria-hidden="true">▤</span>

export default function AuthScreen({ onAuthenticated }) {
  const { view: mode, navigate, replace, goBack, canGoBack } = useBrowserHistory('login', '__ruangCetakAuth')
  const [form, setForm] = useState({ username: '', no_whatsapp: '', password: '' })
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
      if (mode === 'register') {
        await apiRequest('/auth/register', {
          method: 'POST',
          body: {
            username: form.username.trim(),
            no_whatsapp: form.no_whatsapp.trim(),
            password: form.password,
          },
        })
        replace('login')
        setForm((current) => ({ ...current, no_whatsapp: '', password: '' }))
        setNotice('Akun berhasil dibuat. Silakan masuk dengan akun baru Anda.')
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

  return (
    <main className="auth-page">
      <section className="auth-art" aria-label="Ruang Cetak">
        <div className="auth-art-top"><PrinterMark /><span>RUANG CETAK <i>STUDIO</i></span></div>
        <div className="art-copy">
          <span className="eyebrow"><span className="live-dot" /> WORKSHOP PRINTING • EST. 2024</span>
          <h1>Ide bagus<br />pantas <em>dicetak.</em></h1>
          <p>Ruang kerja kecil untuk mengelola setiap pesanan, dari lembar pertama hingga selesai.</p>
        </div>
        <div className="paper-stack" aria-hidden="true">
          <div className="paper paper-back"><span>R / C</span></div>
          <div className="paper paper-middle"><div className="paper-grid" /><span>PRINT<br />MATTERS.</span><small>ORDER NO. 0248</small></div>
          <div className="paper paper-front"><span className="paper-stamp">RC<br /><small>01—26</small></span><i>Studio<br />notes</i><div className="paper-rule" /><div className="paper-rule short" /><div className="paper-rule" /></div>
          <div className="art-caption">KERTAS, WARNA, CERITA <span>01 / 03</span></div>
        </div>
        <div className="auth-art-footer"><span>RAPIH DARI AWAL.</span><span>JAKARTA, INDONESIA</span></div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <span className="eyebrow auth-eyebrow">{mode === 'login' ? 'SENANG MELIHATMU LAGI' : 'MULAI DARI SINI'}</span>
          <h2>{mode === 'login' ? 'Masuk ke ruangmu.' : 'Buat akun baru.'}</h2>
          <p className="auth-intro">{mode === 'login' ? 'Satu tempat untuk semua pekerjaan cetakmu.' : 'Buat akun pelanggan hanya dengan tiga data.'}</p>
          {mode === 'register' && canGoBack && <button type="button" className="auth-back-button" onClick={goBack}>← Kembali ke masuk</button>}
          <form onSubmit={submit} className="auth-form">
            <label htmlFor="username">Nama akun</label>
            <input id="username" autoComplete="username" minLength="3" required value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} placeholder="Nama akun Anda" />
            {mode === 'register' && <>
              <label htmlFor="whatsapp-number">Nomor WhatsApp</label>
              <input id="whatsapp-number" type="tel" autoComplete="tel" required pattern="\+?[0-9][0-9\s\(\)\-]{7,19}" value={form.no_whatsapp} onChange={(event) => setForm({ ...form, no_whatsapp: event.target.value })} placeholder="+62 812-3456-7890" />
            </>}
            <div className="label-row"><label htmlFor="password">Kata sandi</label>{mode === 'login' && <span>Minimal 8 karakter</span>}</div>
            <input id="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength="8" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Masukkan kata sandi" />
            {error && <p className="form-message error-message" role="alert">{error}</p>}
            {notice && <p className="form-message success-message" role="status">{notice}</p>}
            <button className="button button-dark auth-submit" disabled={busy} type="submit">
              {busy ? 'Mohon tunggu…' : mode === 'login' ? 'Masuk' : 'Buat akun'} <span aria-hidden="true">→</span>
            </button>
          </form>
          <p className="auth-switch">
            {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
            <button type="button" onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Daftar sekarang' : 'Masuk di sini'}
            </button>
          </p>
          <div className="auth-note"><span className="note-line" /> AKUN BARU AKAN MENDAPAT AKSES PELANGGAN</div>
        </div>
      </section>
    </main>
  )
}
