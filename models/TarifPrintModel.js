const mongoose = require('mongoose');
const { DEFAULT_TARIF, OPSI_DASAR } = require('../config/printCatalog');

const pilihanSchema = new mongoose.Schema({
  kode: { type: String, required: true },
  nama: { type: String, required: true },
  harga_tambahan: { type: Number, min: 0, required: true },
}, { _id: false });

const layananSchema = new mongoose.Schema({
  kode: { type: String, required: true, match: /^[a-z0-9][a-z0-9_-]{1,39}$/ },
  nama: { type: String, required: true },
  satuan: { type: String, enum: ['halaman', 'rangkap'], required: true },
  harga_per_unit: { type: Number, min: 0, required: true },
}, { _id: false });

const opsiSchema = new mongoose.Schema({
  kode: { type: String, enum: OPSI_DASAR.map((opsi) => opsi.kode), required: true },
  nama: { type: String, required: true },
  basis: { type: String, enum: ['halaman', 'rangkap'], required: true },
  pilihan: { type: [pilihanSchema], required: true },
}, { _id: false });

const tarifPrintSchema = new mongoose.Schema({
  kunci: { type: String, unique: true, default: 'utama' },
  layanan: { type: [layananSchema], required: true },
  opsi: { type: [opsiSchema], required: true },
}, { timestamps: true });

tarifPrintSchema.statics.getOrCreateDefault = async function () {
  const tarif = await this.findOneAndUpdate(
    { kunci: 'utama' },
    { $setOnInsert: { ...DEFAULT_TARIF, kunci: 'utama' } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  );
  const ratesAreEmpty = tarif.layanan.every((layanan) => layanan.harga_per_unit === 0)
    && tarif.opsi.every((opsi) => opsi.pilihan.every((pilihan) => pilihan.harga_tambahan === 0));
  const timestampsAreUntouched = tarif.createdAt instanceof Date
    && tarif.updatedAt instanceof Date
    && tarif.updatedAt.getTime() - tarif.createdAt.getTime() <= 1000;

  if (process.env.NODE_ENV !== 'production' && ratesAreEmpty && timestampsAreUntouched) {
    tarif.set({ layanan: DEFAULT_TARIF.layanan, opsi: DEFAULT_TARIF.opsi });
    await tarif.save();
  }

  return tarif;
};

module.exports = mongoose.model('TarifPrint', tarifPrintSchema);
