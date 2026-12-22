const test = require('node:test');
const assert = require('node:assert/strict');
const { DEFAULT_TARIF } = require('../config/printCatalog');

test('estimates per-service print options and preserves shared offline options', async () => {
  const { estimateTotal } = await import('../frontend/src/orderPricing.js');
  const defaultSpecs = Object.fromEntries(DEFAULT_TARIF.opsi.map((group) => [group.kode, group.pilihan[0].kode]));
  const colorLargeSpecs = { ...defaultSpecs, ukuran_kertas: 'a3', warna: 'warna' };
  const lines = [
    { kode_layanan: 'print', jumlah_halaman: 3, jumlah_rangkap: 2, spesifikasi: colorLargeSpecs },
  ];

  assert.equal(estimateTotal(lines, DEFAULT_TARIF), 12000);
  assert.equal(estimateTotal(lines.map(({ spesifikasi, ...line }) => line), DEFAULT_TARIF, defaultSpecs), 3000);
  assert.equal(estimateTotal([{
    kode_layanan: 'print',
    jumlah_halaman: 2,
    jumlah_rangkap: 1,
    jumlah_rangkap_fotokopi: 3,
    spesifikasi: { ...defaultSpecs, fotocopy: 'ya' },
  }], DEFAULT_TARIF), 2800);
});
