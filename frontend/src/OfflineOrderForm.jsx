import { useMemo, useRef, useState } from 'react'
import { apiRequest, formatCurrency } from './api'
import ManagementModal from './ManagementModal'
import { estimateTotal, initialSpecs } from './orderPricing'

const SERVICES = [
  { kode: 'print', label: 'Print' }, { kode: 'fotokopi', label: 'Fotokopi' },
  { kode: 'jilid', label: 'Jilid' }, { kode: 'laminasi', label: 'Laminating' },
  { kode: 'scan', label: 'Scan Dokumen' },
]
const MAX_FILES = 100

const formatBytes = (bytes) => bytes < 1024 * 1024
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

const makeLine = (kode, tariff, fileId, pages = 1) => ({
  id: `line-${kode}-${fileId || 'hard'}-${Date.now()}-${Math.random()}`,
  fileId, kode_layanan: kode, jumlah_halaman: pages, jumlah_rangkap: 1,
  jumlah_rangkap_fotokopi: 1, spesifikasi: initialSpecs(tariff),
})

export default function OfflineOrderForm({ token, tariff, onCreated }) {
  const [name, setName] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [orderType, setOrderType] = useState('soft_file')
  const [files, setFiles] = useState([])
  const [lines, setLines] = useState([])
  const [hardLines, setHardLines] = useState([])
  const [selectedFileId, setSelectedFileId] = useState('')
  const [note, setNote] = useState('')
  const [paid, setPaid] = useState(false)
  const [busy, setBusy] = useState(false)
  const [countingPages, setCountingPages] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef(null)
  const activeLines = orderType === 'soft_file' ? lines : hardLines
  const multipleFiles = files.length > 1
  const total = useMemo(() => estimateTotal(activeLines, tariff), [activeLines, tariff])
  const selectedFile = files.find((entry) => entry.id === selectedFileId)
  const selectedLines = selectedFile ? lines.filter((line) => line.fileId === selectedFile.id) : []
  const getChoice = (code) => tariff.opsi.find((group) => group.kode === code)
  const extraPrice = (code) => getChoice(code)?.pilihan.find((choice) => choice.kode === 'ya')?.harga_tambahan || 0

  const changeType = (type) => {
    setOrderType(type); setFiles([]); setLines([]); setHardLines([]); setSelectedFileId(''); setError('')
  }

  const addFiles = async (chosen) => {
    setError('')
    const additions = []
    for (const file of Array.from(chosen || [])) {
      if (files.some((entry) => entry.file.name === file.name && entry.file.size === file.size)) continue
      if (files.length + additions.length >= MAX_FILES) { setError(`Maksimal ${MAX_FILES} file.`); break }
      additions.push({ id: `file-${Date.now()}-${Math.random()}`, file })
    }
    if (!additions.length) return
    setCountingPages(true)
    const formData = new FormData()
    additions.forEach((entry) => formData.append('berkas', entry.file, entry.file.name))
    try {
      const result = await apiRequest('/pesanan-print/analisis-halaman', { method: 'POST', body: formData, token })
      if (!Array.isArray(result?.files) || result.files.length !== additions.length) throw new Error('Jumlah halaman file tidak dapat dihitung.')
      const analyzed = additions.map((entry, index) => ({ ...entry, pageCount: result.files[index].jumlah_halaman }))
      const nextFiles = [...files, ...analyzed]
      setFiles(nextFiles)
      if (nextFiles.length === 1) setLines([makeLine('print', tariff, nextFiles[0].id, nextFiles[0].pageCount)])
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setCountingPages(false)
    }
  }

  const removeFile = (fileId) => {
    setFiles((current) => current.filter((entry) => entry.id !== fileId))
    setLines((current) => current.filter((line) => line.fileId !== fileId))
  }

  const openFileServices = (file) => {
    setLines((current) => current.some((line) => line.fileId === file.id)
      ? current
      : [...current, makeLine('print', tariff, file.id, file.pageCount)])
    setSelectedFileId(file.id)
  }

  const toggleService = (kode, checked, fileId) => {
    if (orderType === 'soft_file') {
      setLines((current) => checked
        ? [...current.filter((line) => !(line.fileId === fileId && line.kode_layanan === kode)), makeLine(kode, tariff, fileId, files.find((entry) => entry.id === fileId)?.pageCount || 1)]
        : current.filter((line) => !(line.fileId === fileId && line.kode_layanan === kode)))
    } else {
      setHardLines((current) => checked
        ? [...current.filter((line) => line.kode_layanan !== kode), makeLine(kode, tariff)]
        : current.filter((line) => line.kode_layanan !== kode))
    }
  }

  const setLineField = (lineId, field, value) => {
    const setter = orderType === 'soft_file' ? setLines : setHardLines
    setter((current) => current.map((line) => line.id === lineId ? { ...line, [field]: value } : line))
  }
  const setLineSpec = (lineId, group, value) => {
    const setter = orderType === 'soft_file' ? setLines : setHardLines
    setter((current) => current.map((line) => line.id === lineId ? { ...line, spesifikasi: { ...line.spesifikasi, [group]: value } } : line))
  }

  const LineEditor = ({ line }) => {
    const service = tariff.layanan.find((item) => item.kode === line.kode_layanan)
    const printGroups = ['ukuran_kertas', 'warna', 'jenis_kertas', 'sisi_cetak']
    return <div className="customer-service-line" key={line.id}>
      <div className="service-line-title"><strong>{service?.nama || line.kode_layanan}</strong>{service && <small>{formatCurrency(service.harga_per_unit)} / {service.satuan}</small>}</div>
      {line.kode_layanan === 'fotokopi' && <div className="fotocopy-inline-count"><label>Jumlah rangkap</label><input type="number" min="1" required value={line.jumlah_rangkap_fotokopi} onChange={(event) => setLineField(line.id, 'jumlah_rangkap_fotokopi', event.target.value)} /></div>}
      {line.kode_layanan === 'print' && <div className="form-columns customer-line-fields">
        <div><label>Jumlah halaman</label><input type="number" min="1" required readOnly value={line.jumlah_halaman} /></div>
        <div><label>Jumlah rangkap</label><input type="number" min="1" required value={line.jumlah_rangkap} onChange={(event) => setLineField(line.id, 'jumlah_rangkap', event.target.value)} /></div>
      </div>}
      {['jilid', 'laminasi', 'scan'].includes(line.kode_layanan) && <div><label>Jumlah rangkap</label><input type="number" min="1" required value={line.jumlah_rangkap} onChange={(event) => setLineField(line.id, 'jumlah_rangkap', event.target.value)} /></div>}
      {line.kode_layanan === 'jilid' && getChoice('ukuran_jilid') && <label>Ukuran kertas jilid<select value={line.spesifikasi.ukuran_jilid} onChange={(event) => setLineSpec(line.id, 'ukuran_jilid', event.target.value)}>{getChoice('ukuran_jilid').pilihan.map((choice) => <option key={choice.kode} value={choice.kode}>{choice.nama}</option>)}</select></label>}
      {line.kode_layanan === 'laminasi' && getChoice('ukuran_laminasi') && <label>Ukuran kertas laminating<select value={line.spesifikasi.ukuran_laminasi} onChange={(event) => setLineSpec(line.id, 'ukuran_laminasi', event.target.value)}>{getChoice('ukuran_laminasi').pilihan.map((choice) => <option key={choice.kode} value={choice.kode}>{choice.nama}</option>)}</select></label>}
      {line.kode_layanan === 'print' && <div className="specification-grid">{printGroups.map((code) => getChoice(code) && <div key={code}><label>{getChoice(code).nama}</label><select value={line.spesifikasi[code]} onChange={(event) => setLineSpec(line.id, code, event.target.value)}>{getChoice(code).pilihan.map((choice) => <option key={choice.kode} value={choice.kode}>{choice.nama}</option>)}</select></div>)}</div>}
    </div>
  }

  const submit = async (event) => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      if (!activeLines.length) throw new Error('Pilih minimal satu layanan.')
      if (orderType === 'soft_file' && !files.length) throw new Error('Unggah minimal satu file.')
      if (orderType === 'soft_file' && multipleFiles && files.some((file) => !lines.some((line) => line.fileId === file.id))) throw new Error('Pilih minimal satu layanan untuk setiap file.')
      const data = {
        nama_pelanggan: name.trim(), no_whatsapp: whatsapp.trim(), jenis_pesanan: orderType,
        rincian_layanan: activeLines.map((line) => ({
          kode_layanan: line.kode_layanan, jumlah_halaman: Number(line.jumlah_halaman),
          jumlah_rangkap: Number(line.jumlah_rangkap), jumlah_rangkap_fotokopi: Number(line.jumlah_rangkap_fotokopi || 1),
          spesifikasi: line.spesifikasi,
          ...(orderType === 'soft_file' && multipleFiles ? { berkas_index: files.findIndex((entry) => entry.id === line.fileId) } : {}),
        })),
        catatan: note, sudah_dibayar: paid,
      }
      let body
      if (orderType === 'soft_file') {
        body = new FormData(); body.append('order', JSON.stringify(data))
        files.forEach((entry) => body.append('berkas', entry.file, entry.file.name))
      } else body = data
      onCreated(await apiRequest('/pesanan-print/offline', { method: 'POST', token, body }))
    } catch (requestError) { setError(requestError.message) } finally { setBusy(false) }
  }

  const ready = activeLines.length > 0 && activeLines.every((line) => tariff.layanan.some((service) => service.kode === line.kode_layanan && service.harga_per_unit > 0))
  const hardServices = SERVICES.filter((service) => service.kode !== 'print')

  return <form className="customer-order-form offline-order-form" onSubmit={submit}>
    <section className="customer-card"><div className="card-heading"><div><span className="eyebrow">JENIS PESANAN</span><h2>Jenis file pelanggan</h2></div></div><div className="print-extra-options">
      <label className="print-extra-option print-extra-choice"><input type="radio" checked={orderType === 'soft_file'} onChange={() => changeType('soft_file')} /> <span>Pesanan Soft File</span></label>
      <label className="print-extra-option print-extra-choice"><input type="radio" checked={orderType === 'hard_file'} onChange={() => changeType('hard_file')} /> <span>Pesanan Hard File</span></label>
    </div></section>
    <section className="customer-card offline-customer-card"><div className="card-heading"><div><span className="eyebrow">PESANAN WALK-IN</span><h2>Data pelanggan toko</h2></div></div><div className="form-columns offline-customer-fields">
      <label>Nama pelanggan<input required maxLength="100" value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label>Nomor WhatsApp<input type="tel" value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} placeholder="Opsional" /></label>
    </div></section>

    {orderType === 'soft_file' && <>
      <section className="customer-card"><div className="card-heading"><div><h2>Pilih file</h2><p>PDF atau gambar saja. Maks. total 3 MB per pesanan. Ubah dokumen Office menjadi PDF sebelum diunggah.</p></div></div>
        <div className="upload-dropzone"><span className="upload-symbol" aria-hidden="true">↑</span><strong>{countingPages ? 'Sedang menghitung halaman…' : 'Pilih satu atau beberapa file'}</strong><span>File disimpan privat dan hanya dapat dibuka pelanggan serta admin.</span><div className="upload-actions"><button type="button" className="button button-quiet" disabled={countingPages} onClick={() => fileInput.current?.click()}>Pilih file</button></div>
          <input ref={fileInput} className="visually-hidden" type="file" accept=".pdf,.png,.jpg,.jpeg" multiple onChange={(event) => { addFiles(event.target.files); event.target.value = '' }} />
        </div>
        {files.length > 0 && <div className="selected-files">
          <div className="selected-files-top"><strong>{files.length} file dipilih</strong><span>{formatBytes(files.reduce((sum, entry) => sum + entry.file.size, 0))} dari 3 MB</span></div>
          {files.map((file) => <div className="selected-file-row" key={file.id}>
            <span className="file-chip">FILE</span>
            <span className="selected-file-name" title={file.file.name}>{file.file.name}</span>
            <small>{file.pageCount || 0} halaman</small>
            <small>{formatBytes(file.file.size)}</small>
            {multipleFiles && <button type="button" className="choose-file-services" onClick={() => openFileServices(file)}>{lines.some((line) => line.fileId === file.id) ? 'Atur layanan' : 'Pilih layanan'}</button>}
            <button type="button" aria-label={`Hapus ${file.file.name}`} onClick={() => removeFile(file.id)}>×</button>
          </div>)}
        </div>}
      </section>
      {files.length > 0 && !multipleFiles && <section className="customer-card"><div className="card-heading"><div><h2>Pilih layanan</h2><p>Layanan cetak yang tersedia: Print.</p></div></div>
            <div className="service-lines">{lines.filter((line) => line.kode_layanan === 'print').map((line) => <LineEditor key={line.id} line={line} />)}</div>
            <div className="print-extra-options">
              {[
                { kode: 'jilid', label: 'Jilid', optionCode: 'jilid' },
                { kode: 'laminasi', label: 'Laminasi', optionCode: 'laminasi_cover' },
                { kode: 'fotokopi', label: 'Fotocopy', optionCode: 'fotocopy' },
              ].map((service) => {
                const line = lines.find((item) => item.fileId === files[0].id && item.kode_layanan === service.kode)
                return <div className="print-extra-option" key={service.kode}>
                  <label className="print-extra-choice"><input type="checkbox" checked={Boolean(line)} onChange={(event) => toggleService(service.kode, event.target.checked, files[0].id)} /><span>{service.label}</span></label>
                  {service.kode === 'fotokopi' && line
                    ? <span className="fotocopy-copies"><label>Jumlah rangkap</label><input type="number" min="1" required value={line.jumlah_rangkap_fotokopi} onChange={(event) => setLineField(line.id, 'jumlah_rangkap_fotokopi', event.target.value)} /></span>
                    : <small className="print-extra-price">{formatCurrency(extraPrice(service.optionCode))} / rangkap</small>}
                </div>
              })}
            </div>
            <div className="service-lines">{lines.filter((line) => !['print', 'fotokopi'].includes(line.kode_layanan)).map((line) => <LineEditor key={line.id} line={line} />)}</div>
      </section>}
    </>}

    {orderType === 'hard_file' && <section className="customer-card"><div className="card-heading"><div><h2>Pilih layanan</h2><p>Hard file tidak memiliki upload dan pilihan Print.</p></div></div>
      <div className="print-extra-options">{hardServices.map((service) => <label className="print-extra-option print-extra-choice" key={service.kode}><input type="checkbox" checked={hardLines.some((line) => line.kode_layanan === service.kode)} onChange={(event) => toggleService(service.kode, event.target.checked)} /><span>{service.label}</span></label>)}</div>
      <div className="service-lines">{hardLines.map((line) => <LineEditor key={line.id} line={line} />)}</div>
    </section>}

    <section className="customer-card"><div className="card-heading"><div><h2>Catatan untuk petugas</h2><p>Opsional</p></div></div><textarea maxLength="1000" value={note} onChange={(event) => setNote(event.target.value)} /></section>
    <section className="customer-card offline-payment-card"><div><span className="eyebrow">PEMBAYARAN TOKO</span><h2>Bayar tunai</h2></div><label className="payment-received-toggle"><input type="checkbox" checked={paid} onChange={(event) => setPaid(event.target.checked)} /><span><b>Pembayaran tunai sudah diterima</b></span></label></section>
    <div className="order-submit-bar"><div><span>Total pesanan</span><strong>{formatCurrency(total)}</strong></div><button className="button button-coral" type="submit" disabled={busy || countingPages || !ready || (orderType === 'soft_file' && !files.length)}>Konfirmasi pesanan <span>→</span></button></div>
    {error && <p className="form-message error-message" role="alert">{error}</p>}

    {multipleFiles && selectedFile && <ManagementModal title="Atur layanan file" eyebrow="PILIHAN CETAK" onClose={() => setSelectedFileId('')}><div className="file-service-modal-content">
      <div className="card-heading"><div><h2>{selectedFile.file.name}</h2><p>{selectedFile.pageCount} halaman</p></div></div>
      <div className="service-lines">{selectedLines.filter((line) => line.kode_layanan === 'print').map((line) => <LineEditor key={line.id} line={line} />)}</div>
      <div className="print-extra-options">
        {[{ kode: 'jilid', label: 'Jilid', optionCode: 'jilid' }, { kode: 'laminasi', label: 'Laminasi', optionCode: 'laminasi_cover' }, { kode: 'fotokopi', label: 'Fotocopy', optionCode: 'fotocopy' }].map((service) => {
          const line = selectedLines.find((item) => item.kode_layanan === service.kode)
          return <div className="print-extra-option" key={service.kode}><label className="print-extra-choice"><input type="checkbox" checked={Boolean(line)} onChange={(event) => toggleService(service.kode, event.target.checked, selectedFile.id)} /><span>{service.label}</span></label>{service.kode === 'fotokopi' && line ? <span className="fotocopy-copies"><label>Jumlah rangkap</label><input type="number" min="1" required value={line.jumlah_rangkap_fotokopi} onChange={(event) => setLineField(line.id, 'jumlah_rangkap_fotokopi', event.target.value)} /></span> : <small className="print-extra-price">{formatCurrency(extraPrice(service.optionCode))} / rangkap</small>}</div>
        })}
      </div>
      <div className="service-lines">{selectedLines.filter((line) => !['print', 'fotokopi'].includes(line.kode_layanan)).map((line) => <LineEditor key={line.id} line={line} />)}</div>
      <div className="management-form-actions"><button type="button" className="button button-dark" onClick={() => setSelectedFileId('')}>Selesai</button></div>
    </div></ManagementModal>}
  </form>
}
