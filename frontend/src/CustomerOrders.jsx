import { useState } from 'react'
import { apiRequest, downloadFile, formatCurrency, formatDate } from './api'
import { formatSpecifications } from './orderPricing'

const STATUS_LABELS = {
  belum_dikerjakan: 'Belum dikerjakan',
  sedang_dikerjakan: 'Sedang dalam proses',
  selesai: 'Selesai',
}
const MAX_BUKTI_BYTES = 3 * 1024 * 1024

export default function CustomerOrders({ orders, token, tariff, onRefresh }) {
  const [uploading, setUploading] = useState('')
  const [error, setError] = useState('')

  const uploadProof = async (orderId, file) => {
    if (!file) return
    setError('')
    if (file.size > MAX_BUKTI_BYTES) {
      setError('Ukuran bukti pembayaran maksimal 3 MB.')
      return
    }
    setUploading(orderId)
    const body = new FormData()
    body.append('bukti_pembayaran', file)
    try {
      await apiRequest(`/pesanan-print/${orderId}/bukti-pembayaran`, { method: 'POST', body, token })
      await onRefresh()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setUploading('')
    }
  }

  return (
    <div className="customer-orders">
      {error && <div className="inline-error" role="alert">{error}</div>}
      {orders.length === 0 ? <div className="customer-card customer-empty"><span className="empty-icon">▤</span><h2>Belum ada pesanan.</h2><p>Pesanan yang kamu buat akan muncul di sini.</p></div> : orders.map((order) => {
        const proofPending = order.status_pembayaran === 'menunggu_verifikasi'
        const paid = order.status_pembayaran === 'lunas'
        const canPay = !paid && !proofPending && order.status !== 'diambil'
        const orderLines = order.rincian_layanan || []
        const hasLineSpecifications = orderLines.some((line) => line.spesifikasi)
        return <article className="customer-order-card" key={order._id}>
          <div className="customer-order-top">
            <div><span className="eyebrow">{order.kode_pesanan} · {formatDate(order.createdAt)}</span></div>
            <span className={`status-pill status-${order.status === 'belum_dikerjakan' ? 'diterima' : order.status === 'sedang_dikerjakan' ? 'diproses' : order.status}`}>{STATUS_LABELS[order.status] || order.status}</span>
          </div>
          <div className="customer-order-summary">
            <div><small>LAYANAN</small><strong>{orderLines.map((line) => line.nama_layanan || tariff.layanan.find((service) => service.kode === line.kode_layanan)?.nama || line.layanan?.nama || 'Layanan').join(', ')}</strong></div>
            <div><small>JUMLAH</small><strong>{orderLines.map((line) => `${line.jumlah_halaman || line.jumlah} hlm × ${line.jumlah_rangkap || 1}`).join(' · ')}</strong></div>
            <div><small>TOTAL</small><strong>{formatCurrency(order.total_biaya)}</strong></div>
          </div>
          {hasLineSpecifications
            ? <div className="order-line-specs">{orderLines.map((line, index) => <div key={`${line.kode_layanan}-${index}`}>
              <strong>{line.nama_layanan || tariff.layanan.find((service) => service.kode === line.kode_layanan)?.nama || 'Layanan'}{Number.isInteger(line.berkas_index) && order.berkas?.[line.berkas_index] && <small className="order-line-file"> · {order.berkas[line.berkas_index].nama_asli}</small>}</strong>
              <span>{formatSpecifications(line.spesifikasi, tariff) || '—'}</span>
            </div>)}</div>
            : order.spesifikasi && <div className="order-spec-summary">{Object.entries(order.spesifikasi).map(([key, value]) => <span key={key}>{value.replaceAll('_', ' ')}</span>)}</div>}
          {order.catatan && <p className="customer-order-note"><b>Catatan:</b> {order.catatan}</p>}
          <div className="customer-files">
            <strong>File pesanan</strong>
            {order.berkas?.map((file) => <button key={file._id} type="button" className="file-download" title={file.nama_asli} onClick={() => downloadFile(`/pesanan-print/${order._id}/berkas/${file._id}`, token, file.nama_asli).catch((downloadError) => setError(downloadError.message))}><span>↓ {file.nama_asli}</span></button>)}
          </div>
          {!paid && order.metode_pembayaran === 'qris' && <section className="order-qris-card" aria-label="QRIS pembayaran">
            <div className="order-qris-image">
              {tariff.pembayaran.gambar_qris
                ? <img src={tariff.pembayaran.gambar_qris} alt="QRIS pembayaran Phumax Garage" />
                : <div className="qris-demo">QRIS<br /><small>DEMO</small></div>}
            </div>
            <div className="order-qris-copy">
              <span className="eyebrow">QRIS PEMBAYARAN</span>
              <h3>{tariff.pembayaran.label_qris}</h3>
              <p>Pindai kode QRIS dan bayar sesuai total pesanan.</p>
              {tariff.pembayaran.gambar_qris && <a className="button button-quiet qris-download" href={tariff.pembayaran.gambar_qris} download="qris-phumax.jpeg">↓ Unduh QRIS</a>}
              {tariff.pembayaran.qris_demo && <small className="qris-demo-warning">QRIS demo belum aktif.</small>}
            </div>
          </section>}
          {paid ? <div className="payment-confirmed"><span>✓</span> {order.status === 'selesai' ? 'Pesanan telah selesai dikerjakan, silahkan ambil pesanan anda.' : 'Pembayaran terkonfirmasi. Pesanan mulai diproses.'}</div> : <section className="payment-box">
            <div className="payment-box-heading"><div><span className="eyebrow">PEMBAYARAN</span><h3>{proofPending ? 'Bukti sedang diperiksa' : 'Selesaikan pembayaran'}</h3></div><strong>{formatCurrency(order.total_biaya)}</strong></div>
            {canPay && <div className="payment-instructions">
              {order.metode_pembayaran === 'transfer_bank'
                ? <p>Transfer ke <b>{tariff.pembayaran.bank}</b>, nomor <b>{tariff.pembayaran.nomor_rekening}</b> atas nama <b>{tariff.pembayaran.nama_pemilik}</b>.</p>
                : order.metode_pembayaran === 'e_wallet'
                  ? <p>Kirim pembayaran ke e-wallet <b>{tariff.pembayaran.nama_e_wallet}</b>, nomor <b>{tariff.pembayaran.nomor_e_wallet}</b>.</p>
                  : <p>Pindai kode QRIS di atas dan bayar sesuai total pesanan.</p>}
              <label className="proof-upload"><span>{uploading === order._id ? 'Mengunggah…' : 'Pilih bukti transfer (gambar/PDF)'}</span><input type="file" accept=".pdf,image/png,image/jpeg" disabled={uploading === order._id} onChange={(event) => { uploadProof(order._id, event.target.files?.[0]); event.target.value = '' }} /></label>
              <small className="proof-hint">Unggah PDF/gambar maksimal 3 MB. Pesanan diproses setelah admin mengonfirmasi pembayaran.</small>
            </div>}
            {proofPending && <p className="proof-hint">Admin akan memeriksa bukti pembayaran. Pesanan belum masuk proses cetak.</p>}
            {order.status_pembayaran === 'ditolak' && <p className="payment-rejected">Bukti pembayaran ditolak. Periksa kembali transfer dan unggah bukti yang benar.</p>}
            {order.bukti_pembayaran && <button type="button" className="file-download proof-file-download" title={order.bukti_pembayaran.nama_asli} onClick={() => downloadFile(`/pesanan-print/${order._id}/bukti-pembayaran`, token, order.bukti_pembayaran.nama_asli).catch((downloadError) => setError(downloadError.message))}><span>Lihat bukti yang dikirim: {order.bukti_pembayaran.nama_asli}</span></button>}
          </section>}
        </article>
      })}
    </div>
  )
}
