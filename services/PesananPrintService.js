const path = require('node:path');
const Counter = require('../models/CounterModel');
const PesananPrint = require('../models/PesananPrintModel');
const { DIREKTORI_UPLOAD } = require('./fileStorageService');
const { OPSI_DASAR } = require('../config/printCatalog');
const { errorHttp } = require('../middlewares/errorHandler');

const BATAS_HALAMAN = 10000;
const BATAS_RANGKAP = 1000;
const WHATSAPP_PATTERN = /^\+?[0-9][0-9\s()-]{7,19}$/;
const KUNCI_FILE_PATTERN = /^(?:[a-f0-9]{40}|gfs_[a-f0-9]{24})$/;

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

function ambilRincian(body, tarif, jumlahBerkas) {
  if (!Array.isArray(body.rincian_layanan) || body.rincian_layanan.length === 0) {
    throw errorHttp(400, 'Pilih minimal satu layanan');
  }
  const memakaiAsosiasiBerkas = Number.isInteger(jumlahBerkas) && jumlahBerkas > 1;
  const jumlahMaksimumRincian = tarif.layanan.length * (memakaiAsosiasiBerkas ? jumlahBerkas : 1);
  if (body.rincian_layanan.length > jumlahMaksimumRincian) {
    throw errorHttp(400, 'Jumlah jenis layanan melebihi batas');
  }

  const memakaiSpesifikasiPerLayanan = body.rincian_layanan.some((item) => item
    && Object.prototype.hasOwnProperty.call(item, 'spesifikasi'));
  if (memakaiSpesifikasiPerLayanan && body.rincian_layanan.some((item) => !item
    || !Object.prototype.hasOwnProperty.call(item, 'spesifikasi'))) {
    throw errorHttp(400, 'Lengkapi pilihan spesifikasi untuk setiap layanan');
  }

  const sudahDipilih = new Set();
  const berkasDenganLayanan = new Set();
  const rincianLayanan = body.rincian_layanan.map((item) => {
    if (!item || typeof item !== 'object') {
      throw errorHttp(400, 'Rincian layanan tidak valid');
    }
    if (memakaiAsosiasiBerkas && (!Number.isInteger(item.berkas_index)
      || item.berkas_index < 0 || item.berkas_index >= jumlahBerkas)) {
      throw errorHttp(400, 'Setiap layanan harus terhubung dengan file yang valid');
    }
    if (!memakaiAsosiasiBerkas && item.berkas_index !== undefined
      && (!Number.isInteger(item.berkas_index) || item.berkas_index !== 0)) {
      throw errorHttp(400, 'Indeks file tidak valid');
    }
    const layananTerpilih = tarif.layanan.find((layanan) => layanan.kode === item.kode_layanan);
    if (!layananTerpilih) {
      throw errorHttp(400, 'Jenis layanan tidak valid');
    }
    const asosiasi = memakaiAsosiasiBerkas ? item.berkas_index : 'pesanan';
    const kunciPilihan = `${asosiasi}:${item.kode_layanan}`;
    if (sudahDipilih.has(kunciPilihan)) {
      throw errorHttp(400, 'Jenis layanan yang sama tidak boleh dipilih dua kali');
    }
    sudahDipilih.add(kunciPilihan);
    if (memakaiAsosiasiBerkas) berkasDenganLayanan.add(item.berkas_index);

    const rincian = {
      kode_layanan: item.kode_layanan,
      nama_layanan: layananTerpilih.nama,
      jumlah_halaman: cekJumlah(item.jumlah_halaman, 'Jumlah halaman', BATAS_HALAMAN),
      jumlah_rangkap: cekJumlah(item.jumlah_rangkap, 'Jumlah rangkap', BATAS_RANGKAP),
    };
    if (item.jumlah_rangkap_fotokopi !== undefined) {
      rincian.jumlah_rangkap_fotokopi = cekJumlah(item.jumlah_rangkap_fotokopi, 'Jumlah rangkap fotokopi', BATAS_RANGKAP);
    }
    if (Number.isInteger(item.berkas_index)) rincian.berkas_index = item.berkas_index;
    if (memakaiSpesifikasiPerLayanan) {
      rincian.spesifikasi = validasiSpesifikasi(item.spesifikasi, tarif);
    }
    return rincian;
  });
  if (memakaiAsosiasiBerkas && berkasDenganLayanan.size !== jumlahBerkas) {
    throw errorHttp(400, 'Pilih minimal satu layanan untuk setiap file');
  }
  return rincianLayanan;
}

