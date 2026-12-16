export const initialSpecs = (tariff) => Object.fromEntries(
  tariff.opsi.map((group) => [group.kode, group.pilihan[0]?.kode || '']),
)

export const estimateTotal = (lines, specs, tariff) => {
  if (!tariff) return 0
  const counts = lines.reduce((total, line) => ({
    halaman: total.halaman + Number(line.jumlah_halaman || 0) * Number(line.jumlah_rangkap || 0),
    rangkap: total.rangkap + Number(line.jumlah_rangkap || 0),
  }), { halaman: 0, rangkap: 0 })
  const services = lines.reduce((total, line) => {
    const service = tariff.layanan.find((item) => item.kode === line.kode_layanan)
    if (!service) return total
    const units = service.satuan === 'halaman'
      ? Number(line.jumlah_halaman) * Number(line.jumlah_rangkap)
      : Number(line.jumlah_rangkap)
    return total + service.harga_per_unit * units
  }, 0)
  const options = tariff.opsi.reduce((total, group) => {
    const choice = group.pilihan.find((item) => item.kode === specs[group.kode])
    return total + (choice?.harga_tambahan || 0) * counts[group.basis]
  }, 0)
  return services + options
}
