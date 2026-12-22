const test = require('node:test');
const assert = require('node:assert/strict');
const PergerakanStok = require('../models/PergerakanStokModel');
const LogPenjualan = require('../models/LogPenjualanModel');
const logController = require('../controllers/LogController');

test('builds Jakarta-local date ranges for daily, monthly, and yearly reports', () => {
  const daily = logController.parsePeriodRange('harian', '2026-12-22');
  assert.equal(daily.start.toISOString(), '2026-12-21T17:00:00.000Z');
  assert.equal(daily.end.toISOString(), '2026-12-22T17:00:00.000Z');

  const monthly = logController.parsePeriodRange('bulanan', '2026-02');
  assert.equal(monthly.start.toISOString(), '2026-01-31T17:00:00.000Z');
  assert.equal(monthly.end.toISOString(), '2026-02-28T17:00:00.000Z');

  const yearly = logController.parsePeriodRange('tahunan', '2026');
  assert.equal(yearly.start.toISOString(), '2025-12-31T17:00:00.000Z');
  assert.equal(yearly.end.toISOString(), '2026-12-31T17:00:00.000Z');
  assert.throws(() => logController.parsePeriodRange('harian', '2026-02-30'), /Tanggal log tidak valid/);
});

test('returns sales, revenue, and unit-specific stock movement totals', async (t) => {
  const originalSalesAggregate = LogPenjualan.aggregate;
  const originalMovementAggregate = PergerakanStok.aggregate;
  t.after(() => {
    LogPenjualan.aggregate = originalSalesAggregate;
    PergerakanStok.aggregate = originalMovementAggregate;
  });

  let salesPipeline;
  let movementPipeline;
  LogPenjualan.aggregate = async (pipeline) => {
    salesPipeline = pipeline;
    return [{
      summary: [{ jumlah_pesanan: 2, omzet: 75000 }],
      chart: [{ _id: '14', jumlah_pesanan: 2, omzet: 75000 }],
      data: [{ kode_pesanan: 'PSN-001', total_biaya: 75000 }],
      total: [{ jumlah: 2 }],
    }];
  };
  PergerakanStok.aggregate = async (pipeline) => {
    movementPipeline = pipeline;
    return [{
      summary: [
        { _id: { arah: 'masuk', satuan: 'lembar' }, jumlah: 100, transaksi: 1 },
        { _id: { arah: 'keluar', satuan: 'lembar' }, jumlah: 20, transaksi: 2 },
        { _id: { arah: 'keluar', satuan: 'roll' }, jumlah: 1, transaksi: 1 },
      ],
      data: [],
      total: [{ jumlah: 4 }],
    }];
  };

  let response;
  await logController.read(
    { query: { periode: 'bulanan', nilai: '2026-12', halaman: '1', halaman_pergerakan: '1' } },
    { json(data) { response = data; } },
  );

  assert.equal(response.ringkasan.jumlah_pesanan, 2);
  assert.equal(response.ringkasan.omzet, 75000);
  assert.equal(response.ringkasan.stok.length, 3);
  assert.equal(response.grafik[0]._id, '14');
  assert.equal(response.penjualan.total, 2);
  assert.equal(salesPipeline[1].$match.tanggal_selesai.$gte.toISOString(), '2026-11-30T17:00:00.000Z');
  assert.ok(salesPipeline[3].$unionWith);
  assert.ok(salesPipeline[3].$unionWith.pipeline.some((stage) => stage.$lookup?.from === LogPenjualan.collection.name));
  assert.ok(salesPipeline[3].$unionWith.pipeline.some((stage) => stage.$match?.snapshot_log?.$eq?.length === 0));
  assert.deepEqual(movementPipeline[0].$match.createdAt, {
    $gte: new Date('2026-11-30T17:00:00.000Z'),
    $lt: new Date('2026-12-31T17:00:00.000Z'),
  });
});
