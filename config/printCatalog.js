const LAYANAN_DASAR = [
  { kode: 'print', nama: 'Print', satuan: 'halaman' },
  { kode: 'fotokopi', nama: 'Fotokopi', satuan: 'halaman' },
  { kode: 'jilid', nama: 'Jilid', satuan: 'rangkap' },
  { kode: 'laminasi', nama: 'Laminating', satuan: 'rangkap' },
  { kode: 'scan', nama: 'Scan Dokumen', satuan: 'rangkap' },
];

const OPSI_DASAR = [
  {
    kode: 'ukuran_kertas',
    nama: 'Ukuran kertas',
    basis: 'halaman',
    pilihan: [{ kode: 'a4', nama: 'A4' }, { kode: 'f4', nama: 'F4', harga_tambahan: 200 }, { kode: 'a3', nama: 'A3', harga_tambahan: 500 }, { kode: 'lainnya', nama: 'Ukuran lain', harga_tambahan: 500 }],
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
    nama: 'Jilid',
    basis: 'rangkap',
    pilihan: [{ kode: 'tanpa', nama: 'Tanpa jilid' }, { kode: 'ya', nama: 'Jilid', harga_tambahan: 5000 }],
  },
  {
    kode: 'laminasi_cover',
    nama: 'Laminasi',
    basis: 'rangkap',
    pilihan: [{ kode: 'tanpa', nama: 'Tanpa laminasi' }, { kode: 'ya', nama: 'Laminasi', harga_tambahan: 2000 }],
  },
  {
    kode: 'fotocopy',
    nama: 'Fotocopy',
    basis: 'halaman',
    pilihan: [{ kode: 'tanpa', nama: 'Tanpa fotocopy' }, { kode: 'ya', nama: 'Fotocopy', harga_tambahan: 300 }],
  },
  {
    kode: 'ukuran_jilid',
    nama: 'Ukuran kertas jilid',
    basis: 'rangkap',
    pilihan: [{ kode: 'a4', nama: 'A4' }, { kode: 'f4', nama: 'F4' }, { kode: 'a3', nama: 'A3' }, { kode: 'lainnya', nama: 'Ukuran lain' }],
  },
  {
    kode: 'ukuran_laminasi',
    nama: 'Ukuran kertas laminating',
    basis: 'rangkap',
    pilihan: [{ kode: 'a4', nama: 'A4' }, { kode: 'f4', nama: 'F4' }, { kode: 'a3', nama: 'A3' }, { kode: 'lainnya', nama: 'Ukuran lain' }],
  },
];

const DEFAULT_TARIF = {
  layanan: LAYANAN_DASAR.map((layanan) => ({
    ...layanan,
    harga_per_unit: { print: 500, fotokopi: 300, scan: 1000, jilid: 5000, laminasi: 2000 }[layanan.kode],
  })),
  opsi: OPSI_DASAR.map((opsi) => ({
    ...opsi,
    pilihan: opsi.pilihan.map((pilihan) => ({ ...pilihan, harga_tambahan: pilihan.harga_tambahan || 0 })),
  })),
};

const metodePembayaran = () => ({
  bank: process.env.PAYMENT_BANK_NAME || 'Bank Demo',
  nama_pemilik: process.env.PAYMENT_ACCOUNT_HOLDER || 'Ruang Cetak Demo',
  nomor_rekening: process.env.PAYMENT_ACCOUNT_NUMBER || '0000000000',
  label_qris: process.env.PAYMENT_QRIS_LABEL || 'QRIS Demo — bukan pembayaran nyata',
  gambar_qris: process.env.PAYMENT_QRIS_IMAGE_URL || '',
  nama_e_wallet: process.env.PAYMENT_EWALLET_NAME || 'E-Wallet Demo',
  nomor_e_wallet: process.env.PAYMENT_EWALLET_NUMBER || '0000000000',
  qris_demo: !process.env.PAYMENT_QRIS_IMAGE_URL,
  demo: !process.env.PAYMENT_QRIS_IMAGE_URL
    || !process.env.PAYMENT_ACCOUNT_NUMBER
    || process.env.PAYMENT_ACCOUNT_NUMBER === '0000000000',
});

module.exports = { DEFAULT_TARIF, LAYANAN_DASAR, OPSI_DASAR, metodePembayaran };
