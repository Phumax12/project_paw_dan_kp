import { useCallback, useEffect, useState } from 'react'
import CustomerOrders from './CustomerOrders'
import OrderComposer from './OrderComposer'
import PortalLayout from './PortalLayout'
import { apiRequest } from './api'
import useBrowserHistory from './useBrowserHistory'

const TABS = [
  { id: 'new', label: 'Buat pesanan', icon: '＋' },
  { id: 'history', label: 'Pesanan saya', icon: '▤' },
]

export default function CustomerPortal({ token, user, onLogout }) {
  const { view: activeTab, navigate, goBack, canGoBack } = useBrowserHistory(
    'new',
    `__ruangCetakPortal_${user.username || 'account'}`,
  )
  const [orders, setOrders] = useState([])
  const [tariff, setTariff] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    setError('')
    try {
      const [orderResult, tariffResult] = await Promise.all([
        apiRequest('/pesanan-print', { token }),
        apiRequest('/tarif-print', { token }),
      ])
      setOrders(orderResult.data || [])
      setTariff(tariffResult)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    const timeout = window.setTimeout(refresh, 0)
    return () => window.clearTimeout(timeout)
  }, [refresh])

  const onCreated = async (order) => {
    setNotice(`Pesanan ${order.kode_pesanan} berhasil dibuat.`)
    navigate('history')
    await refresh()
  }

  return (
    <PortalLayout
      user={user}
      onLogout={onLogout}
      tabs={TABS.map((tab) => ({ ...tab, count: tab.id === 'history' ? orders.length : undefined }))}
      activeTab={activeTab}
      onTabChange={(tab) => { navigate(tab); setNotice('') }}
      onBack={goBack}
      canGoBack={canGoBack}
      title={activeTab === 'new' ? 'Mulai pesanan baru.' : 'Pesanan saya.'}
      description={activeTab === 'new' ? 'Pilih layanan, lampirkan file, lalu tentukan cara pembayaran.' : 'Lihat progres pesanan dan selesaikan pembayaran.'}
    >
      {notice && <p className="form-message success-message" role="status">{notice}</p>}
      {error && <div className="inline-error" role="alert"><span>{error}</span><button onClick={refresh}>Coba lagi</button></div>}
      {loading ? <div className="loading-state"><span className="spinner" /> Memuat ruang pesanan…</div> : !tariff ? <div className="customer-card customer-empty"><h2>Pengaturan pesanan belum tersedia.</h2><p>Coba muat ulang atau hubungi admin.</p></div> : activeTab === 'new'
        ? <OrderComposer user={user} token={token} tariff={tariff} onCreated={onCreated} />
        : <CustomerOrders orders={orders} token={token} tariff={tariff} onRefresh={refresh} />}
    </PortalLayout>
  )
}
