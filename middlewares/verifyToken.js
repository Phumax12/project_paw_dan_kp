const jwt = require('jsonwebtoken');
const User = require('../models/userModel');
const { errorHttp } = require('./errorHandler');

// Header yang diharapkan: Authorization: Bearer <token>
async function verifyToken(req, res, next) {
  const [skema, token] = (req.headers.authorization || '').split(' ');
  if (skema !== 'Bearer' || !token) {
    throw errorHttp(401, 'Token tidak ditemukan');
  }
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    const pesan = err.name === 'TokenExpiredError' ? 'Token kedaluwarsa' : 'Token tidak valid';
    throw errorHttp(401, pesan);
  }

  if (payload.role === 'pegawai') {
    const akunAktif = await User.findOne({
      _id: payload.id,
      role: 'pegawai',
      token_version: payload.token_version,
    }).select('_id').lean();
    if (!akunAktif) throw errorHttp(401, 'Akun pegawai sudah tidak aktif; silakan masuk kembali');
  }

  req.user = payload;
  next();
}

module.exports = verifyToken;
