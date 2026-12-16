import { useState } from 'react'
import ManagementModal from './ManagementModal'

export default function OrderEditModal({ order, onClose, onSave }) {
  const [form, setForm] = useState({
    nama_pelanggan: order.nama_pelanggan || '',
    no_whatsapp: order.no_whatsapp || '',
    catatan: order.catatan || '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await onSave(form)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ManagementModal title={`Edit pesanan ${order.kode_pesanan}`} onClose={onClose}>
      <form className="management-form" onSubmit={submit}>
        <label>Nama pelanggan<input required maxLength="100" value={form.nama_pelanggan} onChange={(event) => setForm({ ...form, nama_pelanggan: event.target.value })} /></label>
        <label>Nomor WhatsApp<input type="tel" pattern="\+?[0-9][0-9\s()-]{7,19}" value={form.no_whatsapp} onChange={(event) => setForm({ ...form, no_whatsapp: event.target.value })} /></label>
        <label>Catatan<textarea maxLength="1000" value={form.catatan} onChange={(event) => setForm({ ...form, catatan: event.target.value })} /></label>
        {error && <p className="form-message error-message" role="alert">{error}</p>}
        <div className="management-form-actions"><button type="button" className="button button-quiet" onClick={onClose}>Batal</button><button type="submit" className="button button-dark" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan perubahan'}</button></div>
      </form>
    </ManagementModal>
  )
}