function validasiSpesifikasi(nilaiSpesifikasi, tarif) {
  if (!nilaiSpesifikasi || typeof nilaiSpesifikasi !== 'object' || Array.isArray(nilaiSpesifikasi)) {
    throw errorHttp(400, 'Lengkapi pilihan spesifikasi cetak');
  }

  const spesifikasi = {};
  for (const grup of OPSI_DASAR) {
    const nilai = nilaiSpesifikasi[grup.kode];
    if (!grup.pilihan.some((pilihan) => pilihan.kode === nilai)
      || !tarif.opsi.some((opsi) => opsi.kode === grup.kode && opsi.pilihan.some((pilihan) => pilihan.kode === nilai))) {
      throw errorHttp(400, `Pilihan ${grup.nama.toLowerCase()} tidak valid`);
    }
    spesifikasi[grup.kode] = nilai;
  }
  return spesifikasi;
}

function ambilSpesifikasi(body, tarif) {
  return validasiSpesifikasi(body.spesifikasi, tarif);
}

function hitungTotal(rincian, spesifikasi, tarif) {
  let total = 0;

  for (const item of rincian) {
    const definisi = tarif.layanan.find((layanan) => layanan.kode === item.kode_layanan);
    if (!definisi || definisi.harga_per_unit <= 0) {
      throw errorHttp(409, `Tarif ${item.kode_layanan} belum diatur oleh admin`);
    }
    const unit = definisi.satuan === 'halaman'
      ? item.jumlah_halaman * item.jumlah_rangkap
      : item.jumlah_rangkap;
    total += definisi.harga_per_unit * unit;

    const spesifikasiItem = item.spesifikasi || spesifikasi;
    if (!spesifikasiItem) throw errorHttp(400, 'Lengkapi pilihan spesifikasi cetak');
    for (const grup of tarif.opsi) {
      const pilihanTerpilih = grup.pilihan.find((pilihan) => pilihan.kode === spesifikasiItem[grup.kode]);
      if (!pilihanTerpilih) throw errorHttp(400, `Tarif ${grup.nama} tidak ditemukan`);
      const unitOpsi = grup.kode === 'fotocopy'
        ? (spesifikasiItem.fotocopy === 'ya' ? item.jumlah_halaman * (item.jumlah_rangkap_fotokopi || 1) : 0)
        : grup.basis === 'halaman'
        ? item.jumlah_halaman * item.jumlah_rangkap
        : item.jumlah_rangkap;
      total += pilihanTerpilih.harga_tambahan * unitOpsi;
    }
  }

  if (!Number.isSafeInteger(total) || total < 1) {
    throw errorHttp(409, 'Total pesanan tidak valid; periksa pengaturan tarif');
  }
  return total;
}

const buatKodePesanan = async () => {
  while (true) {
    const counter = await Counter.findOneAndUpdate(
      { _id: 'pesanan-global' },
      { $inc: { urutan: 1 } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    const kodePesanan = `PSN-${String(counter.urutan).padStart(3, '0')}`;
    if (!await PesananPrint.exists({ kode_pesanan: kodePesanan })) return kodePesanan;
  }
};

const simpanMetadataFile = (file) => ({
  nama_asli: path.basename(file.originalname),
  kunci_simpan: file.storageKey || file.filename,
  mime_type: file.mimetype,
  ukuran_byte: file.size,
});

const lokasiFileSimpan = (key) => {
  if (typeof key !== 'string' || !/^[a-f0-9]{40}$/.test(key)) {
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
