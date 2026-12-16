const path = require('node:path');
const Counter = require('../models/CounterModel');
const { DIREKTORI_UPLOAD } = require('../middlewares/uploadPesanan');
const { OPSI_DASAR } = require('../config/printCatalog');
const { errorHttp } = require('../middlewares/errorHandler');

const BATAS_HALAMAN = 10000;
const BATAS_RANGKAP = 1000;
const WHATSAPP_PATTERN = /^\+?[0-9][0-9\s()-]{7,19}$/;
const KUNCI_FILE_PATTERN = /^[a-f0-9]{40}$/;

const cekJumlah = (value, label, maksimum) => {
  if (typeof value !== 'number' && typeof value !== 'string') {
    throw errorHttp(400, `${label} tidak valid`);
  }
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > maksimum) {
    throw errorHttp(400, `${label} harus antara 1 dan ${maksimum}`);
  }
  return number;
};

function ambilRincian(body, tarif) {
  if (!Array.isArray(body.rincian_layanan) || body.rincian_layanan.length === 0) {
    throw errorHttp(400, 'Pilih minimal satu layanan');
  }
  if (body.rincian_layanan.length > tarif.layanan.length) {
    throw errorHttp(400, 'Jumlah jenis layanan melebihi batas');
  }

  const sudahDipilih = new Set();
  return body.rincian_layanan.map((item) => {
    if (!item || typeof item !== 'object') {
      throw errorHttp(400, 'Rincian layanan tidak valid');
    }
    const layananTerpilih = tarif.layanan.find((layanan) => layanan.kode === item.kode_layanan);
    if (!layananTerpilih) {
      throw errorHttp(400, 'Jenis layanan tidak valid');
    }
    if (sudahDipilih.has(item.kode_layanan)) {
      throw errorHttp(400, 'Jenis layanan yang sama tidak boleh dipilih dua kali');
    }
    sudahDipilih.add(item.kode_layanan);

    return {
      kode_layanan: item.kode_layanan,
      nama_layanan: layananTerpilih.nama,
      jumlah_halaman: cekJumlah(item.jumlah_halaman, 'Jumlah halaman', BATAS_HALAMAN),
      jumlah_rangkap: cekJumlah(item.jumlah_rangkap, 'Jumlah rangkap', BATAS_RANGKAP),
    };
  });
}

function ambilSpesifikasi(body, tarif) {
  if (!body.spesifikasi || typeof body.spesifikasi !== 'object') {
    throw errorHttp(400, 'Lengkapi pilihan spesifikasi cetak');
  }

  const spesifikasi = {};
  for (const grup of OPSI_DASAR) {
    const nilai = body.spesifikasi[grup.kode];
    if (!grup.pilihan.some((pilihan) => pilihan.kode === nilai)
      || !tarif.opsi.some((opsi) => opsi.kode === grup.kode && opsi.pilihan.some((pilihan) => pilihan.kode === nilai))) {
      throw errorHttp(400, `Pilihan ${grup.nama.toLowerCase()} tidak valid`);
    }
    spesifikasi[grup.kode] = nilai;
  }
  return spesifikasi;
}

function hitungTotal(rincian, spesifikasi, tarif) {
  let total = 0;
  let jumlahHalaman = 0;
  let jumlahRangkap = 0;

  for (const item of rincian) {
    const definisi = tarif.layanan.find((layanan) => layanan.kode === item.kode_layanan);
    if (!definisi || definisi.harga_per_unit <= 0) {
      throw errorHttp(409, `Tarif ${item.kode_layanan} belum diatur oleh admin`);
    }
    const unit = definisi.satuan === 'halaman'
      ? item.jumlah_halaman * item.jumlah_rangkap
      : item.jumlah_rangkap;
    total += definisi.harga_per_unit * unit;
    jumlahHalaman += item.jumlah_halaman * item.jumlah_rangkap;
    jumlahRangkap += item.jumlah_rangkap;
  }

  for (const grup of tarif.opsi) {
    const pilihanTerpilih = grup.pilihan.find((pilihan) => pilihan.kode === spesifikasi[grup.kode]);
    if (!pilihanTerpilih) throw errorHttp(400, `Tarif ${grup.nama} tidak ditemukan`);
    const unit = grup.basis === 'halaman' ? jumlahHalaman : jumlahRangkap;
    total += pilihanTerpilih.harga_tambahan * unit;
  }

  if (!Number.isSafeInteger(total) || total < 1) {
    throw errorHttp(409, 'Total pesanan tidak valid; periksa pengaturan tarif');
  }
  return total;
}

const buatKodePesanan = async () => {
  const tanggal = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const counter = await Counter.findOneAndUpdate(
    { _id: `pesanan-${tanggal}` },
    { $inc: { urutan: 1 } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  return `PSN-${tanggal}-${String(counter.urutan).padStart(4, '0')}`;
};

const simpanMetadataFile = (file) => ({
  nama_asli: path.basename(file.originalname),
  kunci_simpan: file.filename,
  mime_type: file.mimetype,
  ukuran_byte: file.size,
});

const lokasiFileSimpan = (key) => {
  if (typeof key !== 'string' || !KUNCI_FILE_PATTERN.test(key)) {
    throw errorHttp(404, 'File tidak ditemukan');
  }
  return path.join(DIREKTORI_UPLOAD, key);
};

function formatPesanan(pesanan) {
  const data = pesanan.toObject ? pesanan.toObject() : pesanan;
  if (data.status === 'diproses') data.status = 'sedang_dikerjakan';
  else if (['diterima', 'menunggu_pembayaran', 'menunggu_verifikasi', 'ditolak'].includes(data.status)
    || !data.status) data.status = 'belum_dikerjakan';
  else if (data.status === 'diambil') data.status = 'selesai';
  if ((!data.rincian_layanan || data.rincian_layanan.length === 0) && data.layanan) {
    data.rincian_layanan = [{ layanan: data.layanan, jumlah: data.jumlah }];
  }
  return data;
}

const filterMilikPengguna = (req) => (['admin', 'pegawai'].includes(req.user.role)
  ? { _id: req.params.id }
  : { _id: req.params.id, pemilik: req.user.id });

module.exports = {
  buatKodePesanan,
  filterMilikPengguna,
  formatPesanan,
  hitungTotal,
  KUNCI_FILE_PATTERN,
  lokasiFileSimpan,
  ambilRincian,
  ambilSpesifikasi,
  simpanMetadataFile,
  WHATSAPP_PATTERN,
};
