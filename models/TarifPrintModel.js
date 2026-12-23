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
    return tarif;
  }

  const servicesNeedMigration = DEFAULT_TARIF.layanan.some((defaultService) => (
    !tarif.layanan.some((service) => service.kode === defaultService.kode)
  ));
  if (servicesNeedMigration) {
    const layanan = DEFAULT_TARIF.layanan.map((defaultService) => {
      const storedService = tarif.layanan.find((service) => service.kode === defaultService.kode);
      return storedService ? { ...defaultService, harga_per_unit: storedService.harga_per_unit } : defaultService;
    });
    tarif.set({ layanan });
  }

  const optionsNeedMigration = DEFAULT_TARIF.opsi.some((defaultOption) => {
    const storedOption = tarif.opsi.find((option) => option.kode === defaultOption.kode);
    return !storedOption || defaultOption.pilihan.some((choice) => (
      !storedOption.pilihan.some((storedChoice) => storedChoice.kode === choice.kode)
    ));
  });
  if (optionsNeedMigration) {
    const oldPhotocopyRate = tarif.layanan.find((service) => service.kode === 'fotokopi')?.harga_per_unit;
    const opsi = DEFAULT_TARIF.opsi.map((defaultOption) => {
      const storedOption = tarif.opsi.find((option) => option.kode === defaultOption.kode);
      return {
        ...defaultOption,
        pilihan: defaultOption.pilihan.map((choice) => {
          const storedChoice = storedOption?.pilihan.find((item) => item.kode === choice.kode);
          const legacyChoices = choice.kode === 'ya'
            ? storedOption?.pilihan.filter((item) => item.kode !== 'tanpa') || []
            : [];
          const legacyPrice = legacyChoices.length
            ? Math.min(...legacyChoices.map((item) => item.harga_tambahan))
            : defaultOption.kode === 'fotocopy' && choice.kode === 'ya'
              ? oldPhotocopyRate ?? choice.harga_tambahan
              : choice.harga_tambahan;
          return {
            ...choice,
            harga_tambahan: storedChoice?.harga_tambahan ?? legacyPrice,
          };
        }),
      };
    });
    tarif.set({ opsi });
  }
  if (servicesNeedMigration || optionsNeedMigration) await tarif.save();

  return tarif;
};

module.exports = mongoose.model('TarifPrint', tarifPrintSchema);
