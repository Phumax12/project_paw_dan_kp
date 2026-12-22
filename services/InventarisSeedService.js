const Inventaris = require('../models/InventarisModel');
const InventarisSeeder = require('../models/InventarisSeederModel');

const SEED_KEY = 'bahan-cetak-standar-v2';
const DEFAULT_STOCK = [
  { nama: 'Kertas HVS A4 70 gsm', satuan: 'lembar', batas_minimum: 200 },
  { nama: 'Kertas HVS A4 80 gsm', satuan: 'lembar', batas_minimum: 100 },
  { nama: 'Kertas HVS A3 70 gsm', satuan: 'lembar', batas_minimum: 50 },
  { nama: 'Kertas HVS A3 80 gsm', satuan: 'lembar', batas_minimum: 50 },
  { nama: 'Kertas HVS F4 70 gsm', satuan: 'lembar', batas_minimum: 100 },
  { nama: 'Kertas HVS F4 80 gsm', satuan: 'lembar', batas_minimum: 50 },
  { nama: 'Kertas Art Paper A4', satuan: 'lembar', batas_minimum: 50 },
  { nama: 'Kertas Art Paper A3', satuan: 'lembar', batas_minimum: 25 },
  { nama: 'Kertas Art Paper F4', satuan: 'lembar', batas_minimum: 25 },
  { nama: 'Kertas Glossy A4', satuan: 'lembar', batas_minimum: 50 },
  { nama: 'Kertas Glossy A3', satuan: 'lembar', batas_minimum: 25 },
  { nama: 'Kertas Glossy F4', satuan: 'lembar', batas_minimum: 25 },
  { nama: 'Tinta printer hitam', satuan: 'botol', batas_minimum: 1 },
  { nama: 'Tinta printer cyan', satuan: 'botol', batas_minimum: 1 },
  { nama: 'Tinta printer magenta', satuan: 'botol', batas_minimum: 1 },
  { nama: 'Tinta printer kuning', satuan: 'botol', batas_minimum: 1 },
  { nama: 'Karton cover jilid', satuan: 'lembar', batas_minimum: 20 },
  { nama: 'Lakban jilid', satuan: 'roll', batas_minimum: 2 },
  { nama: 'Spiral jilid', satuan: 'pcs', batas_minimum: 20 },
  { nama: 'Staples jilid', satuan: 'kotak', batas_minimum: 1 },
  { nama: 'Plastik laminating A4', satuan: 'lembar', batas_minimum: 50 },
  { nama: 'Plastik laminating A3', satuan: 'lembar', batas_minimum: 25 },
].map((item) => ({
  ...item,
  kategori: 'bahan_cetak',
  jumlah: 0,
  harga_jual: 0,
}));

let seedPromise;

async function seedDefaultStock() {
  if (await InventarisSeeder.findOne({ key: SEED_KEY })) return;

  for (const item of DEFAULT_STOCK) {
    try {
      await Inventaris.updateOne(
        { nama: item.nama, kategori: item.kategori },
        { $setOnInsert: item },
        { upsert: true },
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  }

  try {
    await InventarisSeeder.updateOne(
      { key: SEED_KEY },
      { $setOnInsert: { key: SEED_KEY } },
      { upsert: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
}

function ensureDefaultStock() {
  if (!seedPromise) {
    seedPromise = seedDefaultStock().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

module.exports = { DEFAULT_STOCK, ensureDefaultStock };
