import { useEffect, useState } from 'react'
import { downloadFile, fetchProtectedFile, formatCurrency, formatDate } from './api'
import ManagementModal from './ManagementModal'
import { STATUS_LABELS } from './orderStatuses'
import { formatSpecifications } from './orderPricing'

function ProofPreview({ preview, onClose, token, orderId }) {
  const [error, setError] = useState('')
  if (!preview) return null
  const isPdf = /\.pdf$/i.test(preview.name)
  const download = async () => {
    setError('')
    try {
      await downloadFile(`/pesanan-print/${orderId}/bukti-pembayaran`, token, preview.name)
    } catch (requestError) {
      setError(requestError.message)
    }
  }
  return (
    <ManagementModal title="Bukti pembayaran" onClose={onClose}>
      <div className="proof-preview">
        <p><b>{preview.name}</b> · {isPdf ? 'Dokumen PDF' : 'Gambar bukti'}</p>
        {isPdf
          ? <iframe title={`Bukti pembayaran ${preview.name}`} src={preview.url} />
          : <img src={preview.url} alt={`Bukti pembayaran ${preview.name}`} />}
        {error && <p className="form-message error-message" role="alert">{error}</p>}
        <div className="management-form-actions"><button type="button" className="button button-quiet" onClick={onClose}>Tutup</button><button type="button" className="button button-dark" onClick={download}>Unduh bukti</button></div>
      </div>
    </ManagementModal>
  )
}

