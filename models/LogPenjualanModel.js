const mongoose = require('mongoose');

const ringkasanLayananSchema = new mongoose.Schema({
  nama_layanan: { type: String, trim: true },
  jumlah_halaman: { type: Number, min: 0 },
  jumlah_rangkap: { type: Number, min: 0 },
}, { _id: false });

const logPenjualanSchema = new mongoose.Schema({
  pesanan: { type: mongoose.Schema.Types.ObjectId, ref: 'PesananPrint', required: true, unique: true },
  kode_pesanan: { type: String, required: true, trim: true },
  nama_pelanggan: { type: String, required: true, trim: true },
  total_biaya: { type: Number, min: 0, required: true },
  sumber_pesanan: { type: String, enum: ['online', 'toko'] },
  selesai_pada: { type: Date, required: true },
  rincian_layanan: { type: [ringkasanLayananSchema], default: [] },
}, { timestamps: true });

logPenjualanSchema.index({ selesai_pada: -1 });

module.exports = mongoose.model('LogPenjualan', logPenjualanSchema);
