import { useMemo, useState } from 'react'
import { apiRequest, formatCurrency } from './api'
import { estimateTotal, initialSpecs } from './orderPricing'

export default function OfflineOrderForm({ token, tariff, onCreated }) {
  const [name, setName] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [lines, setLines] = useState([{
    kode_layanan: tariff.layanan[0]?.kode || '',
    jumlah_halaman: 1,
    jumlah_rangkap: 1,
  }])
  const [specs, setSpecs] = useState(() => initialSpecs(tariff))
  const [note, setNote] = useState('')
  const [paid, setPaid] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const total = useMemo(() => estimateTotal(lines, tariff, specs), [lines, specs, tariff])
  const ready = lines.every((line) => tariff.layanan.some((service) => (
    service.kode === line.kode_layanan && service.harga_per_unit > 0
  )))

  const updateLine = (index, key, value) => {
    setLines((current) => current.map((line, lineIndex) => (
      lineIndex === index ? { ...line, [key]: value } : line
    )))
  }

  const addService = () => {
    const selected = lines.map((line) => line.kode_layanan)
    const next = tariff.layanan.find((service) => !selected.includes(service.kode))
    if (next) setLines((current) => [...current, {
      kode_layanan: next.kode,
      jumlah_halaman: 1,
      jumlah_rangkap: 1,
    }])
  }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const order = await apiRequest('/pesanan-print/offline', {
        method: 'POST',
        token,
        body: {
          nama_pelanggan: name.trim(),
          no_whatsapp: whatsapp.trim(),
          rincian_layanan: lines.map((line) => ({
            ...line,
            jumlah_halaman: Number(line.jumlah_halaman),
            jumlah_rangkap: Number(line.jumlah_rangkap),
          })),
          spesifikasi: specs,
          catatan: note,
          sudah_dibayar: paid,
        },
      })
      onCreated(order)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="customer-order-form offline-order-form" onSubmit={submit}>
      <section className="customer-card offline-customer-card">
        <div className="card-heading"><div><span className="eyebrow">PESANAN WALK-IN</span><h2>Data pelanggan toko</h2><p>Kode pesanan dibuat otomatis. Nomor WhatsApp boleh dikosongkan.</p></div></div>
        <div className="form-columns offline-customer-fields"><label>Nama pelanggan<input required maxLength="100" value={name} onChange={(event) => setName(event.target.value)} placeholder="Nama pelanggan" /></label><label>Nomor WhatsApp<input type="tel" pattern="\+?[0-9][0-9\s()-]{7,19}" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} placeholder="+62 812-3456-7890 (opsional)" /></label></div>
      </section>

      <section className="customer-card">
        <div className="card-heading"><div><span className="eyebrow">01 / LAYANAN</span><h2>Rincian pekerjaan</h2><p>Pilih beberapa layanan sekaligus untuk satu kode pesanan.</p></div><button className="text-action" type="button" onClick={addService} disabled={lines.length >= tariff.layanan.length}>＋ Tambah layanan</button></div>
        <div className="service-lines">{lines.map((line, index) => {
          const service = tariff.layanan.find((item) => item.kode === line.kode_layanan)
          return <div className="customer-service-line" key={`${line.kode_layanan}-${index}`}>
            <div className="service-line-title"><span>{String(index + 1).padStart(2, '0')}</span><strong>{service?.nama || `Layanan ${index + 1}`}</strong>{service && <small>{formatCurrency(service.harga_per_unit)} / {service.satuan}</small>}</div>
            <div className="form-columns customer-line-fields">
              <div><label htmlFor={`offline-service-${index}`}>Jenis layanan</label><select id={`offline-service-${index}`} value={line.kode_layanan} onChange={(event) => updateLine(index, 'kode_layanan', event.target.value)}>{tariff.layanan.map((item) => <option key={item.kode} value={item.kode} disabled={lines.some((other, otherIndex) => index !== otherIndex && other.kode_layanan === item.kode)}>{item.nama}</option>)}</select></div>
              <div><label htmlFor={`offline-pages-${index}`}>Halaman</label><input id={`offline-pages-${index}`} type="number" min="1" max="10000" required value={line.jumlah_halaman} onChange={(event) => updateLine(index, 'jumlah_halaman', event.target.value)} /></div>
              <div><label htmlFor={`offline-copies-${index}`}>Rangkap</label><input id={`offline-copies-${index}`} type="number" min="1" max="1000" required value={line.jumlah_rangkap} onChange={(event) => updateLine(index, 'jumlah_rangkap', event.target.value)} /></div>
            </div>
            {lines.length > 1 && <button className="remove-service-line" type="button" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Hapus layanan</button>}
          </div>
        })}</div>
      </section>

      <section className="customer-card">
        <div className="card-heading"><div><span className="eyebrow">02 / SPESIFIKASI</span><h2>Opsi cetak & catatan</h2></div></div>
        <div className="specification-grid">{tariff.opsi.map((group) => <div key={group.kode}><label htmlFor={`offline-spec-${group.kode}`}>{group.nama}</label><select id={`offline-spec-${group.kode}`} value={specs[group.kode]} onChange={(event) => setSpecs((current) => ({ ...current, [group.kode]: event.target.value }))}>{group.pilihan.map((choice) => <option key={choice.kode} value={choice.kode}>{choice.nama}</option>)}</select></div>)}</div>
        <label className="note-label" htmlFor="offline-note">Catatan untuk petugas <span>Opsional</span></label>
        <textarea id="offline-note" maxLength="1000" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Catatan pekerjaan…" />
      </section>

      <section className="customer-card offline-payment-card">
        <div><span className="eyebrow">PEMBAYARAN TOKO</span><h2>Bayar tunai</h2><p>Pesanan berstatus diproses setelah pembayaran diterima.</p></div>
        <label className="payment-received-toggle"><input type="checkbox" checked={paid} onChange={(event) => setPaid(event.target.checked)} /><span><b>Pembayaran tunai sudah diterima</b><small>{paid ? 'Akan langsung masuk antrean produksi.' : 'Pesanan akan menunggu pembayaran.'}</small></span></label>
      </section>

      <div className="order-submit-bar"><div><span>Total pesanan</span><strong>{formatCurrency(total)}</strong><small>Hitungan mengikuti tarif yang disimpan admin.</small></div><button className="button button-coral" type="submit" disabled={busy || !ready}>{busy ? 'Menyimpan…' : 'Simpan pesanan toko'} <span aria-hidden="true">→</span></button></div>
      {!ready && <p className="form-message error-message">Atur tarif layanan terlebih dahulu sebelum membuat pesanan.</p>}
      {error && <p className="form-message error-message" role="alert">{error}</p>}
    </form>
  )
}
