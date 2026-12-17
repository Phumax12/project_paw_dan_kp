import { useMemo, useRef, useState } from 'react'
import { apiRequest, formatCurrency } from './api'
import ManagementModal from './ManagementModal'
import { estimateTotal, formatSpecifications, initialSpecs } from './orderPricing'

const ACCEPTED_FILES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg'
const MAX_FILE_BYTES = 20 * 1024 * 1024
const MAX_TOTAL_BYTES = 100 * 1024 * 1024
const MAX_FILE_COUNT = 20

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function ServiceLineEditor({ line, position, tariff, onUpdate, onRemove, reservedServices = [], autoCount = false }) {
  const service = tariff.layanan.find((item) => item.kode === line.kode_layanan)

  return (
    <div className="customer-service-line">
      <div className="service-line-title">
        <strong>Layanan {position + 1}</strong>
        {service && <small>{formatCurrency(service.harga_per_unit)} / {service.satuan}</small>}
      </div>
      <div className="form-columns customer-line-fields">
        <div>
          <label htmlFor={`service-kind-${line.id}`}>Jenis layanan</label>
          <select id={`service-kind-${line.id}`} required value={line.kode_layanan} onChange={(event) => onUpdate(line.id, 'kode_layanan', event.target.value)}>
            <option value="" disabled>Pilih layanan</option>
            {tariff.layanan.map((item) => <option key={item.kode} value={item.kode} disabled={reservedServices.includes(item.kode)}>{item.nama}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`pages-${line.id}`}>Jumlah halaman</label>
          <input id={`pages-${line.id}`} type="number" min="1" max="10000" required readOnly={autoCount} title={autoCount ? 'Jumlah halaman dihitung otomatis dari file' : undefined} value={line.jumlah_halaman} onChange={(event) => onUpdate(line.id, 'jumlah_halaman', event.target.value)} />
        </div>
        <div>
          <label htmlFor={`copies-${line.id}`}>Jumlah rangkap</label>
          <input id={`copies-${line.id}`} type="number" min="1" max="1000" required value={line.jumlah_rangkap} onChange={(event) => onUpdate(line.id, 'jumlah_rangkap', event.target.value)} />
        </div>
      </div>
      <div className="service-line-specs">
        <h3>Sesuaikan hasil cetak</h3>
        <div className="specification-grid">
          {tariff.opsi.map((group) => <div key={group.kode}>
            <label htmlFor={`spec-${line.id}-${group.kode}`}>{group.nama}</label>
            <select id={`spec-${line.id}-${group.kode}`} value={line.spesifikasi[group.kode]} onChange={(event) => onUpdate(line.id, 'spesifikasi', { ...line.spesifikasi, [group.kode]: event.target.value })}>
              {group.pilihan.map((choice) => <option key={choice.kode} value={choice.kode}>{choice.nama}{choice.harga_tambahan ? ` (+${formatCurrency(choice.harga_tambahan)}/${group.basis})` : ''}</option>)}
            </select>
          </div>)}
        </div>
      </div>
      {onRemove && <button className="remove-service-line" type="button" onClick={onRemove}>Hapus layanan</button>}
    </div>
  )
}

export default function OrderComposer({ user, token, tariff, onCreated }) {
  const keySequence = useRef(0)
  const nextKey = (prefix) => `${prefix}-${++keySequence.current}`
  const createServiceLine = (kodeLayanan = '', fileId, jumlahHalaman = 1) => ({
    id: nextKey('service'),
    ...(fileId ? { file_id: fileId } : {}),
    kode_layanan: kodeLayanan,
    jumlah_halaman: jumlahHalaman,
    jumlah_rangkap: 1,
    spesifikasi: initialSpecs(tariff),
  })
  const [lines, setLines] = useState([{
    id: 'service-initial',
    kode_layanan: '',
    jumlah_halaman: 1,
    jumlah_rangkap: 1,
    spesifikasi: initialSpecs(tariff),
  }])
  const [files, setFiles] = useState([])
  const [selectedFileId, setSelectedFileId] = useState('')
  const [whatsapp, setWhatsapp] = useState(user.no_whatsapp || '')
  const [paymentMethod, setPaymentMethod] = useState('transfer_bank')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [countingPages, setCountingPages] = useState(false)
  const fileInput = useRef(null)
  const multipleFiles = files.length > 1
  const totalBytes = files.reduce((total, entry) => total + entry.file.size, 0)
  const total = useMemo(() => estimateTotal(lines, tariff), [lines, tariff])
  const hasSelectedServices = lines.length > 0 && lines.every((line) => line.kode_layanan)
  const everyFileHasService = !multipleFiles || files.every((file) => lines.some((line) => line.file_id === file.id && line.kode_layanan))
  const tariffReady = lines.length > 0 && lines.every((line) => tariff.layanan.some((service) => service.kode === line.kode_layanan && service.harga_per_unit > 0))
  const selectedFile = files.find((entry) => entry.id === selectedFileId)
  const selectedFileLines = selectedFile ? lines.filter((line) => line.file_id === selectedFile.id) : []

  const addFiles = async (selectedFiles) => {
    setError('')
    const combined = [...files]
    const newFiles = []
    for (const file of selectedFiles) {
      if (combined.some((existing) => existing.file.name === file.name && existing.file.size === file.size)) continue
      if (combined.length >= MAX_FILE_COUNT) {
        setError(`Maksimal ${MAX_FILE_COUNT} file per pesanan.`)
        break
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`${file.name}: ukuran file maksimal 20 MB.`)
        continue
      }
      const entry = { id: nextKey('file'), file }
      combined.push(entry)
      newFiles.push(entry)
    }
    if (combined.reduce((sum, entry) => sum + entry.file.size, 0) > MAX_TOTAL_BYTES) {
      setError('Total ukuran file maksimal 100 MB.')
      return
    }
    if (!newFiles.length) return

    setCountingPages(true)
    const formData = new FormData()
    newFiles.forEach(({ file }) => formData.append('berkas', file, file.name))
    try {
      const result = await apiRequest('/pesanan-print/analisis-halaman', { method: 'POST', body: formData, token })
      if (!Array.isArray(result?.files) || result.files.length !== newFiles.length
        || result.files.some((entry) => !Number.isInteger(entry.jumlah_halaman) || entry.jumlah_halaman < 1)) {
        throw new Error('Server tidak mengembalikan jumlah halaman yang valid untuk setiap file.')
      }

      const addedFiles = newFiles.map((entry, index) => ({
        ...entry,
        pageCount: result.files[index].jumlah_halaman,
      }))
      const nextFiles = [...files, ...addedFiles]
      if (!multipleFiles && nextFiles.length > 1) {
        const firstFile = files[0] || addedFiles[0]
        setLines((current) => current
          .filter((line) => line.kode_layanan)
          .map((line) => ({ ...line, file_id: firstFile.id, jumlah_halaman: firstFile.pageCount })))
      } else if (nextFiles.length === 1) {
        setLines((current) => current.map((line) => ({ ...line, jumlah_halaman: nextFiles[0].pageCount })))
      }
      setFiles(nextFiles)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setCountingPages(false)
    }
  }

  const removeFile = (fileId) => {
    const remaining = files.filter((entry) => entry.id !== fileId)
    if (multipleFiles && remaining.length === 1) {
      const remainingLines = lines
        .filter((line) => line.file_id === remaining[0].id)
        .map((line) => ({ ...line, file_id: undefined }))
      setLines(remainingLines.length ? remainingLines : [createServiceLine('', undefined, remaining[0].pageCount)])
    } else if (multipleFiles) {
      setLines(lines.filter((line) => line.file_id !== fileId))
    }
    setFiles(remaining)
    setSelectedFileId('')
  }

  const updateLine = (lineId, field, value) => {
    setLines((current) => current.map((line) => (
      line.id === lineId ? { ...line, [field]: value } : line
    )))
  }

  const addService = () => {
    const selected = lines.map((line) => line.kode_layanan)
    const next = tariff.layanan.find((service) => !selected.includes(service.kode))
    if (next) setLines((current) => [...current, createServiceLine(next.kode, undefined, files[0]?.pageCount || 1)])
  }

  const openFileServices = (fileId) => {
    if (!lines.some((line) => line.file_id === fileId)) {
      const file = files.find((entry) => entry.id === fileId)
      setLines((current) => [...current, createServiceLine('', fileId, file?.pageCount || 1)])
    }
    setSelectedFileId(fileId)
  }

  const addFileService = (fileId) => {
    const fileLines = lines.filter((line) => line.file_id === fileId)
    if (fileLines.length >= tariff.layanan.length) return
    const selectedCodes = fileLines.map((line) => line.kode_layanan).filter(Boolean)
    const nextService = tariff.layanan.find((service) => !selectedCodes.includes(service.kode))
    const file = files.find((entry) => entry.id === fileId)
    if (nextService) setLines((current) => [...current, createServiceLine(nextService.kode, fileId, file?.pageCount || 1)])
  }

  const closeFileServices = () => {
    setLines((current) => current.filter((line) => line.file_id !== selectedFileId || line.kode_layanan))
    setSelectedFileId('')
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!files.length) {
      setError('Pilih file yang ingin dicetak terlebih dahulu.')
      return
    }
    if (multipleFiles && !everyFileHasService) {
      setError('Pilih minimal satu layanan untuk setiap file.')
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
    const fileIndexes = new Map(files.map((entry, index) => [entry.id, index]))
    formData.append('order', JSON.stringify({
      rincian_layanan: lines.map((line) => ({
        kode_layanan: line.kode_layanan,
        jumlah_halaman: Number(line.jumlah_halaman),
        jumlah_rangkap: Number(line.jumlah_rangkap),
        spesifikasi: line.spesifikasi,
        ...(line.file_id ? { berkas_index: fileIndexes.get(line.file_id) } : {}),
      })),
      no_whatsapp: whatsapp.trim(),
      catatan: note,
      metode_pembayaran: paymentMethod,
    }))
    files.forEach(({ file }) => formData.append('berkas', file, file.name))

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
        <div className="card-heading"><div><span className="eyebrow customer-red-accent">DETAIL PESANAN</span><h2>Pesanan atas nama</h2></div></div>
        <div className="identity-fields">
          <div>
            <span className="identity-field-label">Nama akun</span>
            <strong className="identity-account-name">{user.username}</strong>
          </div>
          <div>
            <label className="identity-field-label" htmlFor="order-whatsapp">Nomor WhatsApp</label>
            <input id="order-whatsapp" type="tel" required pattern="\+?[0-9][0-9\s\(\)\-]{7,19}" readOnly={Boolean(user.no_whatsapp)} value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} />
          </div>
        </div>
      </section>

      <section className="customer-card">
        <div className="card-heading"><div><h2>Pilih file</h2><p>PDF, dokumen Office, atau gambar. Maks. 20 MB per file, 100 MB per pesanan.</p></div></div>
        <div className="upload-dropzone">
          <span className="upload-symbol" aria-hidden="true">↑</span>
          <strong>{countingPages ? 'Sedang menghitung halaman…' : 'Pilih satu atau beberapa file'}</strong>
          <span>File disimpan privat dan hanya dapat dibuka pelanggan serta admin.</span>
          <div className="upload-actions">
            <button type="button" className="button button-quiet" disabled={countingPages} onClick={() => fileInput.current?.click()}>{countingPages ? 'Mohon tunggu…' : 'Pilih file'}</button>
          </div>
          <input ref={fileInput} className="visually-hidden" type="file" accept={ACCEPTED_FILES} multiple disabled={countingPages} onChange={(event) => { addFiles(Array.from(event.target.files || [])); event.target.value = '' }} />
        </div>
        {files.length > 0 && <div className="selected-files">
          <div className="selected-files-top"><strong>{files.length} file dipilih</strong><span>{formatBytes(totalBytes)} dari 100 MB</span></div>
          {multipleFiles && <p className="file-service-help">Pilih layanan untuk setiap file. Jumlah dan opsi cetak diatur melalui tombol pilih layanan.</p>}
          {files.map((entry) => {
            const fileLines = multipleFiles ? lines.filter((line) => line.file_id === entry.id && line.kode_layanan) : []
            return <div className="selected-file-entry" key={entry.id}>
              <div className="selected-file-row">
                <span className="file-chip">FILE</span>
                <span className="selected-file-name" title={entry.file.name}>{entry.file.name}</span>
                <small>{entry.pageCount} halaman</small>
                <small>{formatBytes(entry.file.size)}</small>
                {multipleFiles && <button type="button" className="choose-file-services" onClick={() => openFileServices(entry.id)}>{fileLines.length ? `Atur layanan (${fileLines.length})` : 'Pilih layanan'}</button>}
                <button type="button" aria-label={`Hapus ${entry.file.name}`} onClick={() => removeFile(entry.id)}>×</button>
              </div>
              {multipleFiles && <div className="file-service-assignment">
                {fileLines.length
                  ? fileLines.map((line) => {
                    const service = tariff.layanan.find((item) => item.kode === line.kode_layanan)
                    return <div className="file-service-summary-line" key={line.id}>
                      <strong>{service?.nama || 'Layanan'}</strong>
                      <span>{line.jumlah_halaman} halaman · {line.jumlah_rangkap} rangkap</span>
                      <small>{formatSpecifications(line.spesifikasi, tariff)}</small>
                    </div>
                  })
                  : <p className="file-service-empty">Belum ada layanan untuk file ini.</p>}
              </div>}
            </div>
          })}
        </div>}
      </section>

      {!multipleFiles && <section className="customer-card">
        <div className="card-heading"><div><h2>Pilih layanan</h2><p>Gabungkan beberapa layanan dalam satu pesanan.</p></div><button className="text-action" type="button" onClick={addService} disabled={lines.length >= tariff.layanan.length}>＋ Tambah layanan</button></div>
        <div className="service-lines">
          {lines.map((line, index) => <ServiceLineEditor
            key={line.id}
            line={line}
            position={index}
            tariff={tariff}
            onUpdate={updateLine}
            onRemove={lines.length > 1 ? () => setLines((current) => current.filter((item) => item.id !== line.id)) : null}
            reservedServices={lines.filter((item) => item.id !== line.id).map((item) => item.kode_layanan)}
            autoCount={files.length === 1}
          />)}
        </div>
      </section>}

      <section className="customer-card">
        <div className="card-heading"><div><h2>Catatan untuk petugas</h2><p>Opsional</p></div></div>
        <textarea id="order-note" maxLength="1000" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Contoh: Tolong cetak dengan rapi, jangan dipotong…" />
      </section>

      <section className="customer-card payment-choice-card">
        <div className="card-heading"><div><h2>Pilih metode pembayaran</h2></div></div>
        <div className="payment-choice-list">
          <label className={paymentMethod === 'transfer_bank' ? 'payment-choice selected' : 'payment-choice'}><input type="radio" name="payment-method" value="transfer_bank" checked={paymentMethod === 'transfer_bank'} onChange={() => setPaymentMethod('transfer_bank')} /><span className="payment-choice-icon">↗</span><span><strong>Transfer bank</strong><small>{tariff.pembayaran.bank} · {tariff.pembayaran.nomor_rekening}</small></span><i /></label>
          <label className={paymentMethod === 'qris' ? 'payment-choice selected' : 'payment-choice'}><input type="radio" name="payment-method" value="qris" checked={paymentMethod === 'qris'} onChange={() => setPaymentMethod('qris')} /><span className="payment-choice-icon qris-icon">▦</span><span><strong>QRIS</strong><small>{tariff.pembayaran.label_qris}</small></span><i /></label>
          <label className={paymentMethod === 'e_wallet' ? 'payment-choice selected' : 'payment-choice'}><input type="radio" name="payment-method" value="e_wallet" checked={paymentMethod === 'e_wallet'} onChange={() => setPaymentMethod('e_wallet')} /><span className="payment-choice-icon e-wallet-icon">EW</span><span><strong>E-Wallet</strong><small>{tariff.pembayaran.nama_e_wallet} · {tariff.pembayaran.nomor_e_wallet}</small></span><i /></label>
        </div>
      </section>

      <div className="order-submit-bar">
        <div><span>Estimasi total</span><strong>{formatCurrency(total)}</strong><small>Harga dihitung dari tarif yang ditetapkan admin.</small></div>
        <button className="button button-coral" type="submit" disabled={busy || countingPages || !tariffReady || !everyFileHasService}>{busy ? 'Mengirim pesanan…' : 'Kirim pesanan'} <span aria-hidden="true">→</span></button>
      </div>
      {multipleFiles && !everyFileHasService && <p className="form-message error-message">Pilih minimal satu layanan untuk setiap file sebelum mengirim pesanan.</p>}
      {hasSelectedServices && !tariffReady && <p className="form-message error-message">Tarif untuk layanan pilihan belum diatur admin. Pesanan akan aktif setelah tarif disimpan.</p>}
      {error && <p className="form-message error-message" role="alert">{error}</p>}
      {multipleFiles && selectedFile && <ManagementModal title="Atur layanan file" eyebrow="PILIHAN CETAK" onClose={closeFileServices}>
        <div className="file-service-modal-content">
          <div className="card-heading">
            <div><h2>Pilih layanan</h2><p>Atur jenis layanan, jumlah, dan hasil cetak untuk <strong>{selectedFile.file.name}</strong>.</p></div>
            <button className="text-action" type="button" onClick={() => addFileService(selectedFile.id)} disabled={selectedFileLines.length >= tariff.layanan.length || !tariff.layanan.some((service) => !selectedFileLines.some((line) => line.kode_layanan === service.kode))}>＋ Tambah layanan</button>
          </div>
          <div className="service-lines">
            {selectedFileLines.map((line, index) => <ServiceLineEditor
              key={line.id}
              line={line}
              position={index}
              tariff={tariff}
              onUpdate={updateLine}
              onRemove={() => setLines((current) => current.filter((item) => item.id !== line.id))}
              reservedServices={selectedFileLines.filter((item) => item.id !== line.id).map((item) => item.kode_layanan)}
              autoCount
            />)}
            {!selectedFileLines.length && <p className="file-service-empty">Klik “Tambah layanan” untuk memilih layanan cetak.</p>}
          </div>
          <div className="management-form-actions"><button type="button" className="button button-dark" onClick={closeFileServices}>Selesai</button></div>
        </div>
      </ManagementModal>}
    </form>
  )
}
