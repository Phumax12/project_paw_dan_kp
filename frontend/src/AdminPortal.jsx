import { useCallback, useEffect, useMemo, useState } from 'react'
import AdminOrderCard from './AdminOrderCard'
import DistributorOrders from './DistributorOrders'
import InventoryManager from './InventoryManager'
import OfflineOrderForm from './OfflineOrderForm'
import OrderEditModal from './OrderEditModal'
import PeopleManager from './PeopleManager'
import PortalLayout from './PortalLayout'
import SalesLog from './SalesLog'
import ServiceManager from './ServiceManager'
import StaffOrderWorkspace from './StaffOrderWorkspace'
import { apiRequest } from './api'
import { STATUS_LABELS } from './orderStatuses'
import useBrowserHistory from './useBrowserHistory'
import './Management.css'

const OWNER_TABS = [
  { id: 'log', label: 'Log', icon: '◷' },
  { id: 'orders', label: 'Pesanan', icon: '▤' },
  { id: 'services', label: 'Layanan', icon: '↗' },
  { id: 'stock', label: 'Barang', icon: '▣' },
  { id: 'distributor', label: 'Pemesanan distributor', icon: '↗' },
  { id: 'customers', label: 'Pelanggan', icon: '◎' },
  { id: 'employees', label: 'Pegawai', icon: '♙' },
]
const STAFF_TABS = [
  { id: 'orders', label: 'Antrean pesanan', icon: '▤' },
  { id: 'offline', label: 'Pesanan toko', icon: '＋' },
]

const TITLES = {
  log: ['Log penjualan.', 'Pantau omzet, pesanan selesai, serta pergerakan stok berdasarkan periode.'],
  orders: ['Antrean pesanan.', 'Buka pesanan untuk memeriksa file, pembayaran, dan progres cetak.'],
  services: ['Layanan toko.', 'Kelola katalog dan tarif layanan dalam satu tempat.'],
  stock: ['Persediaan toko.', 'Pantau bahan cetak dan produk yang dijual.'],
  distributor: ['Pemesanan untuk distributor.', 'Lihat stok menipis dan kirim daftar pesanan ke distributor.'],
  customers: ['Data pelanggan.', 'Kelola akun serta kontak pelanggan.'],
  employees: ['Tim kerja.', 'Kelola akun pegawai dan akses antrean.'],
  offline: ['Pesanan langsung.', 'Catat pesanan walk-in tanpa membuat akun pelanggan.'],
}

function OrderQueue({ orders, tariff, token, isOwner, onUpdate, onDelete, onEdit, onWork }) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('semua')
  const filteredOrders = useMemo(() => orders.filter((order) => {
    const searchText = `${order.kode_pesanan} ${order.nama_pelanggan} ${order.no_whatsapp || order.kontak?.no_hp || ''}`.toLowerCase()
    return searchText.includes(query.toLowerCase())
      && (statusFilter === 'semua' || order.status === statusFilter)
  }), [orders, query, statusFilter])
  const waitingCount = orders.filter((order) => order.status_pembayaran === 'menunggu_verifikasi').length

  return <>
    <div className="admin-order-toolbar">
      <div className="admin-queue-summary"><span><b>{orders.length}</b> seluruh pesanan</span><span><b>{waitingCount}</b> menunggu verifikasi</span></div>
      <div className="table-actions"><select className="filter-select" aria-label="Filter status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="semua">Semua status</option>{Object.entries(STATUS_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select><label className="search-box"><span aria-hidden="true">⌕</span><input aria-label="Cari pelanggan atau pesanan" placeholder="Cari nama / kode…" value={query} onChange={(event) => setQuery(event.target.value)} /></label></div>
    </div>
    {filteredOrders.length ? <div className="admin-order-list">{filteredOrders.map((order) => <AdminOrderCard key={order._id} order={order} token={token} tariff={tariff} isOwner={isOwner} onUpdate={onUpdate} onDelete={onDelete} onEdit={onEdit} onWork={onWork} />)}</div> : <div className="customer-card customer-empty"><span className="empty-icon">▤</span><h2>Belum ada pesanan untuk ditampilkan.</h2><p>Pesanan baru akan muncul di antrean ini.</p></div>}
  </>
}

