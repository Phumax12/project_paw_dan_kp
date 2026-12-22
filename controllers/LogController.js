const PesananPrint = require('../models/PesananPrintModel');
const PergerakanStok = require('../models/PergerakanStokModel');
const LogPenjualan = require('../models/LogPenjualanModel');
const { errorHttp } = require('../middlewares/errorHandler');

const TIME_ZONE = 'Asia/Jakarta';
const OFFSET_MS = 7 * 60 * 60 * 1000;
const PAGE_SIZE = 20;
const PERIODS = {
  harian: { unit: 'hour', dateUnit: 'day', format: '%H' },
  bulanan: { unit: 'day', dateUnit: 'month', format: '%d' },
  tahunan: { unit: 'month', dateUnit: 'year', format: '%m' },
};

function localToday() {
  const date = new Date(Date.now() + OFFSET_MS);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function parsePeriodRange(period, value) {
  if (!PERIODS[period]) throw errorHttp(400, 'Periode log tidak valid');
  const today = localToday();
  const selected = value || (period === 'harian' ? today : period === 'bulanan' ? today.slice(0, 7) : today.slice(0, 4));
  let year;
  let month;
  let day;

  if (period === 'harian') {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(selected);
    if (!match) throw errorHttp(400, 'Tanggal log tidak valid');
    [, year, month, day] = match.map((part) => Number(part));
    const check = new Date(Date.UTC(year, month - 1, day));
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
      throw errorHttp(400, 'Tanggal log tidak valid');
    }
  } else if (period === 'bulanan') {
    const match = /^(\d{4})-(\d{2})$/.exec(selected);
    if (!match) throw errorHttp(400, 'Bulan log tidak valid');
    [, year, month] = match.map((part) => Number(part));
    if (month < 1 || month > 12) throw errorHttp(400, 'Bulan log tidak valid');
  } else {
    if (!/^\d{4}$/.test(selected)) throw errorHttp(400, 'Tahun log tidak valid');
    year = Number(selected);
  }

  const startDate = period === 'harian'
    ? Date.UTC(year, month - 1, day)
    : period === 'bulanan'
      ? Date.UTC(year, month - 1, 1)
      : Date.UTC(year, 0, 1);
  const endDate = period === 'harian'
    ? startDate + 24 * 60 * 60 * 1000
    : period === 'bulanan'
      ? Date.UTC(year, month, 1)
      : Date.UTC(year + 1, 0, 1);

  return {
    value: selected,
    start: new Date(startDate - OFFSET_MS),
    end: new Date(endDate - OFFSET_MS),
  };
}

function readPage(value, label) {
  const page = Number(value || 1);
  if (!Number.isSafeInteger(page) || page < 1) throw errorHttp(400, `${label} tidak valid`);
  return page;
}

exports.read = async (req, res) => {
  const period = req.query.periode || 'harian';
  const settings = PERIODS[period];
  if (!settings) throw errorHttp(400, 'Periode log tidak valid');
  const range = parsePeriodRange(period, req.query.nilai);
  const salesPage = readPage(req.query.halaman, 'Halaman penjualan');
  const movementPage = readPage(req.query.halaman_pergerakan, 'Halaman pergerakan stok');
  const skipSales = (salesPage - 1) * PAGE_SIZE;
  const skipMovements = (movementPage - 1) * PAGE_SIZE;

  const legacySales = [
    { $match: { status: { $in: ['selesai', 'diambil'] } } },
    { $addFields: { tanggal_selesai: { $ifNull: ['$selesai_pada', '$updatedAt'] } } },
    { $match: { tanggal_selesai: { $gte: range.start, $lt: range.end } } },
    {
      $lookup: {
        from: LogPenjualan.collection.name,
        localField: '_id',
        foreignField: 'pesanan',
        as: 'snapshot_log',
      },
    },
    { $match: { snapshot_log: { $eq: [] } } },
    {
      $project: {
        kode_pesanan: 1,
        nama_pelanggan: 1,
        total_biaya: 1,
        tanggal_selesai: 1,
        rincian_layanan: 1,
        spesifikasi: 1,
        sumber_pesanan: 1,
      },
    },
  ];
  const salesResultPromise = LogPenjualan.aggregate([
    { $addFields: { tanggal_selesai: '$selesai_pada' } },
    { $match: { tanggal_selesai: { $gte: range.start, $lt: range.end } } },
    {
      $project: {
        kode_pesanan: 1,
        nama_pelanggan: 1,
        total_biaya: 1,
        tanggal_selesai: 1,
        rincian_layanan: 1,
        sumber_pesanan: 1,
      },
    },
    { $unionWith: { coll: PesananPrint.collection.name, pipeline: legacySales } },
    {
      $facet: {
        summary: [{
          $group: {
            _id: null,
            jumlah_pesanan: { $sum: 1 },
            omzet: { $sum: { $ifNull: ['$total_biaya', 0] } },
          },
        }],
        chart: [
          {
            $group: {
              _id: { $dateToString: { date: '$tanggal_selesai', format: settings.format, timezone: TIME_ZONE } },
              jumlah_pesanan: { $sum: 1 },
              omzet: { $sum: { $ifNull: ['$total_biaya', 0] } },
            },
          },
          { $sort: { _id: 1 } },
        ],
        data: [
          { $sort: { tanggal_selesai: -1, _id: -1 } },
          { $skip: skipSales },
          { $limit: PAGE_SIZE },
          {
            $project: {
              kode_pesanan: 1,
              nama_pelanggan: 1,
              total_biaya: 1,
              tanggal_selesai: 1,
              rincian_layanan: 1,
              spesifikasi: 1,
              sumber_pesanan: 1,
            },
          },
        ],
        total: [{ $count: 'jumlah' }],
      },
    },
  ]);

  const movementResultPromise = PergerakanStok.aggregate([
    { $match: { createdAt: { $gte: range.start, $lt: range.end } } },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: { arah: '$arah', satuan: '$satuan' },
              jumlah: { $sum: '$jumlah' },
              transaksi: { $sum: 1 },
            },
          },
          { $sort: { '_id.satuan': 1, '_id.arah': 1 } },
        ],
        data: [
          { $sort: { createdAt: -1, _id: -1 } },
          { $skip: skipMovements },
          { $limit: PAGE_SIZE },
        ],
        total: [{ $count: 'jumlah' }],
      },
    },
  ]);

  const [salesResult, movementResult] = await Promise.all([salesResultPromise, movementResultPromise]);
  const sales = salesResult[0] || {};
  const movements = movementResult[0] || {};
  const summary = sales.summary?.[0] || { jumlah_pesanan: 0, omzet: 0 };

  res.json({
    periode: period,
    nilai: range.value,
    ringkasan: {
      jumlah_pesanan: summary.jumlah_pesanan || 0,
      omzet: summary.omzet || 0,
      stok: movements.summary || [],
    },
    grafik: sales.chart || [],
    penjualan: {
      data: sales.data || [],
      halaman: salesPage,
      total: sales.total?.[0]?.jumlah || 0,
      batas: PAGE_SIZE,
    },
    pergerakan_stok: {
      data: movements.data || [],
      halaman: movementPage,
      total: movements.total?.[0]?.jumlah || 0,
      batas: PAGE_SIZE,
    },
  });
};

exports.parsePeriodRange = parsePeriodRange;
