const LAYANAN_DASAR = [
  { kode: 'print', nama: 'Print dokumen', satuan: 'halaman' },
  { kode: 'fotokopi', nama: 'Fotokopi', satuan: 'halaman' },
  { kode: 'scan', nama: 'Scan dokumen', satuan: 'halaman' },
  { kode: 'jilid', nama: 'Jilid dokumen', satuan: 'rangkap' },
];

const OPSI_DASAR = [
  {
    kode: 'ukuran_kertas',
    nama: 'Ukuran kertas',
    basis: 'halaman',
    pilihan: [{ kode: 'a4', nama: 'A4' }, { kode: 'a3', nama: 'A3', harga_tambahan: 500 }, { kode: 'f4', nama: 'F4', harga_tambahan: 200 }],
  },
  {
    kode: 'warna',
    nama: 'Pilihan warna',
    basis: 'halaman',
    pilihan: [{ kode: 'hitam_putih', nama: 'Hitam putih' }, { kode: 'warna', nama: 'Warna', harga_tambahan: 1000 }],
  },
  {
    kode: 'jenis_kertas',
    nama: 'Jenis kertas',
    basis: 'halaman',
    pilihan: [{ kode: 'hvs_70', nama: 'HVS 70 gsm' }, { kode: 'hvs_80', nama: 'HVS 80 gsm', harga_tambahan: 100 }, { kode: 'art_paper', nama: 'Art paper', harga_tambahan: 1000 }, { kode: 'glossy', nama: 'Glossy', harga_tambahan: 1500 }],
  },
  {
    kode: 'sisi_cetak',
    nama: 'Sisi cetak',
    basis: 'halaman',
    pilihan: [{ kode: 'satu_sisi', nama: 'Satu sisi' }, { kode: 'bolak_balik', nama: 'Bolak-balik', harga_tambahan: 100 }],
  },
  {
    kode: 'jilid',
    nama: 'Jilid tambahan',
    basis: 'rangkap',
    pilihan: [{ kode: 'tanpa', nama: 'Tanpa jilid' }, { kode: 'staples', nama: 'Staples', harga_tambahan: 500 }, { kode: 'spiral', nama: 'Spiral', harga_tambahan: 5000 }, { kode: 'soft_cover', nama: 'Soft cover', harga_tambahan: 10000 }],
  },
  {
    kode: 'laminasi_cover',
    nama: 'Laminasi cover',
    basis: 'rangkap',
    pilihan: [{ kode: 'tanpa', nama: 'Tanpa laminasi' }, { kode: 'glossy', nama: 'Glossy', harga_tambahan: 2000 }, { kode: 'doff', nama: 'Doff', harga_tambahan: 2500 }],
  },
];

const DEFAULT_TARIF = {
  layanan: LAYANAN_DASAR.map((layanan) => ({
    ...layanan,
    harga_per_unit: { print: 500, fotokopi: 300, scan: 1000, jilid: 5000 }[layanan.kode],
  })),
  opsi: OPSI_DASAR.map((opsi) => ({
    ...opsi,
    pilihan: opsi.pilihan.map((pilihan) => ({ ...pilihan, harga_tambahan: pilihan.harga_tambahan || 0 })),
  })),
};

const DEMO_INVENTORY = [
  { nama: 'Kertas HVS A4 80 gsm (Demo)', kategori: 'bahan_cetak', jumlah: 1250, satuan: 'lembar', batas_minimum: 200 },
  { nama: 'Kertas HVS F4 70 gsm (Demo)', kategori: 'bahan_cetak', jumlah: 900, satuan: 'lembar', batas_minimum: 150 },
  { nama: 'Tinta printer hitam (Demo)', kategori: 'bahan_cetak', jumlah: 3, satuan: 'botol', batas_minimum: 2 },
  { nama: 'Laminasi glossy A4 (Demo)', kategori: 'bahan_cetak', jumlah: 80, satuan: 'lembar', batas_minimum: 20 },
  { nama: 'Map plastik (Demo)', kategori: 'produk_jual', jumlah: 24, satuan: 'buah', batas_minimum: 5, harga_jual: 3000 },
  { nama: 'Sampul jilid bening (Demo)', kategori: 'produk_jual', jumlah: 35, satuan: 'buah', batas_minimum: 8, harga_jual: 2500 },
];

const metodePembayaran = () => ({
  bank: process.env.PAYMENT_BANK_NAME || 'Bank Demo',
  nama_pemilik: process.env.PAYMENT_ACCOUNT_HOLDER || 'Ruang Cetak Demo',
  nomor_rekening: process.env.PAYMENT_ACCOUNT_NUMBER || '0000000000',
  label_qris: process.env.PAYMENT_QRIS_LABEL || 'QRIS Demo — bukan pembayaran nyata',
  gambar_qris: process.env.PAYMENT_QRIS_IMAGE_URL || '',
  nama_e_wallet: process.env.PAYMENT_EWALLET_NAME || 'E-Wallet Demo',
  nomor_e_wallet: process.env.PAYMENT_EWALLET_NUMBER || '0000000000',
  demo: !process.env.PAYMENT_QRIS_IMAGE_URL
    || !process.env.PAYMENT_ACCOUNT_NUMBER
    || process.env.PAYMENT_ACCOUNT_NUMBER === '0000000000',
});

module.exports = { DEFAULT_TARIF, DEMO_INVENTORY, LAYANAN_DASAR, OPSI_DASAR, metodePembayaran };
