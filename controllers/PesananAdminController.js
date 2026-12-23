const mongoose = require('mongoose');
const PesananPrint = require('../models/PesananPrintModel');
const TarifPrint = require('../models/TarifPrintModel');
const LogPenjualan = require('../models/LogPenjualanModel');
const { ensureDefaultStock } = require('../services/InventarisSeedService');
const { hitungKebutuhanStok, kurangiStok } = require('../services/KonsumsiStokService');
const { errorHttp } = require('../middlewares/errorHandler');
const { hapusFileTersimpan, simpanBerkasUpload } = require('../services/fileStorageService');
const { hapusBerkasPesanan } = require('../middlewares/uploadPesanan');
const {
  buatKodePesanan,
  formatPesanan,
  hitungTotal,
  ambilRincian,
  ambilSpesifikasi,
  simpanMetadataFile,
  WHATSAPP_PATTERN,
} = require('../services/PesananPrintService');

exports.createOffline = async (req, res) => {
  let body = req.body;
  if (typeof req.body.order === 'string') {
    try {
      body = JSON.parse(req.body.order);
    } catch {
      throw errorHttp(400, 'Data pesanan tidak valid');
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw errorHttp(400, 'Data pesanan tidak valid');
  }
  const legacyRequest = !Object.prototype.hasOwnProperty.call(body, 'jenis_pesanan');
  const jenisPesanan = body.jenis_pesanan || (req.files?.length ? 'soft_file' : 'hard_file');
  if (!legacyRequest && !['soft_file', 'hard_file'].includes(jenisPesanan)) {
    throw errorHttp(400, 'Jenis pesanan harus soft file atau hard file');
  }
  if (!legacyRequest && jenisPesanan === 'soft_file' && !req.files?.length) {
    throw errorHttp(400, 'Unggah minimal satu file untuk pesanan soft file');
  }
  if (!legacyRequest && jenisPesanan === 'hard_file' && req.files?.length) {
    throw errorHttp(400, 'Pesanan hard file tidak menerima unggahan file');
  }
  if (!legacyRequest && jenisPesanan === 'hard_file' && body.rincian_layanan?.some((item) => item.kode_layanan === 'print')) {
    throw errorHttp(400, 'Layanan Print tidak tersedia untuk pesanan hard file');
  }
  if (typeof body.nama_pelanggan !== 'string' || !body.nama_pelanggan.trim()
    || body.nama_pelanggan.trim().length > 100) {
    throw errorHttp(400, 'Nama pelanggan wajib diisi (maksimal 100 karakter)');
  }
  if (body.no_whatsapp && (typeof body.no_whatsapp !== 'string'
    || !WHATSAPP_PATTERN.test(body.no_whatsapp.trim()))) {
    throw errorHttp(400, 'Nomor WhatsApp tidak valid');
  }
  try {
    const tarif = await TarifPrint.getOrCreateDefault();
    const rincian_layanan = ambilRincian(body, tarif, req.files?.length);
    const spesifikasi = rincian_layanan.some((item) => item.spesifikasi)
      ? undefined
      : ambilSpesifikasi(body, tarif);
    const total_biaya = hitungTotal(rincian_layanan, spesifikasi, tarif);
    const catatan = body.catatan ?? '';
    if (typeof catatan !== 'string' || catatan.length > 1000) {
      throw errorHttp(400, 'Catatan maksimal 1000 karakter');
    }
    if (typeof body.sudah_dibayar !== 'boolean') {
      throw errorHttp(400, 'Tentukan apakah pembayaran tunai sudah diterima');
    }

    for (const file of req.files || []) await simpanBerkasUpload(file);
    const lunas = body.sudah_dibayar;
    const order = await PesananPrint.create({
      kode_pesanan: await buatKodePesanan(),
      nama_pelanggan: body.nama_pelanggan.trim(),
      no_whatsapp: body.no_whatsapp?.trim() || '',
      rincian_layanan,
      spesifikasi,
      catatan: catatan.trim(),
      berkas: (req.files || []).map(simpanMetadataFile),
      total_biaya,
      metode_pembayaran: 'tunai',
      sumber_pesanan: 'toko',
      jenis_pesanan: jenisPesanan,
      status_pembayaran: lunas ? 'lunas' : 'belum_dibayar',
      status: 'belum_dikerjakan',
    });
    res.status(201).json(formatPesanan(order));
  } catch (error) {
    await hapusBerkasPesanan(req.files);
    throw error;
  }
};

exports.updatePembayaran = async (req, res) => {
  const { keputusan } = req.body;
  if (!['konfirmasi', 'tolak'].includes(keputusan)) {
    throw errorHttp(400, 'Keputusan pembayaran tidak valid');
  }
  const pesanan = await PesananPrint.findById(req.params.id);
  if (!pesanan) throw errorHttp(404, 'Pesanan tidak ditemukan');
  if (keputusan === 'konfirmasi' && pesanan.sumber_pesanan === 'toko'
    && pesanan.metode_pembayaran === 'tunai' && pesanan.status_pembayaran === 'belum_dibayar') {
    pesanan.status_pembayaran = 'lunas';
    await pesanan.save();
    res.json(formatPesanan(pesanan));
    return;
  }
  if (!pesanan.bukti_pembayaran) throw errorHttp(409, 'Pesanan belum memiliki bukti pembayaran');
  if (pesanan.status_pembayaran !== 'menunggu_verifikasi') {
    throw errorHttp(409, 'Tidak ada pembayaran yang menunggu verifikasi');
  }

  pesanan.status_pembayaran = keputusan === 'konfirmasi' ? 'lunas' : 'ditolak';
  await pesanan.save();
  res.json(formatPesanan(pesanan));
};

exports.updateStatus = async (req, res) => {
  const statusDiizinkan = ['sedang_dikerjakan', 'selesai'];
  if (!statusDiizinkan.includes(req.body.status)) {
    throw errorHttp(400, 'Status pesanan tidak valid');
  }
  const pesanan = await PesananPrint.findById(req.params.id);
  if (!pesanan) throw errorHttp(404, 'Pesanan tidak ditemukan');
  const validasiTransisi = (order) => {
    if (order.status_pembayaran !== 'lunas') {
      throw errorHttp(409, 'Pembayaran harus dikonfirmasi sebelum pesanan diproses');
    }
    const statusSaatIni = ['diproses', 'sedang_dikerjakan'].includes(order.status) ? 'sedang_dikerjakan'
      : ['diambil', 'selesai'].includes(order.status) ? 'selesai'
        : 'belum_dikerjakan';
    if (req.body.status === 'sedang_dikerjakan') {
      if (statusSaatIni !== 'belum_dikerjakan') {
        throw errorHttp(409, 'Pesanan hanya dapat mulai dikerjakan dari status belum dikerjakan');
      }
      if (order.sumber_pesanan !== 'toko' && !order.bukti_pembayaran) {
        throw errorHttp(409, 'Periksa bukti pembayaran pelanggan sebelum mulai mengerjakan');
      }
    } else if (statusSaatIni !== 'sedang_dikerjakan') {
      throw errorHttp(409, 'Pesanan harus berstatus sedang dikerjakan sebelum ditandai selesai');
    }
  };

  validasiTransisi(pesanan);
  if (req.body.status === 'sedang_dikerjakan') {
    pesanan.status = req.body.status;
    await pesanan.save();
    res.json(formatPesanan(pesanan));
    return;
  }

  const kebutuhanStok = hitungKebutuhanStok(pesanan);
  if (kebutuhanStok.length) await ensureDefaultStock();
  const session = await mongoose.startSession();
  let response;
  try {
    await session.withTransaction(async () => {
      let orderQuery = PesananPrint.findById(req.params.id);
      if (typeof orderQuery.session === 'function') orderQuery = orderQuery.session(session);
      if (typeof orderQuery.populate === 'function') {
        orderQuery = orderQuery.populate('layanan').populate('rincian_layanan.layanan');
      }
      const currentOrder = await orderQuery;
      if (!currentOrder) throw errorHttp(404, 'Pesanan tidak ditemukan');
      validasiTransisi(currentOrder);

      const currentRequirements = hitungKebutuhanStok(currentOrder);
      if (currentRequirements.length) await kurangiStok(currentRequirements, session, currentOrder);
      currentOrder.status = 'selesai';
      currentOrder.selesai_pada = new Date();
      await currentOrder.save({ session });
      await LogPenjualan.create([{
        pesanan: currentOrder._id,
        kode_pesanan: currentOrder.kode_pesanan,
        nama_pelanggan: currentOrder.nama_pelanggan,
        total_biaya: currentOrder.total_biaya || 0,
        sumber_pesanan: currentOrder.sumber_pesanan,
        selesai_pada: currentOrder.selesai_pada,
        rincian_layanan: (currentOrder.rincian_layanan || []).map((line) => ({
          nama_layanan: line.nama_layanan || line.kode_layanan || line.layanan?.nama,
          jumlah_halaman: line.jumlah_halaman,
          jumlah_rangkap: line.jumlah_rangkap,
        })),
      }], { session });
      response = formatPesanan(currentOrder);
    });
  } finally {
    await session.endSession();
  }
  res.json(response);
};

exports.updateDetails = async (req, res) => {
  const { nama_pelanggan, no_whatsapp, catatan } = req.body;
  if (nama_pelanggan !== undefined
    && (typeof nama_pelanggan !== 'string' || !nama_pelanggan.trim() || nama_pelanggan.trim().length > 100)) {
    throw errorHttp(400, 'Nama pelanggan tidak valid');
  }
  if (no_whatsapp !== undefined && no_whatsapp !== ''
    && (typeof no_whatsapp !== 'string' || !WHATSAPP_PATTERN.test(no_whatsapp.trim()))) {
    throw errorHttp(400, 'Nomor WhatsApp tidak valid');
  }
  if (catatan !== undefined && (typeof catatan !== 'string' || catatan.length > 1000)) {
    throw errorHttp(400, 'Catatan maksimal 1000 karakter');
  }
  const pesanan = await PesananPrint.findById(req.params.id);
  if (!pesanan) throw errorHttp(404, 'Pesanan tidak ditemukan');
  if (nama_pelanggan !== undefined) pesanan.nama_pelanggan = nama_pelanggan.trim();
  if (no_whatsapp !== undefined) pesanan.no_whatsapp = no_whatsapp.trim();
  if (catatan !== undefined) pesanan.catatan = catatan.trim();
  await pesanan.save();
  res.json(formatPesanan(pesanan));
};

exports.remove = async (req, res) => {
  const pesanan = await PesananPrint.findById(req.params.id);
  if (!pesanan) throw errorHttp(404, 'Pesanan tidak ditemukan');
  const berkas = [...pesanan.berkas];
  if (pesanan.bukti_pembayaran) berkas.push(pesanan.bukti_pembayaran);
  await Promise.all(berkas.map((file) => hapusFileTersimpan(file.kunci_simpan)));
  await pesanan.deleteOne();
  res.status(204).send();
};
