import { useCallback, useEffect, useState } from 'react'
import { apiRequest, formatCurrency } from './api'

const CATEGORY_LABELS = { bahan_cetak: 'Bahan cetak', produk_jual: 'Produk jual' }

const createStockDraft = (item) => ({
  nama: item?.nama || '',
  kategori: item?.kategori || 'bahan_cetak',
  jumlah: String(item?.jumlah ?? 0),
  satuan: item?.satuan || 'lembar',
  batas_minimum: String(item?.batas_minimum ?? 0),
  harga_jual: String(item?.harga_jual ?? 0),
})

function StockFields({ value, onChange, disabled = false }) {
  return (
    <>
      <label>Nama barang<input required maxLength="100" disabled={disabled} value={value.nama} onChange={(event) => onChange('nama', event.target.value)} placeholder="Contoh: Kertas HVS A4 80 gsm" /></label>
      <label>Kategori<select disabled={disabled} value={value.kategori} onChange={(event) => onChange('kategori', event.target.value)}><option value="bahan_cetak">Bahan cetak</option><option value="produk_jual">Produk jual</option></select></label>
      <label>Jumlah tersedia<input type="number" min="0" step="1" required disabled={disabled} value={value.jumlah} onChange={(event) => onChange('jumlah', event.target.value)} /></label>
      <label>Satuan<input required maxLength="24" disabled={disabled} value={value.satuan} onChange={(event) => onChange('satuan', event.target.value)} placeholder="lembar / pak / botol" /></label>
      <label>Stok minimum<input type="number" min="0" step="1" required disabled={disabled} value={value.batas_minimum} onChange={(event) => onChange('batas_minimum', event.target.value)} /></label>
      {value.kategori === 'produk_jual' && <label>Harga jual (Rp)<input type="number" min="0" step="1" required disabled={disabled} value={value.harga_jual} onChange={(event) => onChange('harga_jual', event.target.value)} /></label>}
    </>
  )
}

