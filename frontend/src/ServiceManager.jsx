import { useState } from 'react'
import TariffEditor from './TariffEditor'
import { apiRequest, formatCurrency } from './api'

const serviceValues = (services) => Object.fromEntries(services.map((service) => [service.kode, {
  nama: service.nama,
  satuan: service.satuan,
  harga_per_unit: String(service.harga_per_unit),
}]))

export default function ServiceManager({ token, config, onConfigChange }) {
  const [drafts, setDrafts] = useState(() => serviceValues(config.layanan))
  const [newService, setNewService] = useState({ nama: '', satuan: 'halaman', harga_per_unit: '' })
  const [saving, setSaving] = useState('')
  const [adding, setAdding] = useState(false)
  const [editingCode, setEditingCode] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = async (message) => {
    const updated = await apiRequest('/tarif-print', { token })
    onConfigChange(updated)
    setDrafts(serviceValues(updated.layanan))
    setNotice(message)
    setError('')
  }

  const updateDraft = (code, key, value) => {
    setDrafts((current) => ({
      ...current,
      [code]: { ...current[code], [key]: value },
    }))
  }

  const save = async (service) => {
    setSaving(service.kode)
    setError('')
    setNotice('')
    try {
      const draft = drafts[service.kode]
      await apiRequest(`/tarif-print/layanan/${service.kode}`, {
        method: 'PUT',
        body: { ...draft, harga_per_unit: Number(draft.harga_per_unit) },
        token,
      })
      await refresh('Layanan berhasil diperbarui.')
      setEditingCode('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving('')
    }
  }

  const add = async (event) => {
    event.preventDefault()
    setAdding(true)
    setError('')
    setNotice('')
    try {
      await apiRequest('/tarif-print/layanan', {
        method: 'POST',
        body: { ...newService, harga_per_unit: Number(newService.harga_per_unit) },
        token,
      })
      await refresh('Layanan baru berhasil ditambahkan.')
      setNewService({ nama: '', satuan: 'halaman', harga_per_unit: '' })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setAdding(false)
    }
  }

  const remove = async (service) => {
    if (editingCode === service.kode) setEditingCode('')
    setSaving(service.kode)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/tarif-print/layanan/${service.kode}`, { method: 'DELETE', token })
      await refresh('Layanan berhasil dihapus.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving('')
    }
  }

  const beginEdit = (service) => {
    setDrafts((current) => ({ ...current, ...serviceValues([service]) }))
    setEditingCode(service.kode)
    setError('')
    setNotice('')
  }

  const cancelEdit = (service) => {
    setDrafts((current) => ({ ...current, ...serviceValues([service]) }))
    setEditingCode('')
    setError('')
  }

  const serviceKey = config.layanan.map((service) => (
    `${service.kode}:${service.nama}:${service.satuan}:${service.harga_per_unit}`
  )).join('|')

  return (
    <div className="service-management-page">
      <section className="customer-card management-section">
        <div className="management-section-heading"><div><span className="eyebrow">KATALOG PESANAN</span><h2>Layanan & harga</h2><p>Tarif awal merupakan harga percobaan. Edit layanan langsung di daftar; perubahan berlaku untuk pesanan baru.</p></div></div>
        {error && <p className="form-message error-message" role="alert">{error}</p>}
        {notice && <p className="form-message success-message" role="status">{notice}</p>}
        <div className="service-inline-list">
          {config.layanan.map((service) => {
            const draft = drafts[service.kode] || {
              nama: service.nama,
              satuan: service.satuan,
              harga_per_unit: String(service.harga_per_unit),
            }
            const isEditing = editingCode === service.kode
            return <article className="service-inline-row" key={service.kode}>
              <span className="management-row-mark">↗</span>
              {isEditing ? <>
                <label className="service-inline-name">Nama layanan<input required maxLength="80" value={draft.nama} onChange={(event) => updateDraft(service.kode, 'nama', event.target.value)} aria-label={`Nama layanan ${service.nama}`} /></label>
                <label className="service-inline-unit">Satuan<select value={draft.satuan} onChange={(event) => updateDraft(service.kode, 'satuan', event.target.value)} aria-label={`Satuan ${service.nama}`}><option value="halaman">Per halaman</option><option value="rangkap">Per rangkap</option></select></label>
                <label className="service-inline-price">Harga per satuan<div className="rate-input"><span>Rp</span><input type="number" min="0" step="1" required value={draft.harga_per_unit} onChange={(event) => updateDraft(service.kode, 'harga_per_unit', event.target.value)} aria-label={`Tarif ${service.nama}`} /></div></label>
              </> : <>
                <div className="service-inline-display"><strong>{service.nama}</strong><small>{service.kode}</small></div>
                <span className="service-inline-unit-display">Per {service.satuan}</span>
                <div className="service-inline-price-display"><small>Harga per satuan</small><strong>{formatCurrency(service.harga_per_unit)}</strong></div>
              </>}
              <div className="service-inline-actions">{isEditing
                ? <><button type="button" className="button button-dark" disabled={saving === service.kode} onClick={() => save(service)}>{saving === service.kode ? 'Menyimpan…' : 'Simpan'}</button><button type="button" className="button button-quiet" disabled={saving === service.kode} onClick={() => cancelEdit(service)}>Batal</button></>
                : <><button type="button" className="button button-quiet" disabled={Boolean(editingCode || saving)} onClick={() => beginEdit(service)}>Edit</button><button type="button" className="management-delete" disabled={Boolean(saving || editingCode)} onClick={() => remove(service)}>Hapus</button></>}
              </div>
              <small className="service-inline-code">Kode internal: {service.kode}</small>
            </article>
          })}
        </div>
        <p className="management-footnote">Kode internal layanan tidak berubah agar riwayat pesanan tetap konsisten.</p>
        <form className="management-add-inline" onSubmit={add}>
          <div className="management-add-heading"><span className="eyebrow">TAMBAHKAN LAYANAN</span><strong>Layanan baru</strong></div>
          <label>Nama<input required maxLength="80" value={newService.nama} onChange={(event) => setNewService({ ...newService, nama: event.target.value })} placeholder="Contoh: Cetak foto" /></label>
          <label>Satuan<select value={newService.satuan} onChange={(event) => setNewService({ ...newService, satuan: event.target.value })}><option value="halaman">Per halaman</option><option value="rangkap">Per rangkap</option></select></label>
          <label>Harga (Rp)<input type="number" min="0" step="1" required value={newService.harga_per_unit} onChange={(event) => setNewService({ ...newService, harga_per_unit: event.target.value })} /></label>
          <button type="submit" className="button button-coral" disabled={adding}>{adding ? 'Menambahkan…' : '＋ Tambah'}</button>
        </form>
      </section>
      <TariffEditor key={serviceKey} token={token} config={config} onSaved={onConfigChange} />
    </div>
  )
}
