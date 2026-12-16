const Inventaris = require('../models/InventarisModel');
const { errorHttp } = require('../middlewares/errorHandler');
const { DEMO_INVENTORY } = require('../config/printCatalog');

const validasiItem = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw errorHttp(400, 'Data stok tidak valid');
  }
  const { nama, kategori, jumlah, satuan, batas_minimum, harga_jual = 0 } = body;
  if (typeof nama !== 'string' || !nama.trim() || nama.trim().length > 100) {
    throw errorHttp(400, 'Nama stok wajib diisi (maksimal 100 karakter)');
  }
  if (!['bahan_cetak', 'produk_jual'].includes(kategori)) {
    throw errorHttp(400, 'Kategori stok tidak valid');
  }
  if (typeof satuan !== 'string' || !satuan.trim() || satuan.trim().length > 24) {
    throw errorHttp(400, 'Satuan stok wajib diisi (maksimal 24 karakter)');
  }
  for (const [label, value] of [['Jumlah stok', jumlah], ['Batas minimum', batas_minimum], ['Harga jual', harga_jual]]) {
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
      throw errorHttp(400, `${label} harus berupa bilangan bulat minimal 0`);
    }
  }
  return {
    nama: nama.trim(),
    kategori,
    jumlah,
    satuan: satuan.trim(),
    batas_minimum,
    harga_jual,
  };
};

exports.list = async (req, res) => {
  const items = await Inventaris.find().sort({ kategori: 1, nama: 1 });
  res.json({ count: items.length, data: items });
};

exports.create = async (req, res) => {
  const item = await Inventaris.create(validasiItem(req.body));
  res.status(201).json(item);
};

exports.update = async (req, res) => {
  const item = await Inventaris.findByIdAndUpdate(req.params.id, validasiItem(req.body), {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!item) throw errorHttp(404, 'Data stok tidak ditemukan');
  res.json(item);
};

exports.remove = async (req, res) => {
  const item = await Inventaris.findByIdAndDelete(req.params.id);
  if (!item) throw errorHttp(404, 'Data stok tidak ditemukan');
  res.status(204).send();
};

exports.createDemo = async (req, res) => {
  const result = await Inventaris.bulkWrite(DEMO_INVENTORY.map((item) => ({
    updateOne: {
      filter: { nama: item.nama, kategori: item.kategori },
      update: { $setOnInsert: { ...item, data_dummy: true } },
      upsert: true,
    },
  })));
  const items = await Inventaris.find({ data_dummy: true }).sort({ kategori: 1, nama: 1 });
  res.json({
    ditambahkan: result.upsertedCount,
    count: items.length,
    data: items,
  });
};
