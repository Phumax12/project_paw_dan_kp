const mongoose = require('mongoose');

const inventarisSchema = new mongoose.Schema({
  nama: { type: String, required: [true, 'Nama stok wajib diisi'], trim: true, maxlength: 100 },
  kategori: { type: String, enum: ['bahan_cetak', 'produk_jual'], required: true },
  jumlah: { type: Number, required: true, min: 0 },
  satuan: { type: String, required: true, trim: true, maxlength: 24 },
  batas_minimum: { type: Number, required: true, min: 0, default: 0 },
  harga_jual: { type: Number, min: 0, default: 0 },
  data_dummy: { type: Boolean, default: false },
}, { timestamps: true });

inventarisSchema.index({ nama: 1, kategori: 1 }, { unique: true });

module.exports = mongoose.model('Inventaris', inventarisSchema);
