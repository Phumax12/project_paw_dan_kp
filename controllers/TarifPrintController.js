const TarifPrint = require('../models/TarifPrintModel');
const PesananPrint = require('../models/PesananPrintModel');
const { DEFAULT_TARIF, metodePembayaran } = require('../config/printCatalog');
const { errorHttp } = require('../middlewares/errorHandler');

const KODE_LAYANAN_PATTERN = /^[a-z0-9][a-z0-9_-]{1,39}$/;
const hargaValid = (harga) => (
  (typeof harga === 'number' || (typeof harga === 'string' && harga.trim() !== ''))
  && Number.isSafeInteger(Number(harga))
  && Number(harga) >= 0
);

function validasiTarif(body) {
  if (!body || !Array.isArray(body.layanan) || !Array.isArray(body.opsi)
    || body.layanan.length < 1 || body.layanan.length > 30) {
    throw errorHttp(400, 'Format pengaturan tarif tidak valid');
  }

  const kodeTerpakai = new Set();
  const namaTerpakai = new Set();
  const layanan = body.layanan.map((input) => {
    const namaNormal = typeof input?.nama === 'string' ? input.nama.trim().toLowerCase() : '';
    if (!input || typeof input !== 'object'
      || typeof input.kode !== 'string' || !KODE_LAYANAN_PATTERN.test(input.kode)
      || typeof input.nama !== 'string' || !input.nama.trim() || input.nama.trim().length > 80
      || !['halaman', 'rangkap'].includes(input.satuan)
      || !hargaValid(input.harga_per_unit)
      || kodeTerpakai.has(input.kode) || namaTerpakai.has(namaNormal)) {
      throw errorHttp(400, 'Data layanan atau tarif tidak valid');
    }
    kodeTerpakai.add(input.kode);
    namaTerpakai.add(namaNormal);
    return {
      kode: input.kode,
      nama: input.nama.trim(),
      satuan: input.satuan,
      harga_per_unit: Number(input.harga_per_unit),
    };
  });

  const opsi = DEFAULT_TARIF.opsi.map((defaultOpsi) => {
    const input = body.opsi.find((item) => item && item.kode === defaultOpsi.kode);
    if (!input || !Array.isArray(input.pilihan)) {
      throw errorHttp(400, `Tarif ${defaultOpsi.nama} tidak lengkap`);
    }
    return {
      ...defaultOpsi,
      pilihan: defaultOpsi.pilihan.map((defaultPilihan) => {
        const pilihan = input.pilihan.find((item) => item && item.kode === defaultPilihan.kode);
        if (!pilihan || !hargaValid(pilihan.harga_tambahan)) {
          throw errorHttp(400, `Tarif ${defaultPilihan.nama} tidak valid`);
        }
        return { ...defaultPilihan, harga_tambahan: Number(pilihan.harga_tambahan) };
      }),
    };
  });

  return { layanan, opsi };
}

const kodeDariNama = (nama) => nama.normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '_')
  .replace(/^_+|_+$/g, '')
  .slice(0, 40);

function dataLayanan(body, kode) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || typeof body.nama !== 'string' || !body.nama.trim() || body.nama.trim().length > 80
    || !['halaman', 'rangkap'].includes(body.satuan)
    || !hargaValid(body.harga_per_unit)) {
    throw errorHttp(400, 'Nama, satuan, dan tarif layanan harus valid');
  }
  const code = kode || kodeDariNama(body.nama);
  if (!KODE_LAYANAN_PATTERN.test(code)) {
    throw errorHttp(400, 'Nama layanan perlu memuat minimal dua karakter huruf atau angka');
  }
  return { kode: code, nama: body.nama.trim(), satuan: body.satuan, harga_per_unit: Number(body.harga_per_unit) };
}

exports.get = async (req, res) => {
  const tarif = await TarifPrint.getOrCreateDefault();
  res.json({
    layanan: tarif.layanan,
    opsi: tarif.opsi,
    pembayaran: metodePembayaran(),
  });
};

exports.update = async (req, res) => {
  const perubahan = validasiTarif(req.body);
  const tarif = await TarifPrint.findOneAndUpdate(
    { kunci: 'utama' },
    { $set: perubahan, $setOnInsert: { kunci: 'utama' } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );
  res.json({
    layanan: tarif.layanan,
    opsi: tarif.opsi,
    pembayaran: metodePembayaran(),
  });
};

exports.createService = async (req, res) => {
  const service = dataLayanan(req.body);
  const tariff = await TarifPrint.getOrCreateDefault();
  if (tariff.layanan.length >= 30) throw errorHttp(409, 'Maksimal 30 layanan dapat dikelola');
  if (tariff.layanan.some((item) => item.kode === service.kode
    || item.nama.toLowerCase() === service.nama.toLowerCase())) {
    throw errorHttp(409, 'Kode atau nama layanan sudah digunakan');
  }
  tariff.layanan.push(service);
  await tariff.save();
  res.status(201).json(service);
};

exports.updateService = async (req, res) => {
  const tariff = await TarifPrint.getOrCreateDefault();
  const index = tariff.layanan.findIndex((item) => item.kode === req.params.kode);
  if (index < 0) throw errorHttp(404, 'Layanan tidak ditemukan');
  const service = dataLayanan(req.body, req.params.kode);
  if (tariff.layanan.some((item, itemIndex) => itemIndex !== index
    && item.nama.toLowerCase() === service.nama.toLowerCase())) {
    throw errorHttp(409, 'Nama layanan sudah digunakan');
  }
  tariff.set('layanan', tariff.layanan.map((item, itemIndex) => (itemIndex === index ? service : item)));
  await tariff.save();
  res.json(service);
};

exports.removeService = async (req, res) => {
  const tariff = await TarifPrint.getOrCreateDefault();
  const service = tariff.layanan.find((item) => item.kode === req.params.kode);
  if (!service) throw errorHttp(404, 'Layanan tidak ditemukan');
  if (tariff.layanan.length <= 1) throw errorHttp(409, 'Minimal harus tersedia satu layanan');
  if (await PesananPrint.exists({ 'rincian_layanan.kode_layanan': service.kode })) {
    throw errorHttp(409, 'Layanan masih tercatat di pesanan dan tidak dapat dihapus');
  }
  tariff.layanan = tariff.layanan.filter((item) => item.kode !== service.kode);
  await tariff.save();
  res.status(204).send();
};
