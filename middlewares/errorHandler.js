function errorHttp(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function notFoundHandler(req, res) {
  res.status(404).json({ message: `Rute ${req.method} ${req.originalUrl} tidak ditemukan` });
}

function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Format JSON tidak valid' });
  }

  if (err.name === 'MulterError') {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? `Ukuran file maksimal ${process.env.VERCEL ? '3 MB' : '20 MB'}`
      : 'Jumlah atau format unggahan tidak valid';
    return res.status(status).json({ message });
  }

  // Galat validasi Mongoose (field wajib kosong, enum salah, dst.)
  if (err.name === 'ValidationError') {
    const pesan = Object.values(err.errors).map((e) => e.message).join('; ');
    return res.status(400).json({ message: pesan });
  }

  // ObjectId tidak valid, misalnya GET /api/pesanan-print/abc
  if (err.name === 'CastError') {
    return res.status(400).json({ message: `Nilai '${err.value}' tidak valid untuk field ${err.path}` });
  }

  // Nilai unik sudah dipakai
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'data';
    return res.status(409).json({ message: `${field} sudah dipakai` });
  }

  const status = err.status || 500;

  if (status === 500) {
    console.error(err.stack);
    return res.status(500).json({ message: 'Terjadi kesalahan pada server' });
  }

  res.status(status).json({ message: err.message });
}

module.exports = { errorHttp, notFoundHandler, errorHandler };
