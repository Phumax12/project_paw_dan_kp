const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { pathToFileURL } = require('node:url');
const { PDFDocument } = require('pdf-lib');
const { errorHttp } = require('../middlewares/errorHandler');

const jalankanFile = promisify(execFile);
const BATAS_HALAMAN = 10000;
const BATAS_WAKTU_RENDER_MS = 120000;
const EKSTENSI_GAMBAR = new Set(['.png', '.jpg', '.jpeg']);
const EKSTENSI_OFFICE = new Set(['.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx']);

function lokasiLibreOffice() {
  if (process.env.LIBREOFFICE_PATH) return process.env.LIBREOFFICE_PATH;
  if (process.platform !== 'win32') return 'soffice';

  const kandidat = [
    process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'LibreOffice', 'program', 'soffice.com'),
    process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'LibreOffice', 'program', 'soffice.com'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs', 'LibreOffice', 'program', 'soffice.com'),
  ].filter(Boolean);
  return kandidat.find((lokasi) => fs.existsSync(lokasi)) || 'soffice.com';
}

async function hitungHalamanPdf(lokasi) {
  const isiPdf = await fs.promises.readFile(lokasi);
  let dokumen;
  try {
    dokumen = await PDFDocument.load(isiPdf, {
      ignoreEncryption: false,
      updateMetadata: false,
    });
  } catch {
    throw errorHttp(422, 'PDF tidak dapat dibaca atau dilindungi kata sandi');
  }

  const jumlahHalaman = dokumen.getPageCount();
  if (!Number.isSafeInteger(jumlahHalaman) || jumlahHalaman < 1) {
    throw errorHttp(422, 'File tidak memiliki halaman yang dapat dicetak');
  }
  if (jumlahHalaman > BATAS_HALAMAN) {
    throw errorHttp(400, `Jumlah halaman maksimal ${BATAS_HALAMAN}`);
  }
  return jumlahHalaman;
}

async function hitungHalamanGambar(lokasi, ekstensi) {
  const berkas = await fs.promises.open(lokasi, 'r');
  try {
    const header = Buffer.alloc(8);
    const { bytesRead } = await berkas.read(header, 0, header.length, 0);
    const pngValid = ekstensi === '.png'
      && bytesRead >= 8
      && header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const jpegValid = ['.jpg', '.jpeg'].includes(ekstensi)
      && bytesRead >= 3
      && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    if (!pngValid && !jpegValid) throw errorHttp(422, 'File gambar tidak valid atau rusak');
    return 1;
  } finally {
    await berkas.close();
  }
}

async function hitungHalamanOffice(lokasi, ekstensi) {
  const direktoriSementara = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'printco-pages-'));
  const direktoriHasil = path.join(direktoriSementara, 'hasil');
  const direktoriProfil = path.join(direktoriSementara, 'profil');
  const masukan = path.join(direktoriSementara, `dokumen${ekstensi}`);
  const hasilPdf = path.join(direktoriHasil, 'dokumen.pdf');

  try {
    await Promise.all([
      fs.promises.mkdir(direktoriHasil),
      fs.promises.mkdir(direktoriProfil),
      fs.promises.copyFile(lokasi, masukan),
    ]);

    try {
      await jalankanFile(lokasiLibreOffice(), [
        '--headless',
        '--nologo',
        '--nodefault',
        '--nolockcheck',
        `-env:UserInstallation=${pathToFileURL(direktoriProfil).href}`,
        '--convert-to',
        'pdf',
        '--outdir',
        direktoriHasil,
        masukan,
      ], {
        timeout: BATAS_WAKTU_RENDER_MS,
        windowsHide: true,
        maxBuffer: 1024 * 1024,
      });
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'EACCES' || error.code === -1073741515) {
        throw errorHttp(503, 'Renderer LibreOffice belum tersedia di server untuk membaca file Office');
      }
      if (error.code === 'ETIMEDOUT') {
        throw errorHttp(504, 'Konversi dokumen terlalu lama. Coba file yang lebih sederhana');
      }
      throw errorHttp(422, 'Dokumen Office tidak dapat dikonversi untuk menghitung halaman');
    }

    if (!fs.existsSync(hasilPdf)) {
      throw errorHttp(422, 'Dokumen Office tidak menghasilkan halaman yang dapat dicetak');
    }
    return await hitungHalamanPdf(hasilPdf);
  } finally {
    await fs.promises.rm(direktoriSementara, { recursive: true, force: true });
  }
}

async function hitungHalamanFile(lokasi, namaFile) {
  const ekstensi = path.extname(namaFile).toLowerCase();
  if (ekstensi === '.pdf') return hitungHalamanPdf(lokasi);
  if (EKSTENSI_GAMBAR.has(ekstensi)) return hitungHalamanGambar(lokasi, ekstensi);
  if (EKSTENSI_OFFICE.has(ekstensi)) {
    if (process.env.VERCEL) {
      throw errorHttp(400, 'Vercel hanya menerima PDF atau gambar. Ubah dokumen Office menjadi PDF sebelum diunggah.');
    }
    return hitungHalamanOffice(lokasi, ekstensi);
  }
  throw errorHttp(400, 'Format file tidak didukung untuk menghitung halaman');
}

async function hitungHalamanSemua(files) {
  const jumlahWorker = Math.min(2, files.length);
  const hasil = new Array(files.length);
  let indeksBerikutnya = 0;
  let galatPertama;

  await Promise.all(Array.from({ length: jumlahWorker }, async () => {
    while (!galatPertama) {
      const indeks = indeksBerikutnya;
      indeksBerikutnya += 1;
      if (indeks >= files.length) return;

      try {
        hasil[indeks] = await hitungHalamanFile(files[indeks].path, files[indeks].originalname);
      } catch (error) {
        galatPertama = error;
      }
    }
  }));

  if (galatPertama) throw galatPertama;
  return hasil;
}

module.exports = { hitungHalamanFile, hitungHalamanSemua };
