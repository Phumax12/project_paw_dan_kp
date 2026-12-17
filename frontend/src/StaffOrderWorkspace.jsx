import { useEffect, useState } from 'react'
import { downloadFile, fetchProtectedFile, formatCurrency, formatDate } from './api'
import { STATUS_LABELS } from './orderStatuses'
import { formatSpecifications } from './orderPricing'

export default function StaffOrderWorkspace({ order, token, tariff, onBack, onUpdate }) {
  const [previewUrl, setPreviewUrl] = useState('')
  const [fileError, setFileError] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const proofIsPdf = /\.pdf$/i.test(order.bukti_pembayaran?.nama_asli || '')
  const paymentPending = order.status_pembayaran === 'menunggu_verifikasi'
  const paymentUnpaid = order.status_pembayaran !== 'lunas'
  const isWalkIn = order.sumber_pesanan === 'toko'
  const lines = (order.rincian_layanan || []).map((line) => ({
    ...line,
    nama: line.nama_layanan || tariff.layanan.find((service) => service.kode === line.kode_layanan)?.nama || line.layanan?.nama || 'Layanan lama',
    nama_berkas: Number.isInteger(line.berkas_index) ? order.berkas?.[line.berkas_index]?.nama_asli : null,
  }))

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const update = async (value, type = 'status') => {
    setBusy(true)
    setError('')
    try {
      await onUpdate(order, value, type)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const inspectProof = async () => {
    setFileError('')
    try {
      const blob = await fetchProtectedFile(`/pesanan-print/${order._id}/bukti-pembayaran`, token)
      setPreviewUrl(URL.createObjectURL(blob))
    } catch (requestError) {
      setFileError(requestError.message)
    }
  }

  return (
    <div className="staff-workspace">
      <button type="button" className="staff-back-button" onClick={onBack}>← Kembali ke antrean</button>
      <section className="customer-card staff-work-header">
        <div><span className="eyebrow">{order.kode_pesanan} · {formatDate(order.createdAt)}{isWalkIn && <i className="origin-chip">PESANAN TOKO</i>}</span><h2>{order.nama_pelanggan}</h2><p>{order.no_whatsapp || 'Tidak ada nomor WhatsApp'}</p></div>
        <span className={`status-pill status-${order.status === 'belum_dikerjakan' ? 'diterima' : order.status === 'sedang_dikerjakan' ? 'diproses' : order.status}`}>{STATUS_LABELS[order.status] || order.status}</span>
      </section>

      <section className="customer-card staff-work-section">
        <div className="card-heading"><div><span className="eyebrow">01 / BERKAS KERJA</span><h2>Periksa file pesanan</h2><p>Unduh dan buka file ini untuk dicetak sebelum menyelesaikan pesanan.</p></div></div>
        {order.berkas?.length ? <div className="staff-file-list">{order.berkas.map((file) => <div className="staff-file-row" key={file._id}><span className="file-chip">FILE</span><span>{file.nama_asli}</span><button type="button" className="file-download" onClick={() => downloadFile(`/pesanan-print/${order._id}/berkas/${file._id}`, token, file.nama_asli).catch((requestError) => setFileError(requestError.message))}>Unduh ↓</button></div>)}</div> : <p className="staff-info-note">Pesanan toko ini tidak memiliki file yang diunggah; berkas dapat diterima langsung di konter.</p>}
      </section>

      <section className="customer-card staff-work-section">
        <div className="card-heading"><div><span className="eyebrow">02 / PEMBAYARAN</span><h2>Periksa bukti pembayaran</h2><p>Pastikan bukti sesuai sebelum konfirmasi dan mulai mencetak.</p></div><span className={`payment-status ${order.status_pembayaran === 'lunas' ? 'paid' : ''}`}>{order.status_pembayaran === 'lunas' ? 'LUNAS' : order.status_pembayaran?.replaceAll('_', ' ')}</span></div>
        {order.bukti_pembayaran ? <div className="staff-proof">
          <div className="staff-proof-meta"><strong>{order.bukti_pembayaran.nama_asli}</strong><small>{proofIsPdf ? 'Dokumen PDF' : 'Gambar bukti'}</small></div>
          <button type="button" className="button button-quiet" onClick={inspectProof}>Lihat bukti</button>
          <button type="button" className="file-download" onClick={() => downloadFile(`/pesanan-print/${order._id}/bukti-pembayaran`, token, order.bukti_pembayaran.nama_asli).catch((requestError) => setFileError(requestError.message))}>Unduh ↓</button>
        </div> : <p className="staff-info-note">{isWalkIn ? 'Pesanan dibuat langsung di toko; cek pembayaran tunai dengan pelanggan.' : 'Pelanggan belum mengunggah bukti pembayaran.'}</p>}
        {isWalkIn && order.metode_pembayaran === 'tunai' && paymentUnpaid && <button type="button" className="button button-dark" disabled={busy} onClick={() => update('konfirmasi', 'payment')}>{busy ? 'Menyimpan…' : 'Konfirmasi pembayaran tunai'}</button>}
        {paymentPending && <div className="staff-payment-actions"><button type="button" className="button button-quiet reject-payment" disabled={busy} onClick={() => update('tolak', 'payment')}>Tolak bukti</button><button type="button" className="button button-dark" disabled={busy} onClick={() => update('konfirmasi', 'payment')}>{busy ? 'Menyimpan…' : 'Konfirmasi pembayaran'}</button></div>}
        {order.status_pembayaran === 'ditolak' && <p className="payment-rejected">Bukti pembayaran ditolak. Minta pelanggan mengunggah bukti yang benar.</p>}
      </section>

      <section className="customer-card staff-work-section">
        <div className="card-heading"><div><span className="eyebrow">03 / RINCIAN CETAK</span><h2>Instruksi pekerjaan</h2></div><strong className="staff-order-total">{formatCurrency(order.total_biaya)}</strong></div>
        <div className="admin-order-details">
          <div><small>LAYANAN</small>{lines.map((line, index) => <p key={`${line.kode_layanan}-${index}`}>{line.nama}{line.nama_berkas && <small className="order-line-file"> · {line.nama_berkas}</small>} <span>{line.jumlah_halaman || line.jumlah || 1} halaman × {line.jumlah_rangkap || 1} rangkap</span></p>)}</div>
          <div><small>SPESIFIKASI</small>{lines.some((line) => line.spesifikasi)
            ? lines.map((line, index) => <p key={`${line.kode_layanan}-${index}`}>{line.nama}{line.nama_berkas && <small className="order-line-file"> · {line.nama_berkas}</small>} <span>{formatSpecifications(line.spesifikasi, tariff) || '—'}</span></p>)
            : <p>{order.spesifikasi ? formatSpecifications(order.spesifikasi, tariff) : 'Pesanan lama'}</p>}</div>
          <div><small>METODE PEMBAYARAN</small><p>{order.metode_pembayaran === 'qris' ? 'QRIS' : order.metode_pembayaran === 'e_wallet' ? 'E-Wallet' : order.metode_pembayaran === 'tunai' ? 'Tunai' : 'Transfer bank'}</p></div>
        </div>
        {order.catatan && <p className="admin-note"><b>Catatan pelanggan:</b> {order.catatan}</p>}
      </section>

      {fileError && <p className="form-message error-message" role="alert">{fileError}</p>}
      {error && <p className="form-message error-message" role="alert">{error}</p>}
      <div className="staff-work-action">
        {order.status === 'belum_dikerjakan' && <><p>{paymentUnpaid ? 'Konfirmasi pembayaran terlebih dahulu agar pesanan dapat mulai dikerjakan.' : 'Periksa file dan spesifikasi, lalu mulai pekerjaan cetak.'}</p><button type="button" className="button button-coral" disabled={busy || paymentUnpaid || (!isWalkIn && !order.bukti_pembayaran)} onClick={() => update('sedang_dikerjakan')}>{busy ? 'Memulai…' : 'Mulai kerjakan →'}</button></>}
        {order.status === 'sedang_dikerjakan' && <><p>Setelah file selesai dicetak, konfirmasikan pekerjaan kepada pelanggan.</p><button type="button" className="button button-coral" disabled={busy} onClick={() => update('selesai')}>{busy ? 'Menyimpan…' : 'Konfirmasi pesanan selesai ✓'}</button></>}
        {order.status === 'selesai' && <p className="staff-complete-note">Pesanan ini sudah selesai diproses.</p>}
      </div>
      {previewUrl && <div className="management-overlay" onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          URL.revokeObjectURL(previewUrl)
          setPreviewUrl('')
        }
      }}><section className="management-modal proof-preview" role="dialog" aria-modal="true" aria-label="Bukti pembayaran"><div className="management-modal-heading"><div><span className="eyebrow">BUKTI PEMBAYARAN</span><h2>{order.bukti_pembayaran.nama_asli}</h2></div><button type="button" className="modal-close" onClick={() => { URL.revokeObjectURL(previewUrl); setPreviewUrl('') }} aria-label="Tutup">×</button></div>{proofIsPdf ? <iframe title={`Bukti pembayaran ${order.kode_pesanan}`} src={previewUrl} /> : <img src={previewUrl} alt={`Bukti pembayaran ${order.kode_pesanan}`} />}</section></div>}
    </div>
  )
}
