import { useEffect } from 'react'

export default function ManagementModal({ title, onClose, children, eyebrow = 'RUANG CETAK · PENGELOLAAN' }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="management-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="management-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="management-modal-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><button type="button" className="modal-close" onClick={onClose} aria-label="Tutup">×</button></div>
        {children}
      </section>
    </div>
  )
}
