const mongoose = require('mongoose');

const kontakSchema = new mongoose.Schema({
  no_hp: String,
  email: String,
}, { _id: false });

const spesifikasiSchema = new mongoose.Schema({
  ukuran_kertas: String,
  warna: String,
  jenis_kertas: String,
  sisi_cetak: String,
  jilid: String,
  laminasi_cover: String,
  fotocopy: String,
  ukuran_jilid: String,
  ukuran_laminasi: String,
}, { _id: false });

const rincianLayananSchema = new mongoose.Schema({
  kode_layanan: { type: String, trim: true },
  nama_layanan: { type: String, trim: true },
  jumlah_halaman: { type: Number, min: 1 },
  jumlah_rangkap: { type: Number, min: 1 },
  jumlah_rangkap_fotokopi: { type: Number, min: 1 },
  berkas_index: { type: Number, min: 0 },
  spesifikasi: { type: spesifikasiSchema, default: undefined },
  // Field ini tetap dipakai untuk membaca dokumen lama.
  layanan: { type: mongoose.Schema.Types.ObjectId, ref: 'LayananPrint' },
  jumlah: { type: Number, min: 1 },
});

const fileSchema = new mongoose.Schema({
  nama_asli: { type: String, required: true },
  kunci_simpan: { type: String, required: true, match: /^(?:[a-f0-9]{40}|gfs_[a-f0-9]{24})$/ },
  mime_type: { type: String, required: true },
  ukuran_byte: { type: Number, required: true, min: 1 },
  diunggah_pada: { type: Date, default: Date.now },
});

const statusPesanan = [
  'belum_dikerjakan',
  'sedang_dikerjakan',
  'selesai',
  'diterima',
  'diproses',
  'diambil',
  'menunggu_pembayaran',
  'menunggu_verifikasi',
  'ditolak',
];

const pesananPrintSchema = new mongoose.Schema({
  kode_pesanan: { type: String, required: [true, 'Kode pesanan wajib diisi'], unique: true, trim: true },
  pemilik: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  nama_pelanggan: { type: String, required: [true, 'Nama pelanggan wajib diisi'], trim: true },
  no_whatsapp: { type: String, trim: true },
  kontak: kontakSchema,
  rincian_layanan: {
    type: [rincianLayananSchema],
    default: undefined,
    validate: {
      validator: (rincian) => !rincian || rincian.length > 0,
      message: 'Pesanan minimal memiliki satu layanan',
    },
  },
  spesifikasi: spesifikasiSchema,
  catatan: { type: String, trim: true, maxlength: 1000 },
  berkas: { type: [fileSchema], default: [] },
  layanan: { type: mongoose.Schema.Types.ObjectId, ref: 'LayananPrint' },
  jumlah: { type: Number, min: 1 },
  total_biaya: { type: Number, min: 0, default: 0 },
  metode_pembayaran: { type: String, enum: ['transfer_bank', 'qris', 'e_wallet', 'tunai'] },
  sumber_pesanan: { type: String, enum: ['online', 'toko'], default: 'online' },
  jenis_pesanan: { type: String, enum: ['soft_file', 'hard_file'], default: 'soft_file' },
  status_pembayaran: {
    type: String,
    enum: ['belum_dibayar', 'menunggu_verifikasi', 'lunas', 'ditolak'],
    default: 'belum_dibayar',
  },
  bukti_pembayaran: { type: fileSchema, default: undefined },
  selesai_pada: { type: Date },
  status: { type: String, enum: statusPesanan, default: 'belum_dikerjakan' },
}, { timestamps: true });

module.exports = mongoose.model('PesananPrint', pesananPrintSchema);
