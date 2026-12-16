require('dotenv').config({ quiet: true });

const mongoose = require('mongoose');
const Inventaris = require('./models/InventarisModel');
const TarifPrint = require('./models/TarifPrintModel');
const { DEMO_INVENTORY } = require('./config/printCatalog');

const seedDemoData = async () => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed data demo hanya dapat dijalankan di luar production.');
  }
  if (!process.env.DB_URI) {
    throw new Error('DB_URI belum diatur.');
  }
  const databaseHost = new URL(process.env.DB_URI).hostname;
  const isLocalDatabase = ['localhost', '127.0.0.1', '::1'].includes(databaseHost);
  if (!isLocalDatabase && process.env.ALLOW_REMOTE_DEMO_SEED !== 'true') {
    throw new Error('Seed demo dibatasi ke MongoDB lokal. Set ALLOW_REMOTE_DEMO_SEED=true untuk mengizinkan target lain.');
  }

  await mongoose.connect(process.env.DB_URI, { serverSelectionTimeoutMS: 8000 });
  await TarifPrint.getOrCreateDefault();

  const result = await Inventaris.bulkWrite(DEMO_INVENTORY.map((item) => ({
    updateOne: {
      filter: { nama: item.nama, kategori: item.kategori },
      update: { $setOnInsert: { ...item, data_dummy: true } },
      upsert: true,
    },
  })));
  const demoItemCount = await Inventaris.countDocuments({ data_dummy: true });

  console.log(`Seed demo selesai: ${result.upsertedCount} barang baru ditambahkan; ${demoItemCount} barang demo tersedia.`);
};

seedDemoData()
  .catch((error) => {
    const detail = error.name === 'Error' ? error.message : `koneksi gagal (${error.name})`;
    console.error(`Seed demo gagal: ${detail}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
