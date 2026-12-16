import { useEffect, useState } from 'react'
import AdminPortal from './AdminPortal'
import AuthScreen from './AuthScreen'
import CustomerPortal from './CustomerPortal'
import { apiRequest, TOKEN_KEY } from './api'
import './App.css'
import './Portal.css'
import './Theme.css'

export default function App() {
  const [initialToken] = useState(() => localStorage.getItem(TOKEN_KEY))
  const [session, setSession] = useState(() => initialToken ? { token: initialToken, user: null } : null)
  const [checkingSession, setCheckingSession] = useState(() => Boolean(initialToken))

  useEffect(() => {
    if (!initialToken) return
    apiRequest('/auth/me', { token: initialToken })
      .then((user) => setSession({ token: initialToken, user }))
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY)
        setSession(null)
      })
      .finally(() => setCheckingSession(false))
  }, [initialToken])

  const onAuthenticated = (token, user) => {
    localStorage.setItem(TOKEN_KEY, token)
    setSession({ token, user })
  }

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY)
    setSession(null)
  }

  if (checkingSession) return <div className="app-loading"><span className="spinner" /> Menyiapkan ruang kerja…</div>
  if (!session) return <AuthScreen onAuthenticated={onAuthenticated} />
  if (session.user.role === 'admin' || session.user.role === 'pegawai') {
    return <AdminPortal token={session.token} user={session.user} onLogout={logout} />
  }
  return <CustomerPortal token={session.token} user={session.user} onLogout={logout} />
}