export default function AdminPortal({ token, user, onLogout }) {
  const isOwner = user.role === 'admin'
  const tabs = isOwner ? OWNER_TABS : STAFF_TABS
  const { view: navigation, navigate, goBack, canGoBack } = useBrowserHistory(
    { activeTab: isOwner ? 'log' : 'orders', selectedOrderId: '' },
    `__ruangCetakPortal_${user.username || 'account'}`,
  )
  const { activeTab, selectedOrderId } = navigation
  const [orders, setOrders] = useState([])
  const [tariff, setTariff] = useState(null)
  const [stockItems, setStockItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingOrder, setEditingOrder] = useState(null)

  const refresh = useCallback(async () => {
    setError('')
    try {
      const [orderResult, tariffResult, stockResult] = isOwner
        ? await Promise.all([
          apiRequest('/pesanan-print', { token }),
          apiRequest('/tarif-print', { token }),
          apiRequest('/admin/stok', { token }),
        ])
        : await Promise.all([
          apiRequest('/pesanan-print', { token }),
          apiRequest('/tarif-print', { token }),
        ])
      setOrders(orderResult.data || [])
      setTariff(tariffResult)
      setStockItems(isOwner ? (stockResult.data || []) : [])
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [isOwner, token])

  useEffect(() => {
    const timeout = window.setTimeout(refresh, 0)
    return () => window.clearTimeout(timeout)
  }, [refresh])

  const updateOrder = async (order, decision) => {
    try {
      const paymentDecision = decision === 'konfirmasi' || decision === 'tolak'
      await apiRequest(paymentDecision
        ? `/pesanan-print/${order._id}/pembayaran`
        : `/pesanan-print/${order._id}/status`, {
        method: 'PUT',
        body: paymentDecision ? { keputusan: decision } : { status: decision },
        token,
      })
      setNotice(`Pesanan ${order.kode_pesanan} berhasil diperbarui.`)
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const updateStaffOrder = async (order, decision, type = 'status') => {
    try {
      if (type === 'payment') {
        await apiRequest(`/pesanan-print/${order._id}/pembayaran`, {
          method: 'PUT',
          body: { keputusan: decision },
          token,
        })
        if (decision === 'konfirmasi' && order.status === 'belum_dikerjakan') {
          await apiRequest(`/pesanan-print/${order._id}/status`, {
            method: 'PUT',
            body: { status: 'sedang_dikerjakan' },
            token,
          })
        }
      } else {
        await apiRequest(`/pesanan-print/${order._id}/status`, {
          method: 'PUT',
          body: { status: decision },
          token,
        })
      }
      setNotice(`Pesanan ${order.kode_pesanan} berhasil diperbarui.`)
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
      await refresh()
      throw requestError
    }
  }

  const openStaffOrder = async (order) => {
    navigate({ activeTab: 'orders', selectedOrderId: order._id })
    if (order.status !== 'belum_dikerjakan' || order.status_pembayaran !== 'lunas') return
    if (order.sumber_pesanan !== 'toko' && !order.bukti_pembayaran) return
    try {
      await apiRequest(`/pesanan-print/${order._id}/status`, {
        method: 'PUT',
        body: { status: 'sedang_dikerjakan' },
        token,
      })
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const deleteOrder = async (order) => {
    if (!window.confirm(`Hapus pesanan ${order.kode_pesanan} beserta file yang diunggah?`)) return
    try {
      await apiRequest(`/pesanan-print/${order._id}`, { method: 'DELETE', token })
      setNotice(`Pesanan ${order.kode_pesanan} berhasil dihapus.`)
      await refresh()
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  const editOrder = async (details) => {
    await apiRequest(`/pesanan-print/${editingOrder._id}`, { method: 'PATCH', body: details, token })
    setEditingOrder(null)
    setNotice('Detail pesanan berhasil diperbarui.')
    await refresh()
  }

  const onOfflineCreated = async (order) => {
    navigate({ activeTab: 'orders', selectedOrderId: '' })
    setNotice(`Pesanan toko ${order.kode_pesanan} berhasil dicatat.`)
    await refresh()
  }

  const changeTab = (tab) => {
    navigate({ activeTab: tab, selectedOrderId: '' })
    setNotice('')
    setError('')
  }

  const selectedOrder = orders.find((order) => order._id === selectedOrderId)
  const showingWorkOrder = !isOwner && activeTab === 'orders' && Boolean(selectedOrder)
  const [title, description] = showingWorkOrder
    ? ['Detail pekerjaan.', 'Periksa file dan bukti pembayaran sebelum mencetak pesanan.']
    : TITLES[activeTab]
  const waitingCount = orders.filter((order) => order.status_pembayaran === 'menunggu_verifikasi').length
  const lowStockItems = stockItems.filter((item) => Number(item.batas_minimum) > 0
    && Number(item.jumlah) <= Number(item.batas_minimum))
  const tabsWithCount = tabs.map((tab) => ({
    ...tab,
    count: tab.id === 'orders' ? waitingCount : tab.id === 'distributor' ? lowStockItems.length : undefined,
  }))

  return (
    <PortalLayout
      user={user}
      onLogout={onLogout}
      tabs={tabsWithCount}
      activeTab={activeTab}
      onTabChange={changeTab}
      onBack={goBack}
      canGoBack={canGoBack}
      showBackButton={!showingWorkOrder}
      title={title}
      description={description}
    >
      {error && <div className="inline-error" role="alert"><span>{error}</span><button onClick={refresh}>Coba lagi</button></div>}
      {notice && <p className="form-message success-message management-notice" role="status">{notice}</p>}
      {isOwner && lowStockItems.length > 0 && <div className="stock-alert" role="alert">
        <span>!</span>
        <div><strong>Stok menipis</strong><p>{lowStockItems.length} barang berada di atau di bawah batas minimum. Buka pemesanan distributor untuk menindaklanjuti.</p></div>
        <button type="button" onClick={() => changeTab('distributor')}>Lihat daftar →</button>
      </div>}
      {loading ? <div className="loading-state"><span className="spinner" /> Memuat ruang kerja…</div> : !tariff ? <div className="customer-card customer-empty"><h2>Pengaturan belum tersedia.</h2><p>Coba muat ulang halaman.</p></div> : <>
        {isOwner && activeTab === 'log' && <SalesLog token={token} />}
        {activeTab === 'orders' && showingWorkOrder && <StaffOrderWorkspace
          order={selectedOrder}
          token={token}
          tariff={tariff}
          onBack={goBack}
          onUpdate={updateStaffOrder}
        />}
        {activeTab === 'orders' && !showingWorkOrder && <OrderQueue orders={orders} tariff={tariff} token={token} isOwner={isOwner} onUpdate={updateOrder} onDelete={deleteOrder} onEdit={setEditingOrder} onWork={openStaffOrder} />}
        {activeTab === 'offline' && <OfflineOrderForm token={token} tariff={tariff} onCreated={onOfflineCreated} />}
        {isOwner && activeTab === 'services' && <ServiceManager token={token} config={tariff} onConfigChange={setTariff} />}
        {isOwner && activeTab === 'stock' && <InventoryManager token={token} />}
        {isOwner && activeTab === 'distributor' && <DistributorOrders items={stockItems} />}
        {isOwner && activeTab === 'customers' && <PeopleManager token={token} kind="pelanggan" />}
        {isOwner && activeTab === 'employees' && <PeopleManager token={token} kind="pegawai" />}
      </>}
      {editingOrder && <OrderEditModal order={editingOrder} onClose={() => setEditingOrder(null)} onSave={editOrder} />}
    </PortalLayout>
  )
}
