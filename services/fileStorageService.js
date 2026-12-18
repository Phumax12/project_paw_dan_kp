const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const mongoose = require('mongoose');
const { GridFSBucket, ObjectId } = require('mongodb');
const { errorHttp } = require('../middlewares/errorHandler');

const NAMA_BUCKET = 'berkasPesanan';
const DI_VERCEL = Boolean(process.env.VERCEL);
const DIREKTORI_UPLOAD = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : process.env.NODE_ENV === 'production' || DI_VERCEL
    ? path.join(os.tmpdir(), 'printco', 'uploads')
    : path.join(__dirname, '..', 'uploads', 'pesanan');
const KUNCI_FILE_LOKAL = /^[a-f0-9]{40}$/;
const KUNCI_FILE_GRIDFS = /^gfs_([a-f0-9]{24})$/;

function ambilDatabase() {
  const db = mongoose.connection.db;
  if (!db) throw errorHttp(503, 'MongoDB belum terhubung untuk penyimpanan file');
  return db;
}

function bucketGridFS(db = ambilDatabase()) {
  return new GridFSBucket(db, { bucketName: NAMA_BUCKET });
}

function idGridFS(key) {
  const cocok = KUNCI_FILE_GRIDFS.exec(key || '');
  if (!cocok) throw errorHttp(404, 'File tidak ditemukan');
  return new ObjectId(cocok[1]);
}

async function simpanBerkasUpload(file) {
  if (process.env.NODE_ENV !== 'production' && !DI_VERCEL) {
    file.storageKey = file.filename;
    return file.storageKey;
  }

  const db = ambilDatabase();
  const bucket = bucketGridFS(db);
  const upload = bucket.openUploadStream(file.originalname, {
    metadata: { contentType: file.mimetype },
  });

  try {
    await pipeline(fs.createReadStream(file.path), upload);
    file.storageKey = `gfs_${upload.id.toHexString()}`;
    return file.storageKey;
  } catch (error) {
    try {
      await Promise.all([
        db.collection(`${NAMA_BUCKET}.files`).deleteOne({ _id: upload.id }),
        db.collection(`${NAMA_BUCKET}.chunks`).deleteMany({ files_id: upload.id }),
      ]);
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], 'Upload GridFS gagal dan file sementara tidak dapat dibersihkan');
    }
    throw error;
  } finally {
    await fs.promises.rm(file.path, { force: true });
  }
}

async function hapusFileTersimpan(key) {
  if (KUNCI_FILE_LOKAL.test(key || '')) {
    await fs.promises.rm(path.join(DIREKTORI_UPLOAD, key), { force: true });
    return;
  }

  const id = idGridFS(key);
  const db = ambilDatabase();
  const metadata = await db.collection(`${NAMA_BUCKET}.files`).findOne(
    { _id: id },
    { projection: { _id: 1 } },
  );
  if (!metadata) throw errorHttp(404, 'File tidak ditemukan di penyimpanan');
  await bucketGridFS(db).delete(id);
}

async function ambilAliranBerkas(key) {
  if (KUNCI_FILE_LOKAL.test(key || '')) {
    const lokasi = path.join(DIREKTORI_UPLOAD, key);
    try {
      await fs.promises.access(lokasi);
    } catch (error) {
      if (error.code === 'ENOENT') throw errorHttp(404, 'File tidak tersedia di penyimpanan');
      throw error;
    }
    return { stream: fs.createReadStream(lokasi) };
  }

  const id = idGridFS(key);
  const db = ambilDatabase();
  const metadata = await db.collection(`${NAMA_BUCKET}.files`).findOne(
    { _id: id },
    { projection: { length: 1, metadata: 1 } },
  );
  if (!metadata) throw errorHttp(404, 'File tidak ditemukan di penyimpanan');
  return {
    stream: bucketGridFS(db).openDownloadStream(id),
    contentType: metadata.metadata?.contentType,
    contentLength: metadata.length,
  };
}

async function hapusBerkasPesanan(files = []) {
  await Promise.all(files.map(async (file) => {
    if (file?.path) await fs.promises.rm(file.path, { force: true });
    const key = file?.storageKey || file?.kunci_simpan || file?.filename;
    if (key) await hapusFileTersimpan(key);
  }));
}

async function hapusFileUpload(file) {
  await hapusBerkasPesanan(file ? [file] : []);
}

module.exports = {
  DIREKTORI_UPLOAD,
  ambilAliranBerkas,
  hapusBerkasPesanan,
  hapusFileTersimpan,
  hapusFileUpload,
  simpanBerkasUpload,
};
