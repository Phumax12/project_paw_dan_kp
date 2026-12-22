const mongoose = require('mongoose');

const pergerakanStokSchema = new mongoose.Schema({
  inventaris: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventaris' },
  nama_barang: { type: String, required: true, trim: true, maxlength: 100 },
  satuan: { type: String, required: true, trim: true, maxlength: 24 },
  arah: { type: String, enum: ['masuk', 'keluar'], required: true },
  jumlah: { type: Number, min: 1, required: true },
  sumber: { type: String, enum: ['manual', 'pesanan'], required: true },
  alasan: { type: String, required: true, trim: true, maxlength: 160 },
  pesanan: { type: mongoose.Schema.Types.ObjectId, ref: 'PesananPrint' },
  kode_pesanan: { type: String, trim: true },
}, { timestamps: true });

pergerakanStokSchema.index({ createdAt: -1, arah: 1 });
pergerakanStokSchema.index({ pesanan: 1, createdAt: -1 });

module.exports = mongoose.model('PergerakanStok', pergerakanStokSchema);