export default function AdminOrderCard({ order, token, onUpdate, onDelete, onEdit, onWork, tariff, isOwner }) {
  const [preview, setPreview] = useState(null)
  const [fileError, setFileError] = useState('')
  const [loadingPreview, setLoadingPreview] = useState(false)
  const lines = (order.rincian_layanan || []).map((line) => ({
    ...line,
    nama: line.nama_layanan || tariff.layanan.find((service) => service.kode === line.kode_layanan)?.nama || line.layanan?.nama || 'Layanan lama',
    nama_berkas: Number.isInteger(line.berkas_index) ? order.berkas?.[line.berkas_index]?.nama_asli : null,
  }))
  const whatsapp = order.no_whatsapp || order.kontak?.no_hp || '—'
  const statusLabel = STATUS_LABELS[order.status] || order.status

  useEffect(() => () => {
    if (preview?.url) URL.revokeObjectURL(preview.url)
  }, [preview])

  const showProof = async () => {
    setLoadingPreview(true)
    setFileError('')
    try {
      const blob = await fetchProtectedFile(`/pesanan-print/${order._id}/bukti-pembayaran`, token)
      setPreview({ url: URL.createObjectURL(blob), name: order.bukti_pembayaran.nama_asli })
    } catch (requestError) {
      setFileError(requestError.message)
    } finally {
      setLoadingPreview(false)
    }
  }

  const download = (path, filename) => downloadFile(path, token, filename).catch((requestError) => setFileError(requestError.message))

  return (
    <article className="admin-order-card">
      <div className="admin-order-heading">
        <div><span className="eyebrow">{order.kode_pesanan} · {formatDate(order.createdAt)}{order.sumber_pesanan === 'toko' && <i className="origin-chip">PESANAN TOKO</i>}</span><h2>{order.nama_pelanggan}</h2><a href={`https://wa.me/${whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp · {whatsapp}</a></div>
        <span className={`status-pill status-${order.status === 'belum_dikerjakan' ? 'diterima' : order.status === 'sedang_dikerjakan' ? 'diproses' : order.status}`}>{statusLabel}</span>
      </div>
      <div className="admin-order-details">
        <div><small>LAYANAN</small>{lines.map((line, index) => <p key={`${line._id || line.kode_layanan}-${index}`}>{line.nama}{line.nama_berkas && <small className="order-line-file"> · {line.nama_berkas}</small>} <span>{line.jumlah_halaman || line.jumlah || 1} halaman × {line.jumlah_rangkap || 1} rangkap</span></p>)}</div>
        <div><small>SPESIFIKASI</small>{lines.some((line) => line.spesifikasi)
          ? lines.map((line, index) => <p key={`${line._id || line.kode_layanan}-${index}`}>{line.nama}{line.nama_berkas && <small className="order-line-file"> · {line.nama_berkas}</small>} <span>{formatSpecifications(line.spesifikasi, tariff) || '—'}</span></p>)
          : <p>{order.spesifikasi ? formatSpecifications(order.spesifikasi, tariff) : 'Pesanan lama'}</p>}</div>
        <div><small>TOTAL / METODE</small><p><strong>{formatCurrency(order.total_biaya)}</strong></p><p>{order.metode_pembayaran === 'qris' ? 'QRIS' : order.metode_pembayaran === 'e_wallet' ? 'E-Wallet' : order.metode_pembayaran === 'tunai' ? 'Tunai' : 'Transfer bank'}</p></div>
      </div>
      {order.catatan && <p className="admin-note"><b>Catatan pelanggan:</b> {order.catatan}</p>}
      <div className="admin-order-files">
        <div><small>FILE PESANAN</small>{order.berkas?.length ? order.berkas.map((file) => <button key={file._id} type="button" className="file-download" onClick={() => download(`/pesanan-print/${order._id}/berkas/${file._id}`, file.nama_asli)}>{file.nama_asli} ↓</button>) : <span>Tidak ada lampiran</span>}</div>
        {order.bukti_pembayaran && <div><small>BUKTI PEMBAYARAN</small><button type="button" className="file-download" onClick={showProof} disabled={loadingPreview}>{loadingPreview ? 'Membuka…' : `Lihat ${order.bukti_pembayaran.nama_asli}`}</button></div>}
      </div>
      {fileError && <p className="form-message error-message" role="alert">{fileError}</p>}
      <div className="admin-order-footer">
        <span className={`payment-status ${order.status_pembayaran === 'lunas' ? 'paid' : ''}`}>Pembayaran: {order.status_pembayaran || 'belum diverifikasi'}</span>
        <div className="admin-order-actions">
          {!isOwner && <button type="button" className="button button-dark" onClick={() => onWork(order)}>{order.status === 'belum_dikerjakan' ? 'Kerjakan →' : order.status === 'sedang_dikerjakan' ? 'Lanjutkan →' : 'Lihat pesanan →'}</button>}
          {isOwner && order.status_pembayaran === 'menunggu_verifikasi' && <>
            <button type="button" className="button button-quiet reject-payment" onClick={() => onUpdate(order, 'tolak')}>Tolak bukti</button>
            <button type="button" className="button button-dark" onClick={() => onUpdate(order, 'konfirmasi')}>Konfirmasi pembayaran</button>
          </>}
          {isOwner && order.sumber_pesanan === 'toko' && order.metode_pembayaran === 'tunai' && order.status_pembayaran === 'belum_dibayar' && <button type="button" className="button button-dark" onClick={() => onUpdate(order, 'konfirmasi')}>Konfirmasi tunai</button>}
          {isOwner && order.status_pembayaran === 'lunas' && order.status === 'belum_dikerjakan' && <button type="button" className="button button-quiet" onClick={() => onUpdate(order, 'sedang_dikerjakan')}>Mulai kerjakan</button>}
          {isOwner && order.status_pembayaran === 'lunas' && order.status === 'sedang_dikerjakan' && <button type="button" className="button button-quiet" onClick={() => onUpdate(order, 'selesai')}>Konfirmasi selesai</button>}
          {isOwner && <button type="button" className="button button-quiet" onClick={() => onEdit(order)}>Edit detail</button>}
          {isOwner && <button type="button" className="admin-delete-button" onClick={() => onDelete(order)}>Hapus pesanan</button>}
        </div>
      </div>
      {preview && <ProofPreview preview={preview} token={token} orderId={order._id} onClose={() => {
        URL.revokeObjectURL(preview.url)
        setPreview(null)
      }} />}
    </article>
  )
}
