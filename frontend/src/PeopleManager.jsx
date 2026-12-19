import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiRequest, formatDate } from './api'
import PasswordInput from './PasswordInput'

export default function PeopleManager({ token, kind }) {
  const [accounts, setAccounts] = useState([])
  const [query, setQuery] = useState('')
  const [editingId, setEditingId] = useState('')
  const [drafts, setDrafts] = useState({})
  const [savingId, setSavingId] = useState('')
  const [newAccount, setNewAccount] = useState({ username: '', no_whatsapp: '', password: '' })
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const isEmployee = kind === 'pegawai'
  const label = isEmployee ? 'pegawai' : 'pelanggan'
  const endpoint = isEmployee ? 'pegawai' : 'pelanggan'

  const refresh = useCallback(async () => {
    const result = await apiRequest(`/admin/pengguna/${endpoint}`, { token })
    setAccounts(result.data || [])
  }, [endpoint, token])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      refresh().catch((requestError) => setError(requestError.message))
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [refresh])

  const remove = async (account) => {
    if (!window.confirm(`Hapus akun ${label} “${account.username}”?`)) return
    try {
      await apiRequest(`/admin/pengguna/${endpoint}/${account.id}`, { method: 'DELETE', token })
      await refresh()
      setError('')
      setNotice(`Akun ${label} berhasil dihapus.`)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const beginEdit = (account) => {
    setDrafts((current) => ({
      ...current,
      [account.id]: {
        username: account.username,
        no_whatsapp: account.no_whatsapp,
        password: '',
      },
    }))
    setEditingId(account.id)
    setError('')
    setNotice('')
  }

  const cancelEdit = (account) => {
    setEditingId('')
    setDrafts((current) => {
      const next = { ...current }
      delete next[account.id]
      return next
    })
    setError('')
  }

  const updateDraft = (accountId, field, value) => {
    setDrafts((current) => ({
      ...current,
      [accountId]: { ...current[accountId], [field]: value },
    }))
  }

  const saveAccount = async (account) => {
    const draft = drafts[account.id]
    setSavingId(account.id)
    setError('')
    setNotice('')
    try {
      const payload = {
        username: draft.username.trim(),
        no_whatsapp: draft.no_whatsapp.trim(),
        ...(draft.password ? { password: draft.password } : {}),
      }
      await apiRequest(`/admin/pengguna/${endpoint}/${account.id}`, {
        method: 'PUT',
        body: payload,
        token,
      })
      await refresh()
      setEditingId('')
      setDrafts((current) => {
        const next = { ...current }
        delete next[account.id]
        return next
      })
      setNotice(`Akun ${label} berhasil diperbarui.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSavingId('')
    }
  }

  const addAccount = async (event) => {
    event.preventDefault()
    setAdding(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/admin/pengguna/${endpoint}`, {
        method: 'POST',
        body: {
          username: newAccount.username.trim(),
          no_whatsapp: newAccount.no_whatsapp.trim(),
          password: newAccount.password,
        },
        token,
      })
      await refresh()
      setNewAccount({ username: '', no_whatsapp: '', password: '' })
      setNotice(`Akun ${label} berhasil ditambahkan.`)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setAdding(false)
    }
  }

  const visibleAccounts = useMemo(() => accounts.filter((account) => (
    `${account.username} ${account.no_whatsapp}`.toLowerCase().includes(query.toLowerCase())
  )), [accounts, query])

  return (
    <section className="customer-card management-section">
      <div className="management-section-heading"><div><span className="eyebrow">{isEmployee ? 'TIM RUANG CETAK' : 'AKUN PELANGGAN'}</span><h2>Kelola {label}</h2><p>{isEmployee ? 'Akun pegawai dapat melihat antrean, memverifikasi pembayaran, dan mencatat pesanan toko.' : 'Perbarui kontak pelanggan atau hapus akun tanpa riwayat pesanan.'}</p></div></div>
      <div className="management-toolbar"><div className="management-summary"><span><b>{accounts.length}</b> akun {label}</span></div><label className="search-box"><span aria-hidden="true">⌕</span><input aria-label={`Cari ${label}`} placeholder={`Cari nama / WhatsApp…`} value={query} disabled={Boolean(editingId || savingId)} onChange={(event) => setQuery(event.target.value)} /></label></div>
      {error && <p className="form-message error-message" role="alert">{error}</p>}
      {notice && <p className="form-message success-message" role="status">{notice}</p>}
      {visibleAccounts.length ? <div className="management-list">
        {visibleAccounts.map((account) => {
          const isEditing = editingId === account.id
          const draft = drafts[account.id] || {
            username: account.username,
            no_whatsapp: account.no_whatsapp,
            password: '',
          }
          return isEditing
            ? <article className="management-row account-inline-edit-row" key={account.id}>
              <span className={isEmployee ? 'account-avatar employee' : 'account-avatar'}>{account.username.slice(0, 1).toUpperCase()}</span>
              <form className="account-inline-form" onSubmit={(event) => { event.preventDefault(); saveAccount(account) }}>
                <div className="account-inline-fields">
                  <label>Nama akun<input required minLength="3" maxLength="40" autoComplete="off" disabled={savingId === account.id} value={draft.username} onChange={(event) => updateDraft(account.id, 'username', event.target.value)} aria-label={`Nama akun ${account.username}`} /></label>
                  <label>Nomor WhatsApp<input required type="tel" maxLength="21" pattern="\+?[0-9][0-9\s()-]{7,19}" disabled={savingId === account.id} value={draft.no_whatsapp} onChange={(event) => updateDraft(account.id, 'no_whatsapp', event.target.value)} aria-label={`Nomor WhatsApp ${account.username}`} /></label>
                  <label>Kata sandi baru<PasswordInput autoComplete="new-password" minLength="8" maxLength="72" placeholder="Opsional" disabled={savingId === account.id} value={draft.password} onChange={(event) => updateDraft(account.id, 'password', event.target.value)} aria-label={`Kata sandi baru ${account.username}`} /></label>
                </div>
                {isEmployee && <span className="role-chip">PEGAWAI</span>}
                <div className="management-row-actions">
                  <button type="submit" className="button button-dark" disabled={savingId === account.id}>{savingId === account.id ? 'Menyimpan…' : 'Simpan'}</button>
                  <button type="button" className="button button-quiet" disabled={savingId === account.id} onClick={() => cancelEdit(account)}>Batal</button>
                </div>
              </form>
            </article>
            : <article className="management-row" key={account.id}>
              <div className="management-row-main"><span className={isEmployee ? 'account-avatar employee' : 'account-avatar'}>{account.username.slice(0, 1).toUpperCase()}</span><div><strong>{account.username}</strong><small>{account.no_whatsapp} · Bergabung {formatDate(account.createdAt)}</small></div></div>
              {isEmployee && <span className="role-chip">PEGAWAI</span>}
              <div className="management-row-actions">
                <button type="button" className="button button-quiet" disabled={Boolean(editingId || savingId)} onClick={() => beginEdit(account)}>Edit</button>
                <button type="button" className="management-delete" disabled={Boolean(editingId || savingId)} onClick={() => remove(account)}>Hapus</button>
              </div>
            </article>
        })}
      </div> : <div className="management-empty">{query ? 'Tidak ada akun yang cocok.' : `Belum ada akun ${label}.`}</div>}
      <form className="management-add-inline" onSubmit={addAccount}>
        <div className="management-add-heading"><span className="eyebrow">TAMBAHKAN {isEmployee ? 'PEGAWAI' : 'PELANGGAN'}</span><strong>{isEmployee ? 'Pegawai baru' : 'Pelanggan baru'}</strong></div>
        <label>Nama akun<input required minLength="3" maxLength="40" autoComplete="off" value={newAccount.username} disabled={Boolean(editingId || savingId || adding)} onChange={(event) => setNewAccount((current) => ({ ...current, username: event.target.value }))} /></label>
        <label>Nomor WhatsApp<input required type="tel" maxLength="21" pattern="\+?[0-9][0-9\s()-]{7,19}" value={newAccount.no_whatsapp} disabled={Boolean(editingId || savingId || adding)} onChange={(event) => setNewAccount((current) => ({ ...current, no_whatsapp: event.target.value }))} placeholder="+62 812-3456-7890" /></label>
        <label>Kata sandi<PasswordInput required autoComplete="new-password" minLength="8" maxLength="72" value={newAccount.password} disabled={Boolean(editingId || savingId || adding)} onChange={(event) => setNewAccount((current) => ({ ...current, password: event.target.value }))} /></label>
        <button type="submit" className="button button-coral" disabled={Boolean(editingId || savingId || adding)}>{adding ? 'Menambahkan…' : '＋ Tambah'}</button>
      </form>
    </section>
  )
}
