const mongoose = require('mongoose');
const Inventaris = require('../models/InventarisModel');
const PergerakanStok = require('../models/PergerakanStokModel');
const { errorHttp } = require('../middlewares/errorHandler');
const { ensureDefaultStock } = require('../services/InventarisSeedService');

const catatPergerakanManual = (item, arah, jumlah, alasan, session) => PergerakanStok.create([{
  inventaris: item._id,
  nama_barang: item.nama,
  satuan: item.satuan,
  arah,
  jumlah,
  sumber: 'manual',
  alasan,
}], { session });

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
  await ensureDefaultStock();
  const items = await Inventaris.find().sort({ kategori: 1, nama: 1 });
  res.json({ count: items.length, data: items });
};

exports.create = async (req, res) => {
  const data = validasiItem(req.body);
  const session = await mongoose.startSession();
  let item;
  try {
    await session.withTransaction(async () => {
      [item] = await Inventaris.create([data], { session });
      if (data.jumlah > 0) {
        await catatPergerakanManual(item, 'masuk', data.jumlah, 'Stok awal barang', session);
      }
    });
  } finally {
    await session.endSession();
  }
  res.status(201).json(item);
};

exports.update = async (req, res) => {
  const data = validasiItem(req.body);
  const session = await mongoose.startSession();
  let item;
  try {
    await session.withTransaction(async () => {
      let query = Inventaris.findById(req.params.id);
      if (typeof query.session === 'function') query = query.session(session);
      const before = await query;
      if (!before) throw errorHttp(404, 'Data stok tidak ditemukan');
      item = await Inventaris.findByIdAndUpdate(req.params.id, data, {
        returnDocument: 'after',
        runValidators: true,
        session,
      });
      if (!item) throw errorHttp(404, 'Data stok tidak ditemukan');
      const difference = data.jumlah - before.jumlah;
      if (difference !== 0) {
        await catatPergerakanManual(
          item,
          difference > 0 ? 'masuk' : 'keluar',
          Math.abs(difference),
          difference > 0 ? 'Penambahan stok manual' : 'Pengurangan stok manual',
          session,
        );
      }
    });
  } finally {
    await session.endSession();
  }
  res.json(item);
};

exports.remove = async (req, res) => {
  const session = await mongoose.startSession();
  let item;
  try {
    await session.withTransaction(async () => {
      let query = Inventaris.findById(req.params.id);
      if (typeof query.session === 'function') query = query.session(session);
      const existing = await query;
      if (!existing) throw errorHttp(404, 'Data stok tidak ditemukan');
      item = await Inventaris.findByIdAndDelete(req.params.id, { session });
      if (!item) throw errorHttp(404, 'Data stok tidak ditemukan');
      if (item.jumlah > 0) {
        await catatPergerakanManual(item, 'keluar', item.jumlah, 'Barang dihapus dari inventaris', session);
      }
    });
  } finally {
    await session.endSession();
  }
  res.status(204).send();
};
