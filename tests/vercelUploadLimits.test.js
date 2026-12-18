const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const express = require('express');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'printco-vercel-upload-test-'));
const savedEnvironment = {
  UPLOAD_DIR: process.env.UPLOAD_DIR,
  VERCEL: process.env.VERCEL,
};
process.env.UPLOAD_DIR = tempDir;
process.env.VERCEL = '1';

const {
  batasTotalUpload,
  hapusBerkasPesanan,
  uploadBerkasPesanan,
} = require('../middlewares/uploadPesanan');
const { errorHandler } = require('../middlewares/errorHandler');
const app = express();
app.post('/upload', uploadBerkasPesanan, batasTotalUpload, async (req, res, next) => {
  try {
    const count = req.files.length;
    await hapusBerkasPesanan(req.files);
    res.json({ count });
  } catch (error) {
    next(error);
  }
});
app.use(errorHandler);
const server = app.listen(0, '127.0.0.1');

test.before(async () => {
  await once(server, 'listening');
});

test.after(async () => {
  server.close();
  await once(server, 'close');
  for (const [key, value] of Object.entries(savedEnvironment)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await fs.promises.rm(tempDir, { recursive: true, force: true });
});

async function upload(files) {
  const body = new FormData();
  files.forEach(({ name, size }) => {
    body.append('berkas', new Blob([Buffer.alloc(size)], { type: 'application/pdf' }), name);
  });
  const { port } = server.address();
  return fetch(`http://127.0.0.1:${port}/upload`, { method: 'POST', body });
}

test('allows PDF uploads up to the Vercel-safe 3 MB request file budget', async () => {
  const response = await upload([{ name: 'allowed.pdf', size: 3 * 1024 * 1024 }]);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { count: 1 });
});

test('rejects uploads whose combined file payload exceeds 3 MB', async () => {
  const response = await upload([
    { name: 'first.pdf', size: 2 * 1024 * 1024 },
    { name: 'second.pdf', size: 1024 * 1024 + 1 },
  ]);
  assert.equal(response.status, 413);
  assert.match((await response.json()).message, /Total ukuran file maksimal 3 MB/);
});

test('rejects Office files on the Vercel deployment', async () => {
  const body = new FormData();
  body.append('berkas', new Blob(['document'], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'document.docx');
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/upload`, { method: 'POST', body });

  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /Ubah dokumen Office menjadi PDF/);
});
