const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');
const { errorHttp } = require('./errorHandler');
const {
  DIREKTORI_UPLOAD,
  hapusBerkasPesanan,
  hapusFileUpload,
} = require('../services/fileStorageService');

const BATAS_VERSEL = Boolean(process.env.VERCEL);
const UKURAN_MAKSIMUM = BATAS_VERSEL ? 3 * 1024 * 1024 : 20 * 1024 * 1024;
const TOTAL_MAKSIMUM = BATAS_VERSEL ? 3 * 1024 * 1024 : 100 * 1024 * 1024;
const BATAS_FIELD = BATAS_VERSEL ? 512 * 1024 : 1024 * 1024;
const EKSTENSI_DOKUMEN = new Set(BATAS_VERSEL
  ? ['.pdf', '.png', '.jpg', '.jpeg']
  : ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.png', '.jpg', '.jpeg']);
const EKSTENSI_BUKTI = new Set(['.pdf', '.png', '.jpg', '.jpeg']);
const EKSTENSI_OFFICE = new Set(['.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx']);

const storage = {
  _handleFile(req, file, callback) {
    const filename = crypto.randomBytes(20).toString('hex');
    const filePath = path.join(DIREKTORI_UPLOAD, filename);
    let size = 0;
    let callbackCalled = false;
    let output;

    const fail = (error) => {
      if (callbackCalled) return;
      callbackCalled = true;
      file.stream.unpipe(output);
      file.stream.destroy();
      output.destroy();
      output.once('close', () => {
        fs.promises.rm(filePath, { force: true })
          .then(() => callback(error), callback);
      });
    };

    fs.mkdir(DIREKTORI_UPLOAD, { recursive: true }, (directoryError) => {
      if (directoryError) {
        callback(directoryError);
        return;
      }

      output = fs.createWriteStream(filePath, { flags: 'wx' });
      file.stream.on('data', (chunk) => {
        req.uploadBytes = (req.uploadBytes || 0) + chunk.length;
        size += chunk.length;
        if (req.uploadBytes > TOTAL_MAKSIMUM) {
          fail(errorHttp(413, `Total ukuran file maksimal ${BATAS_VERSEL ? '3 MB' : '100 MB'}`));
        }
      });
      file.stream.once('error', fail);
      output.once('error', fail);
      output.once('finish', () => {
        if (callbackCalled) return;
        callbackCalled = true;
        callback(null, { destination: DIREKTORI_UPLOAD, filename, path: filePath, size });
      });
      file.stream.pipe(output);
    });
  },
  _removeFile(req, file, callback) {
    fs.promises.rm(file.path, { force: true }).then(
      () => callback(null),
      callback,
    );
  },
};

const uploader = (ekstensiDiizinkan) => multer({
  storage,
  limits: { fileSize: UKURAN_MAKSIMUM, files: 100, fields: 10, fieldSize: BATAS_FIELD },
  fileFilter(req, file, callback) {
    const ekstensi = path.extname(file.originalname).toLowerCase();
    if (!ekstensiDiizinkan.has(ekstensi)) {
      const pesan = BATAS_VERSEL && EKSTENSI_OFFICE.has(ekstensi)
        ? 'Vercel hanya menerima PDF atau gambar. Ubah dokumen Office menjadi PDF sebelum diunggah.'
        : `Tipe file ${ekstensi || 'tanpa ekstensi'} tidak didukung`;
      callback(errorHttp(400, pesan));
      return;
    }
    callback(null, true);
  },
});

const uploadBerkasPesanan = uploader(EKSTENSI_DOKUMEN).array('berkas', 20);
const uploadBuktiPembayaran = uploader(EKSTENSI_BUKTI).single('bukti_pembayaran');

async function batasTotalUpload(req, res, next) {
  const files = req.files || (req.file ? [req.file] : []);
  const total = files.reduce((ukuran, file) => ukuran + file.size, 0);
  if (total > TOTAL_MAKSIMUM) {
    await hapusBerkasPesanan(files);
    next(errorHttp(413, `Total ukuran file maksimal ${BATAS_VERSEL ? '3 MB' : '100 MB'}`));
    return;
  }
  next();
}

module.exports = {
  DIREKTORI_UPLOAD,
  batasTotalUpload,
  hapusBerkasPesanan,
  hapusFileUpload,
  uploadBerkasPesanan,
  uploadBuktiPembayaran,
};
