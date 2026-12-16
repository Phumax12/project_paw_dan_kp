const bcrypt = require('bcrypt');
const User = require('../models/userModel');
const PesananPrint = require('../models/PesananPrintModel');
const { errorHttp } = require('../middlewares/errorHandler');

const PASSWORD_MIN = 8;
const PASSWORD_MAKS_BYTE = 72;
const WHATSAPP_PATTERN = /^\+?[0-9][0-9\s()-]{7,19}$/;

const validasiProfil = (body, passwordWajib = false) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw errorHttp(400, 'Data akun tidak valid');
  }
  if (typeof body.username !== 'string' || body.username.trim().length < 3 || body.username.trim().length > 40) {
    throw errorHttp(400, 'Nama akun wajib diisi (3–40 karakter)');
  }
  if (typeof body.no_whatsapp !== 'string' || !WHATSAPP_PATTERN.test(body.no_whatsapp.trim())) {
    throw errorHttp(400, 'Nomor WhatsApp tidak valid');
  }
  if (passwordWajib && (typeof body.password !== 'string' || body.password.length < PASSWORD_MIN)) {
    throw errorHttp(400, `Kata sandi wajib diisi, minimal ${PASSWORD_MIN} karakter`);
  }
  if (body.password !== undefined
    && (typeof body.password !== 'string' || body.password.length < PASSWORD_MIN
      || Buffer.byteLength(body.password) > PASSWORD_MAKS_BYTE)) {
    throw errorHttp(400, `Kata sandi harus ${PASSWORD_MIN}–${PASSWORD_MAKS_BYTE} byte`);
  }
  return {
    username: body.username.trim(),
    no_whatsapp: body.no_whatsapp.trim(),
    ...(body.password ? { password: body.password } : {}),
  };
};

const aman = (user) => ({
  id: user._id,
  username: user.username,
  no_whatsapp: user.no_whatsapp,
  role: user.role,
  createdAt: user.createdAt,
});

const daftarkan = (role) => async (req, res) => {
  const profil = validasiProfil(req.body, true);
  profil.password = await bcrypt.hash(profil.password, 10);
  const user = await User.create({ ...profil, role });
  res.status(201).json(aman(user));
};

const perbarui = (role) => async (req, res) => {
  const profil = validasiProfil(req.body);
  const user = await User.findOne({ _id: req.params.id, role });
  if (!user) throw errorHttp(404, 'Akun tidak ditemukan');
  user.username = profil.username;
  user.no_whatsapp = profil.no_whatsapp;
  if (profil.password) {
    user.password = await bcrypt.hash(profil.password, 10);
    user.token_version += 1;
  }
  await user.save();
  res.json(aman(user));
};

const hapus = (role) => async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role });
  if (!user) throw errorHttp(404, 'Akun tidak ditemukan');
  if (role === 'user' && await PesananPrint.exists({ pemilik: user._id })) {
    throw errorHttp(409, 'Pelanggan masih memiliki riwayat pesanan dan tidak dapat dihapus');
  }
  await user.deleteOne();
  res.status(204).send();
};

exports.listCustomers = async (req, res) => {
  const users = await User.find({ role: 'user' }).sort({ createdAt: -1 }).select('username no_whatsapp role createdAt');
  res.json({ count: users.length, data: users.map(aman) });
};

exports.createCustomer = daftarkan('user');
exports.updateCustomer = perbarui('user');
exports.removeCustomer = hapus('user');

exports.listEmployees = async (req, res) => {
  const users = await User.find({ role: 'pegawai' }).sort({ createdAt: -1 }).select('username no_whatsapp role createdAt');
  res.json({ count: users.length, data: users.map(aman) });
};

exports.createEmployee = daftarkan('pegawai');
exports.updateEmployee = perbarui('pegawai');
exports.removeEmployee = hapus('pegawai');
