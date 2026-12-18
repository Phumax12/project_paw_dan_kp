import { formatDate } from './api'

export default function PortalLayout({ user, onLogout, tabs, activeTab, onTabChange, onBack, canGoBack, showBackButton = true, title, description, action, children }) {
  return (
    <div className={`portal-shell${user.role !== 'admin' && user.role !== 'pegawai' ? ' customer-portal-shell' : ''}`}>
      <aside className="portal-sidebar">
        <a className="portal-brand" href="#printco" aria-label="Print.co">
          <img className="portal-brand-logo" src="/printco-logo.png" alt="Print.co" />
        </a>
        <span className="portal-nav-label">{user.role === 'admin' ? 'PENGELOLAAN' : user.role === 'pegawai' ? 'RUANG PEGAWAI' : 'AKUN PELANGGAN'}</span>
        <nav className="portal-nav" aria-label="Navigasi ruang kerja">
          {tabs.map((tab) => <button key={tab.id} className={activeTab === tab.id ? 'portal-nav-item active' : 'portal-nav-item'} onClick={() => onTabChange(tab.id)}>
            <span className="portal-nav-icon" aria-hidden="true">{tab.icon}</span><span className="portal-nav-text">{tab.label}</span>
            {tab.count !== undefined && <span className="portal-nav-count">{tab.count}</span>}
          </button>)}
        </nav>
        <button className="mobile-nav-logout" type="button" onClick={onLogout} aria-label="Log out" title="Log out">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" />
            <path d="M14 8l4 4-4 4M18 12H8" />
          </svg>
        </button>
        <div className="portal-sidebar-bottom">
          <div className="sidebar-help"><span className="help-dot" /><div><b>Pesanan lebih mudah.</b><small>Rapi dari awal sampai selesai.</small></div></div>
          <div className="profile-block">
            <span className="avatar">{(user.username || 'R').slice(0, 1).toUpperCase()}</span>
            <div className="profile-copy"><b>{user.username}</b><small>{user.role === 'admin' ? 'Pemilik / Admin' : user.role === 'pegawai' ? 'Pegawai toko' : user.no_whatsapp || 'Pelanggan'}</small></div>
            <button className="logout-button" onClick={onLogout} aria-label="Log out">↗</button>
          </div>
        </div>
      </aside>
      <main className="portal-main">
        <header className="portal-topbar">
        <div className="portal-topbar-leading">
          {showBackButton && canGoBack && <button type="button" className="history-back-button" onClick={onBack} aria-label="Kembali ke halaman sebelumnya">← Kembali</button>}
          <div className="breadcrumbs"><span>Print.co</span><b>/</b><strong>{tabs.find((tab) => tab.id === activeTab)?.label}</strong></div>
        </div>
          <div className="topbar-right"><button className="mobile-logout" onClick={onLogout}>Log out ↗</button><span className="today-date">{formatDate(new Date())}</span><span className="topbar-divider" /><span className="avatar avatar-small">{(user.username || 'R').slice(0, 1).toUpperCase()}</span></div>
        </header>
        <div className="portal-content">
          <div className="welcome-row">
            <div>{(user.role === 'admin' || user.role === 'pegawai') && <span className="eyebrow"><span className="live-dot" /> RUANG KERJA {user.role === 'admin' ? 'ADMIN' : 'PEGAWAI'}</span>}<h1>{title}</h1><p>{description}</p></div>
            {action}
          </div>
          {children}
          <footer className="page-footer"><span>PRINT.CO <i>STUDIO</i> © {new Date().getFullYear()}</span><span>MADE FOR THE LOVE OF PAPER <b>✳</b></span></footer>
        </div>
      </main>
    </div>
  )
}
