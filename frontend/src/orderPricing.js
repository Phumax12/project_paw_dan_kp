export const initialSpecs = (tariff) => Object.fromEntries(
  tariff.opsi.map((group) => [group.kode, group.pilihan[0]?.kode || '']),
)

export const estimateTotal = (lines, tariff, fallbackSpecs) => {
  if (!tariff) return 0
  let total = 0

  for (const line of lines) {
    const service = tariff.layanan.find((item) => item.kode === line.kode_layanan)
    if (!service) continue
    const pages = Number(line.jumlah_halaman || 0) * Number(line.jumlah_rangkap || 0)
    const copies = Number(line.jumlah_rangkap || 0)
    const units = service.satuan === 'halaman'
      ? pages
      : copies
    total += service.harga_per_unit * units

    for (const group of tariff.opsi) {
      const selectedSpecs = line.spesifikasi || fallbackSpecs
      const choice = group.pilihan.find((item) => item.kode === selectedSpecs?.[group.kode])
      const optionUnits = group.kode === 'fotocopy'
        ? (selectedSpecs?.fotocopy === 'ya' ? Number(line.jumlah_halaman || 0) * Number(line.jumlah_rangkap_fotokopi || 1) : 0)
        : group.basis === 'halaman' ? pages : copies
      total += (choice?.harga_tambahan || 0) * optionUnits
    }
  }

  return total
}

export const formatSpecifications = (specs, tariff) => {
  if (!specs) return ''
  return tariff.opsi.map((group) => {
    const value = specs[group.kode]
    if (!value) return ''
    return group.pilihan.find((choice) => choice.kode === value)?.nama || value.replaceAll('_', ' ')
  }).filter(Boolean).join(' · ')
}
