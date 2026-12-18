const { pipeline } = require('node:stream/promises');
const PesananPrint = require('../models/PesananPrintModel');
const TarifPrint = require('../models/TarifPrintModel');
const User = require('../models/userModel');
const { hapusBerkasPesanan } = require('../middlewares/uploadPesanan');
const { errorHttp } = require('../middlewares/errorHandler');
const {
  ambilAliranBerkas,
  hapusFileTersimpan,
  simpanBerkasUpload,
} = require('../services/fileStorageService');
const penghitungHalaman = require('../services/PenghitungHalamanService');
const {
  buatKodePesanan,
  filterMilikPengguna,
  formatPesanan,
  hitungTotal,
  ambilRincian,
  ambilSpesifikasi,
  simpanMetadataFile,
  WHATSAPP_PATTERN,
} = require('../services/PesananPrintService');

exports.create = async (req, res) => {
  try {
    let body;
    try {
      body = JSON.parse(req.body.order || '{}');
    } catch {
      throw errorHttp(400, 'Data pesanan tidak valid');
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw errorHttp(400, 'Data pesanan tidak valid');
    }
    if (body.metode_pembayaran !== 'qris') {
      throw errorHttp(400, 'Saat ini hanya QRIS tersedia');
    }
    if (!req.files?.length) throw errorHttp(400, 'Unggah minimal satu file yang akan dicetak');

    const tarif = await TarifPrint.getOrCreateDefault();
    const rincianAwal = ambilRincian(body, tarif, req.files.length);
    const jumlahHalamanBerkas = await penghitungHalaman.hitungHalamanSemua(req.files);
    const rincian_layanan = rincianAwal.map((item) => ({
      ...item,
      jumlah_halaman: jumlahHalamanBerkas[item.berkas_index ?? 0],
    }));
    const spesifikasi = rincian_layanan.some((item) => item.spesifikasi)
      ? undefined
      : ambilSpesifikasi(body, tarif);
    const total_biaya = hitungTotal(rincian_layanan, spesifikasi, tarif);
    if (typeof body.catatan !== 'string' || body.catatan.length > 1000) {
      throw errorHttp(400, 'Catatan maksimal 1000 karakter');
    }
    const pelanggan = await User.findById(req.user.id).select('username no_whatsapp');
    if (!pelanggan) throw errorHttp(401, 'Akun pelanggan tidak ditemukan');
    if (!pelanggan.no_whatsapp) {
      if (typeof body.no_whatsapp !== 'string' || !WHATSAPP_PATTERN.test(body.no_whatsapp.trim())) {
        throw errorHttp(400, 'Lengkapi nomor WhatsApp akun terlebih dahulu');
      }
      pelanggan.no_whatsapp = body.no_whatsapp.trim();
      await pelanggan.save();
    }

    for (const file of req.files) {
      await simpanBerkasUpload(file);
    }

    const pesanan = await PesananPrint.create({
      kode_pesanan: await buatKodePesanan(),
      pemilik: pelanggan._id,
      nama_pelanggan: pelanggan.username,
      no_whatsapp: pelanggan.no_whatsapp,
      rincian_layanan,
      spesifikasi,
      catatan: body.catatan.trim(),
      berkas: req.files.map(simpanMetadataFile),
      total_biaya,
      metode_pembayaran: body.metode_pembayaran,
      status: 'belum_dikerjakan',
      status_pembayaran: 'belum_dibayar',
    });
    res.status(201).json(formatPesanan(pesanan));
  } catch (error) {
    await hapusBerkasPesanan(req.files);
    throw error;
  }
};

exports.analisisHalaman = async (req, res) => {
  try {
    if (!req.files?.length) throw errorHttp(400, 'Pilih file yang ingin dihitung halamannya');
    const jumlahHalaman = await penghitungHalaman.hitungHalamanSemua(req.files);
    res.json({
      files: req.files.map((file, index) => ({
        nama_asli: file.originalname,
        jumlah_halaman: jumlahHalaman[index],
      })),
    });
  } finally {
    await hapusBerkasPesanan(req.files);
  }
};

exports.getAll = async (req, res) => {
  const filter = ['admin', 'pegawai'].includes(req.user.role) ? {} : { pemilik: req.user.id };
  if (req.query.status) filter.status = String(req.query.status);
  const data = await PesananPrint.find(filter)
    .sort({ createdAt: -1 })
    .populate('rincian_layanan.layanan', 'nama harga_per_unit satuan')
    .populate('layanan', 'nama harga_per_unit satuan');
  res.json({ count: data.length, data: data.map(formatPesanan) });
};

exports.getById = async (req, res) => {
  const data = await PesananPrint.findOne(filterMilikPengguna(req))
    .populate('rincian_layanan.layanan', 'nama harga_per_unit satuan')
    .populate('layanan', 'nama harga_per_unit satuan');
  if (!data) throw errorHttp(404, 'Pesanan tidak ditemukan');
  res.json(formatPesanan(data));
};

exports.aksesPesanan = async (req, res, next) => {
  const pesanan = await PesananPrint.findOne(filterMilikPengguna(req));
  if (!pesanan) throw errorHttp(404, 'Pesanan tidak ditemukan');
  req.pesanan = pesanan;
  next();
};

exports.uploadBuktiPembayaran = async (req, res) => {
  let tersimpan = false;
  try {
    if (!req.file) throw errorHttp(400, 'Pilih file bukti pembayaran');
    const pesanan = req.pesanan;
    if (!pesanan) throw errorHttp(404, 'Pesanan tidak ditemukan');
    if (pesanan.status === 'diambil' || pesanan.status_pembayaran === 'lunas') {
      throw errorHttp(409, 'Pembayaran pesanan ini sudah dikonfirmasi');
    }
    if (pesanan.status_pembayaran === 'menunggu_verifikasi') {
      throw errorHttp(409, 'Bukti pembayaran sedang diperiksa admin');
    }

    const buktiLama = pesanan.bukti_pembayaran;
    await simpanBerkasUpload(req.file);
    pesanan.bukti_pembayaran = simpanMetadataFile(req.file);
    pesanan.status_pembayaran = 'menunggu_verifikasi';
    await pesanan.save();
    tersimpan = true;
    if (buktiLama?.kunci_simpan) {
      await hapusFileTersimpan(buktiLama.kunci_simpan);
    }
    res.json(formatPesanan(pesanan));
  } catch (error) {
    if (!tersimpan) await hapusBerkasPesanan(req.file ? [req.file] : []);
    throw error;
  }
};

exports.unduhFile = async (req, res) => {
  const pesanan = await PesananPrint.findOne(filterMilikPengguna(req));
  if (!pesanan) throw errorHttp(404, 'Pesanan tidak ditemukan');
  const file = req.path.endsWith('/bukti-pembayaran')
    ? pesanan.bukti_pembayaran
    : pesanan.berkas.id(req.params.fileId);
  if (!file) throw errorHttp(404, 'File tidak ditemukan');

  const { stream, contentType, contentLength } = await ambilAliranBerkas(file.kunci_simpan);
  if (contentType || file.mime_type) res.type(contentType || file.mime_type);
  if (contentLength) res.set('Content-Length', String(contentLength));
  res.attachment(file.nama_asli);
  await pipeline(stream, res);
};
