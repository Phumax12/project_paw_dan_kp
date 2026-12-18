const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Readable, Writable } = require('node:stream');
const mongoose = require('mongoose');
const { GridFSBucket, MongoClient, ObjectId } = require('mongodb');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'printco-storage-test-'));
const savedEnvironment = {
  UPLOAD_DIR: process.env.UPLOAD_DIR,
  NODE_ENV: process.env.NODE_ENV,
};
process.env.UPLOAD_DIR = tempDir;
const storage = require('../services/fileStorageService');

test.after(() => {
  for (const [key, value] of Object.entries(savedEnvironment)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('local fallback keeps uploads downloadable and removes them on cleanup', async () => {
  process.env.NODE_ENV = 'development';
  const filename = 'a'.repeat(40);
  const filePath = path.join(tempDir, filename);
  await fs.promises.writeFile(filePath, 'local file');
  const file = {
    filename,
    path: filePath,
    originalname: 'local.pdf',
    mimetype: 'application/pdf',
    size: 10,
  };

  assert.equal(await storage.simpanBerkasUpload(file), filename);
  const saved = await storage.ambilAliranBerkas(filename);
  let content = '';
  for await (const chunk of saved.stream) content += chunk.toString();
  assert.equal(content, 'local file');

  await storage.hapusBerkasPesanan([file]);
  await assert.rejects(fs.promises.access(filePath), { code: 'ENOENT' });
});

test('production uploads, downloads, and deletes files through Atlas GridFS', async (t) => {
  process.env.NODE_ENV = 'production';
  const id = new ObjectId('0123456789abcdef01234567');
  const originalDb = mongoose.connection.db;
  const originalMethods = {
    openUploadStream: GridFSBucket.prototype.openUploadStream,
    openDownloadStream: GridFSBucket.prototype.openDownloadStream,
    delete: GridFSBucket.prototype.delete,
  };
  const client = new MongoClient('mongodb://127.0.0.1:27017');
  const db = client.db('gridfs-test');
  const removedIds = [];
  db.collection = (name) => {
    if (name.endsWith('.files')) {
      return {
        findOne: async () => ({
          _id: id,
          length: 11,
          metadata: { contentType: 'application/pdf' },
        }),
        deleteOne: async () => ({ deletedCount: 0 }),
      };
    }
    return { deleteMany: async () => ({ deletedCount: 0 }) };
  };
  mongoose.connection.db = db;
  GridFSBucket.prototype.openUploadStream = () => {
    const stream = new Writable({ write(chunk, encoding, callback) { callback(); } });
    stream.id = id;
    return stream;
  };
  GridFSBucket.prototype.openDownloadStream = () => Readable.from(['GridFS file']);
  GridFSBucket.prototype.delete = async (fileId) => {
    removedIds.push(fileId.toHexString());
  };
  t.after(async () => {
    GridFSBucket.prototype.openUploadStream = originalMethods.openUploadStream;
    GridFSBucket.prototype.openDownloadStream = originalMethods.openDownloadStream;
    GridFSBucket.prototype.delete = originalMethods.delete;
    if (originalDb === undefined) delete mongoose.connection.db;
    else mongoose.connection.db = originalDb;
    await client.close();
  });

  const filePath = path.join(tempDir, 'gridfs-upload.pdf');
  await fs.promises.writeFile(filePath, 'GridFS file');
  const file = {
    filename: 'b'.repeat(40),
    path: filePath,
    originalname: 'document.pdf',
    mimetype: 'application/pdf',
    size: 11,
  };

  const key = await storage.simpanBerkasUpload(file);
  assert.equal(key, 'gfs_0123456789abcdef01234567');
  await assert.rejects(fs.promises.access(filePath), { code: 'ENOENT' });

  const downloaded = await storage.ambilAliranBerkas(key);
  assert.equal(downloaded.contentType, 'application/pdf');
  assert.equal(downloaded.contentLength, 11);
  let content = '';
  for await (const chunk of downloaded.stream) content += chunk.toString();
  assert.equal(content, 'GridFS file');

  await storage.hapusFileTersimpan(key);
  assert.deepEqual(removedIds, ['0123456789abcdef01234567']);
});

test('production file storage reports a missing MongoDB connection', async () => {
  process.env.NODE_ENV = 'production';
  const originalDb = mongoose.connection.db;
  delete mongoose.connection.db;
  try {
    await assert.rejects(
      storage.simpanBerkasUpload({ filename: 'c'.repeat(40) }),
      /MongoDB belum terhubung untuk penyimpanan file/,
    );
  } finally {
    if (originalDb === undefined) delete mongoose.connection.db;
    else mongoose.connection.db = originalDb;
  }
});
