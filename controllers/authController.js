const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/userModel');
const RegistrationOtp = require('../models/registrationOtpModel');
const { sendWhatsAppMessage } = require('../services/fonnteService');
const { errorHttp } = require('../middlewares/errorHandler');

const SALT_ROUNDS = 10;
const PASSWORD_MIN = 8;
const PASSWORD_MAKS_BYTE = 72; // batas bcrypt
const WHATSAPP_PATTERN = /^\+?[0-9][0-9\s()-]{7,19}$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_MS = 60 * 1000;

const otpHash = (code) => crypto.createHash('sha256').update(code).digest('hex');

const normalizeWhatsApp = (value) => {
  let number = value.replace(/[\s()-]/g, '').replace(/^\+/, '');
  if (number.startsWith('0')) number = `62${number.slice(1)}`;
  return number;
};

const createOtpCode = () => String(crypto.randomInt(100000, 1000000));

const sendOtp = async (pending) => {
  const code = createOtpCode();
  pending.otp_hash = otpHash(code);
  pending.expires_at = new Date(Date.now() + OTP_TTL_MS);
  pending.resend_at = new Date(Date.now() + OTP_RESEND_MS);
  pending.attempts = 0;
  await pending.save();
  await sendWhatsAppMessage(
    normalizeWhatsApp(pending.no_whatsapp),
    `Kode OTP registrasi Print.co Anda adalah ${code}. Kode berlaku 10 menit dan jangan dibagikan kepada siapa pun.`,
  );
};

exports.register = async (req, res) => {
  const { username, no_whatsapp, password } = req.body;

  if (typeof username !== 'string' || !username.trim()) {
    throw errorHttp(400, 'username wajib diisi');
  }
  if (typeof no_whatsapp !== 'string' || !WHATSAPP_PATTERN.test(no_whatsapp.trim())) {
    throw errorHttp(400, 'Nomor WhatsApp wajib diisi dengan format yang valid');
  }
  if (typeof password !== 'string' || password.length < PASSWORD_MIN) {
    throw errorHttp(400, `password wajib diisi, minimal ${PASSWORD_MIN} karakter`);
  }
  if (Buffer.byteLength(password) > PASSWORD_MAKS_BYTE) {
    throw errorHttp(400, `password maksimal ${PASSWORD_MAKS_BYTE} byte`);
  }

  const normalizedUsername = username.trim().toLowerCase();
  if (await User.findOne({ username: normalizedUsername })) throw errorHttp(409, 'Nama akun sudah digunakan');

  const hashed = await bcrypt.hash(password, SALT_ROUNDS);
  const pending = await RegistrationOtp.findOneAndUpdate(
    { username: normalizedUsername },
    {
      username: normalizedUsername,
      no_whatsapp: no_whatsapp.trim(),
      password_hash: hashed,
      otp_hash: otpHash('000000'),
      expires_at: new Date(Date.now() + OTP_TTL_MS),
      resend_at: new Date(Date.now() + OTP_RESEND_MS),
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  await sendOtp(pending);
  res.status(202).json({ message: 'Kode OTP dikirim ke WhatsApp.', username: normalizedUsername });
};

exports.verifyRegister = async (req, res) => {
  const { username, code } = req.body;
  if (typeof username !== 'string' || !username.trim()) throw errorHttp(400, 'Nama akun wajib diisi');
  if (typeof code !== 'string' || !/^[0-9]{6}$/.test(code)) throw errorHttp(400, 'Kode OTP harus 6 digit');

  const pending = await RegistrationOtp.findOne({ username: username.trim().toLowerCase() });
  if (!pending) throw errorHttp(404, 'Permintaan registrasi tidak ditemukan atau sudah kedaluwarsa');
  if (pending.expires_at <= new Date()) {
    await RegistrationOtp.deleteOne({ _id: pending._id });
    throw errorHttp(400, 'Kode OTP sudah kedaluwarsa');
  }
  if (pending.attempts >= 5) throw errorHttp(429, 'Percobaan OTP terlalu banyak. Kirim ulang kode OTP');
  if (pending.otp_hash !== otpHash(code)) {
    pending.attempts += 1;
    await pending.save();
    throw errorHttp(400, 'Kode OTP tidak sesuai');
  }

  const user = await User.create({
    username: pending.username,
    no_whatsapp: pending.no_whatsapp,
    password: pending.password_hash,
  });
  await RegistrationOtp.deleteOne({ _id: pending._id });
  res.status(201).json({ id: user._id, username: user.username, no_whatsapp: user.no_whatsapp, role: user.role });
};

exports.resendRegisterOtp = async (req, res) => {
  const { username } = req.body;
  if (typeof username !== 'string' || !username.trim()) throw errorHttp(400, 'Nama akun wajib diisi');
  const pending = await RegistrationOtp.findOne({ username: username.trim().toLowerCase() });
  if (!pending) throw errorHttp(404, 'Permintaan registrasi tidak ditemukan');
  if (pending.resend_at > new Date()) throw errorHttp(429, 'Tunggu sebelum meminta kode OTP baru');
  await sendOtp(pending);
  res.json({ message: 'Kode OTP baru dikirim ke WhatsApp.' });
};

exports.login = async (req, res) => {
  const { username, password } = req.body;

  // Harus berupa teks: mencegah objek seperti { "$ne": null } masuk ke kueri
  if (typeof username !== 'string' || typeof password !== 'string') {
    throw errorHttp(400, 'username dan password wajib diisi');
  }
  const user = await User.findOne({ username: username.trim().toLowerCase() }).select('+password');
  const cocok = user ? await bcrypt.compare(password, user.password) : false;
  // Pesan sama untuk "username tidak ada" dan "password salah"
  if (!cocok) throw errorHttp(401, 'Username atau password salah');

  const token = jwt.sign(
    {
      id: user._id,
      username: user.username,
      no_whatsapp: user.no_whatsapp,
      role: user.role,
      token_version: user.token_version,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );
  res.json({ token });
};

// Contoh endpoint yang membaca data pengguna dari token
exports.me = (req, res) => {
  res.json({
    id: req.user.id,
    username: req.user.username,
    no_whatsapp: req.user.no_whatsapp,
    role: req.user.role,
    berlakuSampai: new Date(req.user.exp * 1000),
  });
};
