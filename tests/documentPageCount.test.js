const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile, spawnSync } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { pathToFileURL } = require('node:url');
const { PDFDocument } = require('pdf-lib');
const { hitungHalamanFile, hitungHalamanSemua } = require('../services/PenghitungHalamanService');

const jalankanFile = promisify(execFile);
const sofficePath = process.env.LIBREOFFICE_PATH || (process.platform === 'win32'
  ? path.join(process.env.ProgramFiles || 'C:\\Program Files', 'LibreOffice', 'program', 'soffice.com')
  : 'soffice');
const libreOfficeAvailable = spawnSync(sofficePath, ['--version'], { stdio: 'ignore' }).status === 0;

test('counts PDF pages and treats valid images as one page', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'printco-page-count-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));

  const pdf = await PDFDocument.create();
  pdf.addPage();
  pdf.addPage();
  const pdfPath = path.join(directory, 'two-pages.pdf');
  await fs.writeFile(pdfPath, await pdf.save());

  const imagePath = path.join(directory, 'one-page.png');
  await fs.writeFile(imagePath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+cK6UAAAAASUVORK5CYII=', 'base64'));

  assert.equal(await hitungHalamanFile(pdfPath, 'two-pages.pdf'), 2);
  assert.equal(await hitungHalamanFile(imagePath, 'one-page.png'), 1);
  assert.deepEqual(await hitungHalamanSemua([
    { path: imagePath, originalname: 'one-page.png' },
    { path: pdfPath, originalname: 'two-pages.pdf' },
  ]), [1, 2]);
});

test('reports an explicit error when the Office renderer is unavailable', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'printco-office-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const documentPath = path.join(directory, 'document.docx');
  await fs.writeFile(documentPath, 'test document');

  const previousRenderer = process.env.LIBREOFFICE_PATH;
  process.env.LIBREOFFICE_PATH = path.join(directory, 'missing-soffice.exe');
  t.after(() => {
    if (previousRenderer === undefined) delete process.env.LIBREOFFICE_PATH;
    else process.env.LIBREOFFICE_PATH = previousRenderer;
  });

  await assert.rejects(
    hitungHalamanFile(documentPath, 'document.docx'),
    (error) => error.status === 503 && /LibreOffice belum tersedia/.test(error.message),
  );
});

test('rejects Office files on Vercel and asks customers to convert them to PDF', async (t) => {
  const previousVercel = process.env.VERCEL;
  process.env.VERCEL = '1';
  t.after(() => {
    if (previousVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previousVercel;
  });

  await assert.rejects(
    hitungHalamanFile('unused.docx', 'document.docx'),
    (error) => error.status === 400 && /Ubah dokumen Office menjadi PDF/.test(error.message),
  );
});

test('counts Office pages using LibreOffice when the renderer is installed', { skip: !libreOfficeAvailable }, async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'printco-office-pages-test-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const source = path.join(directory, 'two-pages.rtf');
  const document = path.join(directory, 'two-pages.docx');
  const profile = path.join(directory, 'profile');
  await Promise.all([
    fs.writeFile(source, '{\\rtf1\\ansi Page one\\par\\page Page two\\par}'),
    fs.mkdir(profile),
  ]);
  await jalankanFile(sofficePath, [
    '--headless',
    `-env:UserInstallation=${pathToFileURL(profile).href}`,
    '--convert-to',
    'docx',
    '--outdir',
    directory,
    source,
  ], { timeout: 30000, windowsHide: true });

  assert.equal(await hitungHalamanFile(document, 'two-pages.docx'), 2);
});
