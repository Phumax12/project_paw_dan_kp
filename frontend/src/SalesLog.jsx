import { useEffect, useMemo, useState } from 'react'
import { apiRequest, formatCurrency, formatDate } from './api'

const PERIODS = [
  { id: 'harian', label: 'Harian', input: 'date' },
  { id: 'bulanan', label: 'Bulanan', input: 'month' },
  { id: 'tahunan', label: 'Tahunan', input: 'number' },
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function jakartaToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function periodValue(period, today = jakartaToday()) {
  return period === 'harian' ? today : period === 'bulanan' ? today.slice(0, 7) : today.slice(0, 4)
}

function chartLabels(period, value) {
  if (period === 'harian') return Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
  if (period === 'tahunan') return MONTHS
  const [year, month] = value.split('-').map(Number)
  const count = new Date(year, month, 0).getDate()
  return Array.from({ length: count }, (_, index) => String(index + 1))
}

function stockTotals(rows, arah) {
  const totals = new Map()
  rows.filter((row) => row._id.arah === arah).forEach((row) => {
    totals.set(row._id.satuan, (totals.get(row._id.satuan) || 0) + row.jumlah)
  })
  return [...totals].map(([unit, quantity]) => `${quantity.toLocaleString('id-ID')} ${unit}`).join(' · ') || '0'
}

function Pagination({ page, total, limit, onChange }) {
  const pages = Math.max(1, Math.ceil(total / limit))
  return (
    <div className="log-pagination">
      <button type="button" className="button button-quiet" disabled={page <= 1} onClick={() => onChange(page - 1)}>← Sebelumnya</button>
      <span>Halaman {page} dari {pages} · {total} catatan</span>
      <button type="button" className="button button-quiet" disabled={page >= pages} onClick={() => onChange(page + 1)}>Berikutnya →</button>
    </div>
  )
}

export default function SalesLog({ token }) {
  const [period, setPeriod] = useState('harian')
  const [value, setValue] = useState(() => periodValue('harian'))
  const [salesPage, setSalesPage] = useState(1)
  const [movementPage, setMovementPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const timeout = window.setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const result = await apiRequest(
          `/admin/log?periode=${period}&nilai=${encodeURIComponent(value)}&halaman=${salesPage}&halaman_pergerakan=${movementPage}`,
          { token },
        )
        if (active) setReport(result)
      } catch (requestError) {
        if (active) setError(requestError.message)
      } finally {
        if (active) setLoading(false)
      }
    }, 0)
    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [token, period, value, salesPage, movementPage, reload])

  const chart = useMemo(() => {
    const labels = chartLabels(period, value)
    const values = new Map((report?.grafik || []).map((point) => [point._id, point]))
    const maximum = Math.max(0, ...[...values.values()].map((point) => point.omzet || 0))
    return labels.map((label) => {
      const key = period === 'harian' ? label : period === 'bulanan' ? label.padStart(2, '0') : String(MONTHS.indexOf(label) + 1).padStart(2, '0')
      const point = values.get(key)
      return {
        label: period === 'harian' ? `${label}:00` : label,
        revenue: point?.omzet || 0,
        orders: point?.jumlah_pesanan || 0,
        height: maximum ? `${((point?.omzet || 0) / maximum) * 100}%` : '0%',
      }
    })
  }, [period, report, value])

  const choosePeriod = (nextPeriod) => {
    setPeriod(nextPeriod)
    setValue(periodValue(nextPeriod))
    setSalesPage(1)
    setMovementPage(1)
  }

  const stockRows = report?.ringkasan?.stok || []
  const sales = report?.penjualan || { data: [], halaman: 1, total: 0, batas: 20 }
  const movements = report?.pergerakan_stok || { data: [], halaman: 1, total: 0, batas: 20 }
  const periodInput = PERIODS.find((item) => item.id === period)

  return (
    <div className="sales-log-page">
      <section className="customer-card sales-log-controls" aria-label="Filter periode laporan">
        <div className="log-period-tabs" role="tablist" aria-label="Periode laporan">
          {PERIODS.map((item) => <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={period === item.id}
            className={period === item.id ? 'active' : ''}
            onClick={() => choosePeriod(item.id)}
          >{item.label}</button>)}
        </div>
        <label className="log-date-filter">
          {period === 'harian' ? 'Pilih tanggal' : period === 'bulanan' ? 'Pilih bulan' : 'Pilih tahun'}
          <input
            type={periodInput.input}
            aria-label={periodInput.label}
            min={period === 'tahunan' ? '2000' : undefined}
            max={period === 'tahunan' ? '9999' : undefined}
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setSalesPage(1)
              setMovementPage(1)
            }}
          />
        </label>
      </section>

      {error && report && <div className="inline-error" role="alert"><span>{error}</span><button type="button" onClick={() => setReload((count) => count + 1)}>Coba lagi</button></div>}
      {loading && !report
        ? <div className="loading-state"><span className="spinner" /> Memuat log…</div>
        : !report
          ? <section className="customer-card customer-empty" role="alert"><h2>Log belum dapat dimuat.</h2><p>{error || 'Tidak ada data laporan yang diterima.'}</p><button type="button" className="button button-dark" onClick={() => setReload((count) => count + 1)}>Coba lagi</button></section>
          : <>
        <section className="log-summary-grid" aria-label="Ringkasan laporan">
          <article className="customer-card log-summary-card"><span>Pesanan selesai</span><strong>{(report?.ringkasan?.jumlah_pesanan || 0).toLocaleString('id-ID')}</strong><small>Pesanan pada periode ini</small></article>
          <article className="customer-card log-summary-card"><span>Omzet</span><strong>{formatCurrency(report?.ringkasan?.omzet)}</strong><small>Total nilai pesanan selesai</small></article>
          <article className="customer-card log-summary-card"><span>Stok masuk</span><strong>{stockTotals(stockRows, 'masuk')}</strong><small>Dikelompokkan berdasarkan satuan</small></article>
          <article className="customer-card log-summary-card"><span>Stok keluar</span><strong>{stockTotals(stockRows, 'keluar')}</strong><small>Dikelompokkan berdasarkan satuan</small></article>
        </section>

        <section className="customer-card log-chart-card">
          <div className="log-section-heading"><div><span className="eyebrow">PERFORMA PENJUALAN</span><h2>Grafik omzet</h2></div><span>{period === 'harian' ? 'Per jam' : period === 'bulanan' ? 'Per hari' : 'Per bulan'}</span></div>
          <div className="log-chart-scroll"><div className="log-chart">
            {chart.map((point) => <div className="log-chart-column" key={point.label} title={`${point.label}: ${formatCurrency(point.revenue)} · ${point.orders} pesanan`}>
              <div className="log-chart-bar-track"><div className="log-chart-bar" style={{ height: point.height }} /></div>
              <small>{point.label}</small>
            </div>)}
          </div></div>
          {!report?.grafik?.length && <p className="log-chart-caption">Belum ada penjualan pada periode ini.</p>}
        </section>

        <section className="customer-card log-table-card">
          <div className="log-section-heading"><div><span className="eyebrow">TRANSAKSI SELESAI</span><h2>Riwayat penjualan</h2></div></div>
          {sales.data.length ? <div className="log-table-scroll"><table className="log-table">
            <thead><tr><th>Waktu selesai</th><th>Pesanan / pelanggan</th><th>Rincian layanan</th><th>Total</th></tr></thead>
            <tbody>{sales.data.map((item, index) => <tr key={`${item.kode_pesanan}-${index}`}>
              <td>{formatDate(item.tanggal_selesai)}<br />{new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date(item.tanggal_selesai))}</td>
              <td><strong>{item.kode_pesanan || 'Pesanan lama'}</strong><br />{item.nama_pelanggan || '—'}{item.sumber_pesanan === 'toko' ? ' · Toko' : ''}</td>
              <td>{item.rincian_layanan?.length
                ? item.rincian_layanan.map((line) => `${line.nama_layanan || 'Print'} (${line.jumlah_halaman || 0} hlm × ${line.jumlah_rangkap || 1})`).join(', ')
                : item.spesifikasi ? `Print · ${item.spesifikasi.ukuran_kertas || '—'}` : '—'}</td>
              <td><strong>{formatCurrency(item.total_biaya)}</strong></td>
            </tr>)}</tbody>
          </table></div> : <p className="log-empty">Belum ada pesanan selesai pada periode ini.</p>}
          <Pagination page={sales.halaman} total={sales.total} limit={sales.batas} onChange={setSalesPage} />
        </section>

        <section className="customer-card log-table-card">
          <div className="log-section-heading"><div><span className="eyebrow">PERSEDIAAN TOKO</span><h2>Pergerakan stok</h2></div></div>
          {movements.data.length ? <div className="log-table-scroll"><table className="log-table">
            <thead><tr><th>Waktu</th><th>Barang</th><th>Pergerakan</th><th>Jumlah</th><th>Sumber / keterangan</th></tr></thead>
            <tbody>{movements.data.map((item) => <tr key={item._id}>
              <td>{formatDate(item.createdAt)}<br />{new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(new Date(item.createdAt))}</td>
              <td><strong>{item.nama_barang}</strong></td>
              <td><span className={`log-movement-badge ${item.arah}`}>{item.arah === 'masuk' ? 'Masuk' : 'Keluar'}</span></td>
              <td>{item.jumlah.toLocaleString('id-ID')} {item.satuan}</td>
              <td>{item.sumber === 'pesanan' ? item.kode_pesanan || 'Pesanan' : 'Manual'} · {item.alasan}</td>
            </tr>)}</tbody>
          </table></div> : <p className="log-empty">Belum ada pergerakan stok pada periode ini.</p>}
          <Pagination page={movements.halaman} total={movements.total} limit={movements.batas} onChange={setMovementPage} />
        </section>
          </>}
    </div>
  )
}
