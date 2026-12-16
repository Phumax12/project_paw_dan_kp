import { useMemo, useRef, useState } from 'react'
import { apiRequest, formatCurrency } from './api'
import { estimateTotal, initialSpecs } from './orderPricing'

const ACCEPTED_FILES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg'
const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_TOTAL_BYTES = 100 * 1024 * 1024
const MAX_FILE_COUNT = 20

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function OrderComposer({ user, token, tariff, onCreated }) {
  const [lines, setLines] = useState([{ kode_layanan: '', jumlah_halaman: 1, jumlah_rangkap: 1 }])
  const [specs, setSpecs] = useState(() => initialSpecs(tariff))
  const [files, setFiles] = useState([])
  const [whatsapp, setWhatsapp] = useState(user.no_whatsapp || '')
  const [paymentMethod, setPaymentMethod] = useState('transfer_bank')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileInput = useRef(null)
  const totalBytes = files.reduce((total, file) => total + file.size, 0)
  const total = useMemo(() => estimateTotal(lines, specs, tariff), [lines, specs, tariff])
  const hasSelectedServices = lines.every((line) => line.kode_layanan)
  const tariffReady = lines.every((line) => tariff.layanan.some((service) => service.kode === line.kode_layanan && service.harga_per_unit > 0))

  const addFiles = (selectedFiles) => {
    setError('')
    const combined = [...files]
    for (const file of selectedFiles) {
      if (combined.length >= MAX_FILE_COUNT) {
        setError(`Maksimal ${MAX_FILE_COUNT} file per pesanan.`)
        break
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`${file.name}: ukuran file maksimal 20 MB.`)
        continue
      }
      if (combined.some((existing) => existing.name === file.name && existing.size === file.size)) continue
      combined.push(file)
    }
    if (combined.reduce((sum, file) => sum + file.size, 0) > MAX_TOTAL_BYTES) {
      setError('Total ukuran file maksimal 100 MB.')
      return
    }
    setFiles(combined)
  }

  const updateLine = (index, field, value) => {
    setLines((current) => current.map((line, lineIndex) => (
      lineIndex === index ? { ...line, [field]: value } : line
    )))
  }

  const addService = () => {
    const selected = lines.map((line) => line.kode_layanan)
    const next = tariff.layanan.find((service) => !selected.includes(service.kode))
    if (next) setLines((current) => [...current, { kode_layanan: next.kode, jumlah_halaman: 1, jumlah_rangkap: 1 }])
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!files.length) {
      setError('Pilih file yang ingin dicetak terlebih dahulu.')
      return
    }
    if (lines.some((line) => !line.kode_layanan)) {
      setError('Pilih layanan untuk setiap baris pesanan.')
      return
    }
    if (!tariffReady) {
      setError('Tarif layanan belum diatur admin. Pesanan belum dapat dikirim.')
      return
    }

    setBusy(true)
    const formData = new FormData()
    formData.append('order', JSON.stringify({
      rincian_layanan: lines.map((line) => ({
        kode_layanan: line.kode_layanan,
        jumlah_halaman: Number(line.jumlah_halaman),
        jumlah_rangkap: Number(line.jumlah_rangkap),
      })),
      no_whatsapp: whatsapp.trim(),
      spesifikasi: specs,
      catatan: note,
      metode_pembayaran: paymentMethod,
    }))
    files.forEach((file) => formData.append('berkas', file, file.name))

    try {
      const order = await apiRequest('/pesanan-print', { method: 'POST', body: formData, token })
      onCreated(order)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="customer-order-form" onSubmit={submit}>
      <section className="customer-card customer-identity">
        <div className="card-heading"><div><span className="eyebrow">DETAIL PEMESAN</span><h2>Pesanan atas nama</h2></div><span className="identity-lock">AKUN AKTIF</span></div>
        <div className="identity-fields"><div><small>Nama akun</small><strong>{user.username}</strong></div><div><label htmlFor="order-whatsapp">Nomor WhatsApp</label><input id="order-whatsapp" type="tel" required pattern="\+?[0-9][0-9\s\(\)\-]{7,19}" readOnly={Boolean(user.no_whatsapp)} value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} /></div></div>
      </section>

      <section className="customer-card">
        <div className="card-heading"><div><span className="eyebrow">01 / BERKAS</span><h2>File yang ingin dicetak</h2><p>PDF, dokumen Office, atau gambar. Maks. 20 MB per file, 100 MB per pesanan.</p></div></div>
        <div className="upload-dropzone">
          <span className="upload-symbol" aria-hidden="true">↑</span>
          <strong>Pilih satu atau beberapa file</strong>
          <span>File disimpan privat dan hanya dapat dibuka pelanggan serta admin.</span>
          <div className="upload-actions">
            <button type="button" className="button button-quiet" onClick={() => fileInput.current?.click()}>Pilih file</button>
          </div>
          <input ref={fileInput} className="visually-hidden" type="file" accept={ACCEPTED_FILES} multiple onChange={(event) => { addFiles(Array.from(event.target.files || [])); event.target.value = '' }} />
        </div>
        {files.length > 0 && <div className="selected-files">
          <div className="selected-files-top"><strong>{files.length} file dipilih</strong><span>{formatBytes(totalBytes)} dari 100 MB</span></div>
          {files.map((file, index) => <div className="selected-file-row" key={`${file.name}-${file.size}-${index}`}><span className="file-chip">FILE</span><span className="selected-file-name" title={file.name}>{file.name}</span><small>{formatBytes(file.size)}</small><button type="button" aria-label={`Hapus ${file.name}`} onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}>×</button></div>)}
        </div>}
      </section>

      <section className="customer-card">
        <div className="card-heading"><div><span className="eyebrow">02 / JENIS PEKERJAAN</span><h2>Pilih layanan</h2><p>Gabungkan beberapa layanan dalam satu pesanan.</p></div><button className="text-action" type="button" onClick={addService} disabled={lines.length >= tariff.layanan.length}>＋ Tambah layanan</button></div>
        <div className="service-lines">
          {lines.map((line, index) => {
            const selectedService = tariff.layanan.find((service) => service.kode === line.kode_layanan)
            return <div className="customer-service-line" key={`${line.kode_layanan}-${index}`}>
              <div className="service-line-title"><span>{String(index + 1).padStart(2, '0')}</span><strong>Layanan {index + 1}</strong>{selectedService && <small>{formatCurrency(selectedService.harga_per_unit)} / {selectedService.satuan}</small>}</div>
              <div className="form-columns customer-line-fields">
                <div><label htmlFor={`service-kind-${index}`}>Jenis layanan</label><select id={`service-kind-${index}`} required value={line.kode_layanan} onChange={(event) => updateLine(index, 'kode_layanan', event.target.value)}><option value="" disabled>Pilih layanan</option>{tariff.layanan.map((service) => <option key={service.kode} value={service.kode} disabled={lines.some((other, otherIndex) => otherIndex !== index && other.kode_layanan === service.kode)}>{service.nama}</option>)}</select></div>
                <div><label htmlFor={`pages-${index}`}>Jumlah halaman</label><input id={`pages-${index}`} type="number" min="1" max="10000" required value={line.jumlah_halaman} onChange={(event) => updateLine(index, 'jumlah_halaman', event.target.value)} /></div>
                <div><label htmlFor={`copies-${index}`}>Jumlah rangkap</label><input id={`copies-${index}`} type="number" min="1" max="1000" required value={line.jumlah_rangkap} onChange={(event) => updateLine(index, 'jumlah_rangkap', event.target.value)} /></div>
              </div>
              {lines.length > 1 && <button className="remove-service-line" type="button" onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>Hapus layanan</button>}
            </div>
          })}
        </div>
      </section>

      <section className="customer-card">
        <div className="card-heading"><div><span className="eyebrow">03 / OPSI TAMBAHAN</span><h2>Sesuaikan hasil cetak</h2></div></div>
        <div className="specification-grid">
          {tariff.opsi.map((group) => <div key={group.kode}><label htmlFor={`spec-${group.kode}`}>{group.nama}</label><select id={`spec-${group.kode}`} value={specs[group.kode]} onChange={(event) => setSpecs((current) => ({ ...current, [group.kode]: event.target.value }))}>{group.pilihan.map((choice) => <option key={choice.kode} value={choice.kode}>{choice.nama}{choice.harga_tambahan ? ` (+${formatCurrency(choice.harga_tambahan)}/${group.basis})` : ''}</option>)}</select></div>)}
        </div>
        <label className="note-label" htmlFor="order-note">Catatan untuk petugas <span>Opsional</span></label>
        <textarea id="order-note" maxLength="1000" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Contoh: Tolong cetak dengan rapi, jangan dipotong…" />
      </section>

      <section className="customer-card payment-choice-card">
        <div className="card-heading"><div><span className="eyebrow">04 / PEMBAYARAN</span><h2>Pilih metode pembayaran</h2></div></div>
        <div className="payment-choice-list">
          <label className={paymentMethod === 'transfer_bank' ? 'payment-choice selected' : 'payment-choice'}><input type="radio" name="payment-method" value="transfer_bank" checked={paymentMethod === 'transfer_bank'} onChange={() => setPaymentMethod('transfer_bank')} /><span className="payment-choice-icon">↗</span><span><strong>Transfer bank</strong><small>{tariff.pembayaran.bank} · {tariff.pembayaran.nomor_rekening}</small></span><i /></label>
          <label className={paymentMethod === 'qris' ? 'payment-choice selected' : 'payment-choice'}><input type="radio" name="payment-method" value="qris" checked={paymentMethod === 'qris'} onChange={() => setPaymentMethod('qris')} /><span className="payment-choice-icon qris-icon">▦</span><span><strong>QRIS</strong><small>{tariff.pembayaran.label_qris}</small></span><i /></label>
        </div>
        {tariff.pembayaran.demo && <p className="demo-payment-note">Mode demo: detail pembayaran belum aktif untuk transaksi nyata.</p>}
      </section>

      <div className="order-submit-bar">
        <div><span>Estimasi total</span><strong>{formatCurrency(total)}</strong><small>Harga dihitung dari tarif yang ditetapkan admin.</small></div>
        <button className="button button-coral" type="submit" disabled={busy || !tariffReady}>{busy ? 'Mengirim pesanan…' : 'Kirim pesanan'} <span aria-hidden="true">→</span></button>
      </div>
      {hasSelectedServices && !tariffReady && <p className="form-message error-message">Tarif untuk layanan pilihan belum diatur admin. Pesanan akan aktif setelah tarif disimpan.</p>}
      {error && <p className="form-message error-message" role="alert">{error}</p>}
    </form>
  )
}