export default function InventoryManager({ token }) {
  const [items, setItems] = useState([])
  const [category, setCategory] = useState('semua')
  const [editingId, setEditingId] = useState('')
  const [drafts, setDrafts] = useState({})
  const [newItem, setNewItem] = useState(() => createStockDraft())
  const [savingId, setSavingId] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [seeding, setSeeding] = useState(false)

  const refresh = useCallback(async () => {
    const result = await apiRequest('/admin/stok', { token })
    setItems(result.data || [])
  }, [token])

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      refresh().catch((requestError) => setError(requestError.message))
    }, 0)
    return () => window.clearTimeout(timeout)
  }, [refresh])

  const updateDraft = (itemId, field, value) => {
    setDrafts((current) => ({
      ...current,
      [itemId]: { ...current[itemId], [field]: value },
    }))
  }

  const beginEdit = (item) => {
    setDrafts((current) => ({ ...current, [item._id]: createStockDraft(item) }))
    setEditingId(item._id)
    setError('')
    setNotice('')
  }

  const cancelEdit = (itemId) => {
    setEditingId('')
    setDrafts((current) => {
      const next = { ...current }
      delete next[itemId]
      return next
    })
    setError('')
  }

  const save = async (event, itemId, draft) => {
    event.preventDefault()
    const isEditing = Boolean(itemId)
    if (isEditing) setSavingId(itemId)
    else setAdding(true)
    setError('')
    setNotice('')
    try {
      const payload = {
        ...draft,
        nama: draft.nama.trim(),
        satuan: draft.satuan.trim(),
        jumlah: Number(draft.jumlah),
        batas_minimum: Number(draft.batas_minimum),
        harga_jual: draft.kategori === 'produk_jual' ? Number(draft.harga_jual) : 0,
      }
      await apiRequest(isEditing ? `/admin/stok/${itemId}` : '/admin/stok', {
        method: isEditing ? 'PUT' : 'POST',
        body: payload,
        token,
      })
      await refresh()
      if (isEditing) {
        cancelEdit(itemId)
        setNotice('Data barang berhasil diperbarui.')
      } else {
        setNewItem(createStockDraft())
        setNotice('Barang baru berhasil ditambahkan.')
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSavingId('')
      setAdding(false)
    }
  }

  const remove = async (item) => {
    if (!window.confirm(`Hapus item stok “${item.nama}”?`)) return
    try {
      await apiRequest(`/admin/stok/${item._id}`, { method: 'DELETE', token })
      await refresh()
      setNotice('Item stok berhasil dihapus.')
      setError('')
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const addDemoItems = async () => {
    setSeeding(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest('/admin/stok/dummy', { method: 'POST', token })
      setItems((current) => {
        const byId = new Map(current.map((item) => [item._id, item]))
        result.data.forEach((item) => byId.set(item._id, item))
        return Array.from(byId.values()).sort((left, right) => (
          left.kategori.localeCompare(right.kategori) || left.nama.localeCompare(right.nama)
        ))
      })
      setNotice(result.ditambahkan
        ? `${result.ditambahkan} data dummy berhasil ditambahkan.`
        : 'Data dummy sudah tersedia; stok yang sudah diedit tidak ditimpa.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSeeding(false)
    }
  }

  const visibleItems = items.filter((item) => category === 'semua' || item.kategori === category)
  const lowCount = items.filter((item) => item.jumlah <= item.batas_minimum).length

  return (
    <section className="customer-card management-section">
      <div className="management-section-heading"><div><span className="eyebrow">INVENTARIS TOKO</span><h2>Barang & persediaan</h2><p>Kelola persediaan bahan cetak dan produk yang dijual di toko.</p></div><div className="inventory-heading-actions"><button className="button button-quiet" type="button" disabled={Boolean(seeding || editingId || savingId || adding)} onClick={addDemoItems}>{seeding ? 'Menambahkan…' : '＋ Tambah data dummy'}</button></div></div>
      <div className="management-toolbar"><div className="management-summary"><span><b>{items.length}</b> item stok</span><span className={lowCount ? 'low-stock-text' : ''}><b>{lowCount}</b> perlu restok</span></div><select className="filter-select" aria-label="Filter kategori stok" value={category} disabled={Boolean(editingId || savingId)} onChange={(event) => setCategory(event.target.value)}><option value="semua">Semua kategori</option><option value="bahan_cetak">Bahan cetak</option><option value="produk_jual">Produk jual</option></select></div>
      {error && <p className="form-message error-message" role="alert">{error}</p>}
      {notice && <p className="form-message success-message" role="status">{notice}</p>}
      {visibleItems.length ? <div className="management-list">
        {visibleItems.map((item) => {
          const low = item.jumlah <= item.batas_minimum
          const isEditing = editingId === item._id
          const draft = drafts[item._id] || createStockDraft(item)
          return isEditing
            ? <article className="management-row stock-inline-edit-row" key={item._id}>
              <span className={low ? 'stock-indicator low' : 'stock-indicator'}>{low ? '!' : '✓'}</span>
              <form className="stock-inline-form" onSubmit={(event) => save(event, item._id, draft)}>
                <div className="stock-inline-fields"><StockFields value={draft} disabled={savingId === item._id} onChange={(field, value) => updateDraft(item._id, field, value)} /></div>
                <div className="management-row-actions">
                  <button type="submit" className="button button-dark" disabled={savingId === item._id}>{savingId === item._id ? 'Menyimpan…' : 'Simpan'}</button>
                  <button type="button" className="button button-quiet" disabled={savingId === item._id} onClick={() => cancelEdit(item._id)}>Batal</button>
                </div>
              </form>
            </article>
            : <article className="management-row stock-row" key={item._id}>
              <div className="management-row-main"><span className={low ? 'stock-indicator low' : 'stock-indicator'}>{low ? '!' : '✓'}</span><div><strong>{item.nama}{item.data_dummy && <i className="demo-item-badge">DEMO</i>}</strong><small>{CATEGORY_LABELS[item.kategori]} · minimum {item.batas_minimum} {item.satuan}</small></div></div>
              <div className="stock-quantity"><strong className={low ? 'low-stock-text' : ''}>{item.jumlah} <small>{item.satuan}</small></strong>{item.kategori === 'produk_jual' && <span>{formatCurrency(item.harga_jual)}</span>}</div>
              <div className="management-row-actions"><button type="button" className="button button-quiet" disabled={Boolean(editingId || savingId)} onClick={() => beginEdit(item)}>Edit</button><button type="button" className="management-delete" disabled={Boolean(editingId || savingId)} onClick={() => remove(item)}>Hapus</button></div>
            </article>
        })}
      </div> : <div className="management-empty">Belum ada data stok untuk kategori ini.</div>}
      <form className="management-add-inline stock-add-inline" onSubmit={(event) => save(event, '', newItem)}>
        <div className="management-add-heading"><span className="eyebrow">TAMBAHKAN BARANG</span><strong>Barang baru</strong></div>
        <div className="stock-inline-fields"><StockFields value={newItem} disabled={Boolean(editingId || savingId || adding || seeding)} onChange={(field, value) => setNewItem((current) => ({ ...current, [field]: value }))} /></div>
        <button type="submit" className="button button-coral" disabled={Boolean(editingId || savingId || adding || seeding)}>{adding ? 'Menambahkan…' : '＋ Tambah barang'}</button>
      </form>
    </section>
  )
}
