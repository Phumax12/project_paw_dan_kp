import { useState } from 'react'
import { apiRequest } from './api'

export default function TariffEditor({ token, config, onSaved }) {
  const [tariff, setTariff] = useState(config)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const changeOption = (groupCode, optionCode, value) => {
    setTariff((current) => ({
      ...current,
      opsi: current.opsi.map((group) => group.kode !== groupCode ? group : {
        ...group,
        pilihan: group.pilihan.map((choice) => choice.kode === optionCode ? { ...choice, harga_tambahan: value } : choice),
      }),
    }))
  }

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const saved = await apiRequest('/tarif-print', {
        method: 'PUT',
        token,
        body: { layanan: tariff.layanan, opsi: tariff.opsi },
      })
      setTariff(saved)
      onSaved(saved)
      setMessage('Pengaturan tarif berhasil disimpan.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="tariff-editor" onSubmit={save}>
      <section className="customer-card">
        <div className="card-heading"><div><span className="eyebrow">OPSI TAMBAHAN</span><h2>Tarif pilihan cetak</h2><p>Biaya tambahan per halaman atau per rangkap sesuai jenis opsi. Harga awal merupakan percobaan dan dapat disesuaikan; harga layanan utama dikelola pada daftar di atas.</p></div></div>
        <div className="option-rate-grid">
          {tariff.opsi.map((group) => <fieldset className="option-rate-group" key={group.kode}>
            <legend>{group.nama}<small> per {group.basis}</small></legend>
            {group.pilihan.map((choice) => <label className="option-rate-row" key={choice.kode}><span>{choice.nama}</span><div className="rate-input"><span>Rp</span><input type="number" min="0" step="1" required value={choice.harga_tambahan} onChange={(event) => changeOption(group.kode, choice.kode, event.target.value)} aria-label={`Tarif ${group.nama} ${choice.nama}`} /></div></label>)}
          </fieldset>)}
        </div>
      </section>

      <section className="payment-config-card">
        <div><span className="eyebrow">INSTRUKSI PELANGGAN</span><h2>{config.pembayaran.bank} · {config.pembayaran.nomor_rekening}</h2><p>Atas nama {config.pembayaran.nama_pemilik}. QRIS: {config.pembayaran.label_qris}. E-Wallet: {config.pembayaran.nama_e_wallet} · {config.pembayaran.nomor_e_wallet}</p></div>
        {config.pembayaran.demo && <span className="demo-badge">DATA DEMO</span>}
      </section>

      {error && <p className="form-message error-message" role="alert">{error}</p>}
      {message && <p className="form-message success-message" role="status">{message}</p>}
      <div className="rate-save-bar"><span>Perubahan tarif langsung dipakai untuk pesanan baru.</span><button className="button button-coral" disabled={busy} type="submit">{busy ? 'Menyimpan…' : 'Simpan tarif'} <span aria-hidden="true">→</span></button></div>
    </form>
  )
}
