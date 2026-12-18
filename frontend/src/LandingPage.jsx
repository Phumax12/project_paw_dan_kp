import { useEffect, useState } from 'react'

export default function LandingPage({ onStart, initialSection = 'info' }) {
  const [activeSection, setActiveSection] = useState('info')
  const services = [
    { name: 'Print dokumen', detail: 'Per halaman' },
    { name: 'Fotokopi', detail: 'Per halaman' },
    { name: 'Scan dokumen', detail: 'Per halaman' },
    { name: 'Jilid dokumen', detail: 'Per rangkap' },
  ]
  const steps = [
    { number: '01', title: 'Pilih layanan', text: 'Cetak, fotokopi, jilid, atau produk cetak lainnya sesuai kebutuhan.' },
    { number: '02', title: 'Unggah berkas', text: 'Tambah dokumen atau gambar yang ingin diproses.' },
    { number: '03', title: 'Atur pesanan', text: 'Tentukan jumlah, ukuran, opsi layanan, dan detail pesanan.' },
    { number: '04', title: 'Bayar & kirim bukti', text: 'Lakukan pembayaran sesuai metode yang tersedia, lalu unggah bukti pembayaran.' },
    { number: '05', title: 'Konfirmasi', text: 'Pesanan dikirim untuk dikonfirmasi dan progresnya dapat dipantau.' },
    { number: '06', title: 'Ambil pesanan', text: 'Datang ke toko setelah pesanan selesai dan ambil hasil cetak Anda.' },
  ]

  useEffect(() => {
    const sections = ['info', 'cara-pesan'].map((id) => document.getElementById(id)).filter(Boolean)
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
      if (visible) setActiveSection(visible.target.id)
    }, { rootMargin: '-35% 0px -55%', threshold: [0, .25, .5] })
    sections.forEach((section) => observer.observe(section))

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        revealObserver.unobserve(entry.target)
      })
    }, { threshold: .16, rootMargin: '0px 0px -8% 0px' })

    document.querySelectorAll('.landing-reveal').forEach((element) => revealObserver.observe(element))
    window.requestAnimationFrame(() => {
      document.getElementById(initialSection)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => {
      observer.disconnect()
      revealObserver.disconnect()
    }
  }, [initialSection])

  const scrollToSection = (id) => {
    setActiveSection(id)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <main className="landing-page">
      <nav className="landing-nav" aria-label="Navigasi utama">
        <img className="landing-logo" src="/printco-logo.png" alt="Print.co" />
        <div className="landing-nav-links">
          <button type="button" className={activeSection === 'info' ? 'active' : ''} onClick={() => scrollToSection('info')}>Info</button>
          <button type="button" className={activeSection === 'cara-pesan' ? 'active' : ''} onClick={() => scrollToSection('cara-pesan')}>Cara pesan</button>
          <button type="button" className="landing-nav-login" onClick={onStart}>Login</button>
        </div>
      </nav>

      <section className="landing-hero" id="info">
        <div className="landing-hero-copy landing-reveal">
          <span className="landing-eyebrow"><i /> SEND, PRINT, DONE</span>
          <h1>Semua kebutuhan cetak,<br />di satu tempat.</h1>
          <p>Print.co melayani cetak dokumen, fotokopi, jilid, dan berbagai kebutuhan percetakan dengan proses pemesanan yang mudah dan terorganisir.</p>
          <button type="button" className="landing-start-button" onClick={onStart}>Mulai pesanan <span aria-hidden="true">→</span></button>
        </div>
        <div className="landing-services landing-reveal" aria-label="Info layanan Print.co">
          <h2>Layanan tersedia</h2>
          <p>Pilih layanan cetak yang sesuai kebutuhan Anda. Setiap pesanan dapat disesuaikan berdasarkan jumlah, ukuran, dan jenis layanan.</p>
          <ul>
            {services.map((service) => (
              <li key={service.name}>
                <strong>{service.name}</strong>
                <small>{service.detail}</small>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="landing-steps" id="cara-pesan">
        <div className="landing-section-heading landing-reveal">
          <span>CARANYA MUDAH</span>
          <h2>Pesan dalam enam langkah.</h2>
        </div>
        <div className="landing-step-grid">
          {steps.map((step) => (
            <article className="landing-reveal" key={step.number}>
              <span>{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}
