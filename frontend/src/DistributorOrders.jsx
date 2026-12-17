import { useMemo, useState } from 'react'

const LOW_STOCK_THRESHOLD = 15

export default function DistributorOrders({ items }) {
  const [distributorNumber, setDistributorNumber] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const lowItems = useMemo(
    () => items.filter((item) => Number(item.jumlah) < LOW_STOCK_THRESHOLD),
    [items],
  )

  const message = useMemo(() => {
    const lines = lowItems.map((item, index) => (
      `${index + 1}. ${item.nama} — stok tersisa ${item.jumlah} ${item.satuan}`
    ))
    return [
      'Permintaan pemesanan barang Print.co:',
      '',
      ...(lines.length ? lines : ['Tidak ada barang dengan stok di bawah 15.']),
      '',
      'Mohon konfirmasi ketersediaan dan estimasi pengiriman.',
    ].join('\n')
  }, [lowItems])

  const copyMessage = async () => {
    setError('')
    try {
      await navigator.clipboard.writeText(message)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Gagal menyalin. Silakan pilih teks daftar barang secara manual.')
    }
  }

  const sendToWhatsApp = () => {
    setError('')
    const number = distributorNumber.replace(/\D/g, '').replace(/^0/, '62')
    if (!number) {
      setError('Masukkan nomor WhatsApp distributor.')
      return
    }
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
  }

  return (
    <section className="customer-card management-section distributor-page">
      <div className="management-section-heading">
        <div>
          <span className="eyebrow">PEMESANAN DISTRIBUTOR</span>
          <h2>Daftar stok menipis</h2>
          <p>Barang yang tersisa di bawah 15 ditampilkan di sini untuk disalin atau dikirim ke distributor.</p>
        </div>
        <span className="distributor-count">{lowItems.length} barang</span>
      </div>

      {error && <p className="form-message error-message" role="alert">{error}</p>}
      {copied && <p className="form-message success-message" role="status">Pesan berhasil disalin.</p>}

      {lowItems.length ? (
        <div className="management-list distributor-list">
          {lowItems.map((item) => (
            <article className="management-row distributor-row" key={item._id}>
              <div className="management-row-main">
                <span className="stock-indicator low">!</span>
                <div><strong>{item.nama}</strong><small>{item.kategori === 'produk_jual' ? 'Produk jual' : 'Bahan cetak'}</small></div>
              </div>
              <div className="stock-quantity"><strong className="low-stock-text">{item.jumlah} <small>{item.satuan}</small></strong></div>
            </article>
          ))}
        </div>
      ) : (
        <div className="management-empty">Tidak ada barang dengan stok di bawah 15.</div>
      )}

      <div className="distributor-actions">
        <label>Nomor WhatsApp distributor
          <input type="tel" value={distributorNumber} onChange={(event) => setDistributorNumber(event.target.value)} placeholder="Contoh: 0812xxxxxxxx atau 62812xxxxxxxx" />
        </label>
        <div>
          <button type="button" className="button button-quiet" onClick={copyMessage} disabled={!lowItems.length}>{copied ? 'Tersalin ✓' : 'Salin daftar'}</button>
          <button type="button" className="button button-coral" onClick={sendToWhatsApp} disabled={!lowItems.length}>Kirim lewat WhatsApp</button>
        </div>
      </div>

      <div className="distributor-message">
        <strong>Pratinjau pesan</strong>
        <pre>{message}</pre>
      </div>
    </section>
  )
}
