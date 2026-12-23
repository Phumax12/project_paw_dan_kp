const test = require('node:test');
const assert = require('node:assert/strict');
const Counter = require('../models/CounterModel');
const PesananPrint = require('../models/PesananPrintModel');
const TarifPrint = require('../models/TarifPrintModel');
const User = require('../models/userModel');
const { DEFAULT_TARIF } = require('../config/printCatalog');
const { ambilRincian, hitungTotal } = require('../services/PesananPrintService');
const penghitungHalaman = require('../services/PenghitungHalamanService');
const pesananController = require('../controllers/PesananPrintController');
const pesananAdminController = require('../controllers/PesananAdminController');
const tarifController = require('../controllers/TarifPrintController');
const userManagement = require('../controllers/ManajemenPenggunaController');
const authController = require('../controllers/authController');
const inventoryController = require('../controllers/InventarisController');
const hanyaRole = require('../middlewares/hanyaRole');
const verifyToken = require('../middlewares/verifyToken');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

test('requires WhatsApp details for customer accounts', async () => {
  await new User({
    username: 'pelanggan',
    no_whatsapp: '+62 812-3456-7890',
    password: 'hashed-password',
  }).validate();
  await assert.rejects(
    new User({ username: 'pelanggan', password: 'hashed-password' }).validate(),
    /Nomor WhatsApp wajib diisi/,
  );
});

test('creates an owned order with an automatic code and server-calculated total', async (t) => {
  const originals = {
    counter: Counter.findOneAndUpdate,
    create: PesananPrint.create,
    exists: PesananPrint.exists,
    getTariff: TarifPrint.getOrCreateDefault,
    findUser: User.findById,
    countPages: penghitungHalaman.hitungHalamanSemua,
  };
  t.after(() => {
    Counter.findOneAndUpdate = originals.counter;
    PesananPrint.create = originals.create;
    PesananPrint.exists = originals.exists;
    TarifPrint.getOrCreateDefault = originals.getTariff;
    User.findById = originals.findUser;
    penghitungHalaman.hitungHalamanSemua = originals.countPages;
  });

  const tariff = {
    layanan: DEFAULT_TARIF.layanan.map((item) => ({
      ...item,
      harga_per_unit: item.kode === 'print' ? 500 : 1000,
    })),
    opsi: DEFAULT_TARIF.opsi,
  };
  const customer = { _id: 'customer-1', username: 'nina', no_whatsapp: '081234567890' };
  let saved;
  let counterFilter;
  Counter.findOneAndUpdate = async (filter) => {
    counterFilter = filter;
    return { urutan: 12 };
  };
  PesananPrint.exists = async () => null;
  PesananPrint.create = async (data) => {
    saved = data;
    return { toObject: () => ({ ...data }) };
  };
  TarifPrint.getOrCreateDefault = async () => tariff;
  User.findById = () => ({ select: async () => customer });
  penghitungHalaman.hitungHalamanSemua = async () => [4];

  const response = {
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  };
  await pesananController.create({
    user: { id: customer._id, role: 'user' },
    body: {
      order: JSON.stringify({
        rincian_layanan: [{ kode_layanan: 'print', jumlah_halaman: 1, jumlah_rangkap: 2 }],
        spesifikasi: Object.fromEntries(DEFAULT_TARIF.opsi.map((item) => [item.kode, item.pilihan[0].kode])),
        catatan: 'Cetak dengan rapi',
        metode_pembayaran: 'qris',
      }),
    },
    files: [{
      originalname: 'dokumen.pdf',
      filename: 'a'.repeat(40),
      mimetype: 'application/pdf',
      size: 2048,
    }],
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(saved.kode_pesanan, 'PSN-012');
  assert.deepEqual(counterFilter, { _id: 'pesanan-global' });
  assert.equal(saved.pemilik, customer._id);
  assert.equal(saved.total_biaya, 4000);
  assert.equal(saved.rincian_layanan[0].jumlah_halaman, 4);
  assert.equal(saved.status, 'belum_dikerjakan');
  assert.equal(saved.berkas[0].nama_asli, 'dokumen.pdf');
});

test('skips short order codes that already exist in legacy orders', async (t) => {
  const originalCounter = Counter.findOneAndUpdate;
  const originalExists = PesananPrint.exists;
  t.after(() => {
    Counter.findOneAndUpdate = originalCounter;
    PesananPrint.exists = originalExists;
  });

  let urutan = 0;
  Counter.findOneAndUpdate = async () => ({ urutan: ++urutan });
  PesananPrint.exists = async ({ kode_pesanan }) => kode_pesanan === 'PSN-001';

  assert.equal(await require('../services/PesananPrintService').buatKodePesanan(), 'PSN-002');
});

test('rejects new orders using payment methods other than QRIS', async () => {
  const response = {
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  };

  await assert.rejects(
    pesananController.create({
      body: { order: JSON.stringify({ metode_pembayaran: 'transfer_bank' }) },
      files: [],
    }, response),
    /Saat ini hanya QRIS tersedia/,
  );
});

test('stores and prices print specifications independently for each service', async () => {
  const defaultSpecs = Object.fromEntries(DEFAULT_TARIF.opsi.map((group) => [group.kode, group.pilihan[0].kode]));
  const colorLargeSpecs = { ...defaultSpecs, ukuran_kertas: 'a3', warna: 'warna' };
  const rincian = ambilRincian({
    rincian_layanan: [
      { kode_layanan: 'print', jumlah_halaman: 3, jumlah_rangkap: 2, spesifikasi: colorLargeSpecs },
    ],
  }, DEFAULT_TARIF);

  assert.equal(hitungTotal(rincian, undefined, DEFAULT_TARIF), 12000);
  const photocopyDetails = ambilRincian({
    rincian_layanan: [{
      kode_layanan: 'print',
      jumlah_halaman: 2,
      jumlah_rangkap: 1,
      jumlah_rangkap_fotokopi: 3,
      spesifikasi: { ...defaultSpecs, fotocopy: 'ya' },
    }],
  }, DEFAULT_TARIF);
  assert.equal(hitungTotal(photocopyDetails, undefined, DEFAULT_TARIF), 2800);
  const order = new PesananPrint({
    kode_pesanan: 'PSN-20261216-0001',
    nama_pelanggan: 'Nina',
    rincian_layanan: rincian,
  });
  await order.validate();
  assert.equal(order.rincian_layanan[0].spesifikasi.warna, 'warna');
});

test('associates services with files and permits a service once per file', async () => {
  const defaultSpecs = Object.fromEntries(DEFAULT_TARIF.opsi.map((group) => [group.kode, group.pilihan[0].kode]));
  const rincian = ambilRincian({
    rincian_layanan: [
      { kode_layanan: 'print', berkas_index: 0, jumlah_halaman: 2, jumlah_rangkap: 1, spesifikasi: defaultSpecs },
      { kode_layanan: 'print', berkas_index: 1, jumlah_halaman: 3, jumlah_rangkap: 2, spesifikasi: defaultSpecs },
    ],
  }, DEFAULT_TARIF, 2);

  assert.deepEqual(rincian.map((item) => item.berkas_index), [0, 1]);
  assert.equal(
    hitungTotal(rincian, undefined, DEFAULT_TARIF),
    rincian.reduce((total, item) => total + hitungTotal([item], undefined, DEFAULT_TARIF), 0),
  );
  const order = new PesananPrint({
    kode_pesanan: 'PSN-20261216-0002',
    nama_pelanggan: 'Nina',
    berkas: [
      { nama_asli: 'satu.pdf', kunci_simpan: 'a'.repeat(40), mime_type: 'application/pdf', ukuran_byte: 1 },
      { nama_asli: 'dua.pdf', kunci_simpan: 'b'.repeat(40), mime_type: 'application/pdf', ukuran_byte: 1 },
    ],
    rincian_layanan: rincian,
  });
  await order.validate();
  assert.equal(order.rincian_layanan[1].berkas_index, 1);
  assert.throws(() => ambilRincian({
    rincian_layanan: [
      { kode_layanan: 'print', berkas_index: 0, jumlah_halaman: 1, jumlah_rangkap: 1, spesifikasi: defaultSpecs },
      { kode_layanan: 'print', berkas_index: 0, jumlah_halaman: 1, jumlah_rangkap: 1, spesifikasi: defaultSpecs },
    ],
  }, DEFAULT_TARIF, 2), /Jenis layanan yang sama tidak boleh dipilih dua kali/);
  assert.throws(() => ambilRincian({
    rincian_layanan: [
      { kode_layanan: 'print', berkas_index: 0, jumlah_halaman: 1, jumlah_rangkap: 1, spesifikasi: defaultSpecs },
    ],
  }, DEFAULT_TARIF, 2), /Pilih minimal satu layanan untuk setiap file/);
});

test('customer order list is scoped to the authenticated account', async (t) => {
  const originalFind = PesananPrint.find;
  t.after(() => { PesananPrint.find = originalFind; });
  let filter;
  PesananPrint.find = (value) => {
    filter = value;
    return {
      sort() { return this; },
      populate() { return this; },
      then(resolve, reject) { return Promise.resolve([]).then(resolve, reject); },
    };
  };

  await pesananController.getAll(
    { user: { id: 'customer-9', role: 'user' }, query: {} },
    { json() {} },
  );
  assert.deepEqual(filter, { pemilik: 'customer-9' });
});

test('payment confirmation does not start work and production advances through three ordered states', async (t) => {
  const mongoose = require('mongoose');
  const LogPenjualan = require('../models/LogPenjualanModel');
  const originalFindById = PesananPrint.findById;
  const originalStartSession = mongoose.startSession;
  const originalSalesCreate = LogPenjualan.create;
  t.after(() => {
    PesananPrint.findById = originalFindById;
    mongoose.startSession = originalStartSession;
    LogPenjualan.create = originalSalesCreate;
  });
  LogPenjualan.create = async () => [];
  mongoose.startSession = async () => ({
    async withTransaction(callback) { return callback(); },
    async endSession() {},
  });

  const order = {
    status: 'menunggu_verifikasi',
    status_pembayaran: 'menunggu_verifikasi',
    bukti_pembayaran: { nama_asli: 'transfer.png' },
    async save() {},
    toObject() {
      return {
        _id: 'order-1',
        status: this.status,
        status_pembayaran: this.status_pembayaran,
      };
    },
  };
  PesananPrint.findById = async () => order;

  await assert.rejects(
    pesananAdminController.updateStatus({ params: { id: 'order-1' }, body: { status: 'sedang_dikerjakan' } }, { json() {} }),
    (error) => error.status === 409,
  );

  let response;
  await pesananAdminController.updatePembayaran(
    { params: { id: 'order-1' }, body: { keputusan: 'konfirmasi' } },
    { json(data) { response = data; } },
  );
  assert.equal(response.status, 'belum_dikerjakan');
  assert.equal(response.status_pembayaran, 'lunas');

  await assert.rejects(
    pesananAdminController.updateStatus(
      { params: { id: 'order-1' }, body: { status: 'selesai' } },
      { json() {} },
    ),
    (error) => error.status === 409,
  );
  const proof = order.bukti_pembayaran;
  order.bukti_pembayaran = undefined;
  await assert.rejects(
    pesananAdminController.updateStatus(
      { params: { id: 'order-1' }, body: { status: 'sedang_dikerjakan' } },
      { json() {} },
    ),
    (error) => error.status === 409,
  );
  order.bukti_pembayaran = proof;
  await pesananAdminController.updateStatus(
    { params: { id: 'order-1' }, body: { status: 'sedang_dikerjakan' } },
    { json(data) { response = data; } },
  );
  assert.equal(response.status, 'sedang_dikerjakan');

  await pesananAdminController.updateStatus(
    { params: { id: 'order-1' }, body: { status: 'selesai' } },
    { json(data) { response = data; } },
  );
  assert.equal(response.status, 'selesai');

  await assert.rejects(
    pesananAdminController.updateStatus(
      { params: { id: 'order-1' }, body: { status: 'sedang_dikerjakan' } },
      { json() {} },
    ),
    (error) => error.status === 409,
  );
});

test('admin tariff updates accept configured rates and reject incomplete data', async (t) => {
  const originalUpdate = TarifPrint.findOneAndUpdate;
  t.after(() => { TarifPrint.findOneAndUpdate = originalUpdate; });
  TarifPrint.findOneAndUpdate = async (_filter, update) => ({
    ...update.$set,
    kunci: 'utama',
  });

  let response;
  await tarifController.update(
    { body: DEFAULT_TARIF },
    { json(data) { response = data; } },
  );
  assert.equal(response.layanan.length, 5);
  assert.equal(response.opsi.length, 9);

  await assert.rejects(
    tarifController.update({ body: { layanan: [null], opsi: [] } }, { json() {} }),
    (error) => error.status === 400,
  );
});

test('development tariff defaults migrate only untouched zero-rate records', async (t) => {
  const originalFindOneAndUpdate = TarifPrint.findOneAndUpdate;
  const originalNodeEnv = process.env.NODE_ENV;
  t.after(() => {
    TarifPrint.findOneAndUpdate = originalFindOneAndUpdate;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  const zeroRates = () => ({
    layanan: DEFAULT_TARIF.layanan.map((item) => ({ ...item, harga_per_unit: 0 })),
    opsi: DEFAULT_TARIF.opsi.map((group) => ({
      ...group,
      pilihan: group.pilihan.map((choice) => ({ ...choice, harga_tambahan: 0 })),
    })),
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
    updatedAt: new Date('2025-01-01T00:00:00.000Z'),
    saveCount: 0,
    set(values) { Object.assign(this, values); },
    async save() { this.saveCount += 1; },
  });

  process.env.NODE_ENV = 'development';
  const untouched = zeroRates();
  TarifPrint.findOneAndUpdate = async () => untouched;
  await TarifPrint.getOrCreateDefault();
  assert.equal(untouched.saveCount, 1);
  assert.equal(untouched.layanan.find((item) => item.kode === 'print').harga_per_unit, 500);
  assert.equal(untouched.opsi.find((group) => group.kode === 'warna').pilihan.find((choice) => choice.kode === 'warna').harga_tambahan, 1000);

  const edited = zeroRates();
  edited.updatedAt = new Date('2025-01-02T00:00:00.000Z');
  TarifPrint.findOneAndUpdate = async () => edited;
  await TarifPrint.getOrCreateDefault();
  assert.equal(edited.saveCount, 0);

  process.env.NODE_ENV = 'production';
  const productionTariff = zeroRates();
  TarifPrint.findOneAndUpdate = async () => productionTariff;
  await TarifPrint.getOrCreateDefault();
  assert.equal(productionTariff.saveCount, 0);
});

test('migrates legacy print options and adds photocopy to existing tariffs', async (t) => {
  const originalFindOneAndUpdate = TarifPrint.findOneAndUpdate;
  t.after(() => { TarifPrint.findOneAndUpdate = originalFindOneAndUpdate; });
  const legacyOptions = DEFAULT_TARIF.opsi
    .filter((group) => group.kode !== 'fotocopy')
    .map((group) => {
      if (group.kode === 'jilid') {
        return {
          ...group,
          pilihan: [
            { kode: 'tanpa', nama: 'Tanpa jilid', harga_tambahan: 0 },
            { kode: 'staples', nama: 'Staples', harga_tambahan: 500 },
            { kode: 'spiral', nama: 'Spiral', harga_tambahan: 4000 },
            { kode: 'soft_cover', nama: 'Soft cover', harga_tambahan: 8000 },
          ],
        };
      }
      if (group.kode === 'laminasi_cover') {
        return {
          ...group,
          pilihan: [
            { kode: 'tanpa', nama: 'Tanpa laminasi', harga_tambahan: 0 },
            { kode: 'glossy', nama: 'Glossy', harga_tambahan: 1800 },
            { kode: 'doff', nama: 'Doff', harga_tambahan: 2500 },
          ],
        };
      }
      return group;
    });
  const tariff = {
    layanan: DEFAULT_TARIF.layanan,
    opsi: legacyOptions,
    saveCount: 0,
    set(values) { Object.assign(this, values); },
    async save() { this.saveCount += 1; },
  };
  TarifPrint.findOneAndUpdate = async () => tariff;

  await TarifPrint.getOrCreateDefault();

  assert.equal(tariff.saveCount, 1);
  assert.equal(tariff.opsi.find((group) => group.kode === 'fotocopy').pilihan.find((choice) => choice.kode === 'ya').harga_tambahan, 300);
  assert.equal(tariff.opsi.find((group) => group.kode === 'jilid').pilihan.find((choice) => choice.kode === 'ya').harga_tambahan, 500);
  assert.equal(tariff.opsi.find((group) => group.kode === 'laminasi_cover').pilihan.find((choice) => choice.kode === 'ya').harga_tambahan, 1800);
});

test('creates a paid walk-in order with a generated code and cash payment', async (t) => {
  const originals = {
    counter: Counter.findOneAndUpdate,
    create: PesananPrint.create,
    exists: PesananPrint.exists,
    getTariff: TarifPrint.getOrCreateDefault,
  };
  t.after(() => {
    Counter.findOneAndUpdate = originals.counter;
    PesananPrint.create = originals.create;
    PesananPrint.exists = originals.exists;
    TarifPrint.getOrCreateDefault = originals.getTariff;
  });
  TarifPrint.getOrCreateDefault = async () => ({
    layanan: DEFAULT_TARIF.layanan.map((item) => ({
      ...item,
      harga_per_unit: item.kode === 'print' ? 1000 : 500,
    })),
    opsi: DEFAULT_TARIF.opsi,
  });
  Counter.findOneAndUpdate = async () => ({ urutan: 31 });
  PesananPrint.exists = async () => null;
  let saved;
  PesananPrint.create = async (data) => {
    saved = data;
    return { toObject: () => ({ ...data }) };
  };
  const response = {
    status(code) { this.statusCode = code; return this; },
    json(data) { this.body = data; return this; },
  };
  await pesananAdminController.createOffline({
    body: {
      nama_pelanggan: 'Pelanggan Toko',
      no_whatsapp: '',
      rincian_layanan: [{ kode_layanan: 'print', jumlah_halaman: 3, jumlah_rangkap: 2 }],
      spesifikasi: Object.fromEntries(DEFAULT_TARIF.opsi.map((item) => [item.kode, item.pilihan[0].kode])),
      catatan: '',
      sudah_dibayar: true,
    },
  }, response);

  assert.equal(response.statusCode, 201);
  assert.equal(saved.kode_pesanan, 'PSN-031');
  assert.equal(saved.sumber_pesanan, 'toko');
  assert.equal(saved.metode_pembayaran, 'tunai');
  assert.equal(saved.status_pembayaran, 'lunas');
  assert.equal(saved.status, 'belum_dikerjakan');
  assert.equal(saved.total_biaya, 6000);
});

test('employee can confirm later cash payment for a walk-in order without proof upload', async (t) => {
  const originalFindById = PesananPrint.findById;
  t.after(() => { PesananPrint.findById = originalFindById; });
  const order = {
    sumber_pesanan: 'toko',
    metode_pembayaran: 'tunai',
    status_pembayaran: 'belum_dibayar',
    status: 'menunggu_pembayaran',
    async save() {},
    toObject() {
      return {
        sumber_pesanan: this.sumber_pesanan,
        metode_pembayaran: this.metode_pembayaran,
        status_pembayaran: this.status_pembayaran,
        status: this.status,
      };
    },
  };
  PesananPrint.findById = async () => order;
  let response;
  await pesananAdminController.updatePembayaran(
    { params: { id: 'walk-in-1' }, body: { keputusan: 'konfirmasi' } },
    { json(data) { response = data; } },
  );
  assert.equal(response.status_pembayaran, 'lunas');
  assert.equal(response.status, 'belum_dikerjakan');
});

test('custom service catalog supports new services and blocks deleting services with order history', async (t) => {
  const originalGetTariff = TarifPrint.getOrCreateDefault;
  const originalExists = PesananPrint.exists;
  t.after(() => {
    TarifPrint.getOrCreateDefault = originalGetTariff;
    PesananPrint.exists = originalExists;
  });
  const tariff = {
    layanan: DEFAULT_TARIF.layanan.map((item) => ({ ...item })),
    async save() {},
    set(key, value) { this[key] = value; },
  };
  TarifPrint.getOrCreateDefault = async () => tariff;
  let response;
  await tarifController.createService(
    { body: { nama: 'Cetak Foto', satuan: 'halaman', harga_per_unit: 2500 } },
    { status(code) { this.statusCode = code; return this; }, json(data) { response = data; } },
  );
  assert.equal(response.kode, 'cetak_foto');
  assert.equal(tariff.layanan.length, DEFAULT_TARIF.layanan.length + 1);

  PesananPrint.exists = async () => true;
  await assert.rejects(
    tarifController.removeService({ params: { kode: 'cetak_foto' } }, { status() { return this; }, send() {} }),
    (error) => error.status === 409,
  );
});

test('admin can create employee login accounts without exposing password hashes', async (t) => {
  const originalCreate = User.create;
  t.after(() => { User.create = originalCreate; });
  let saved;
  User.create = async (data) => {
    saved = data;
    return { _id: 'employee-1', ...data, createdAt: new Date('2026-01-01') };
  };
  let response;
  await userManagement.createEmployee(
    { body: { username: 'petugas', no_whatsapp: '081234567890', password: 'rahasia123' } },
    { status(code) { this.statusCode = code; return this; }, json(data) { response = data; } },
  );
  assert.equal(saved.role, 'pegawai');
  assert.notEqual(saved.password, 'rahasia123');
  assert.equal(response.role, 'pegawai');
  assert.equal(Object.hasOwn(response, 'password'), false);
});

test('employee role cannot access owner-only management endpoints', () => {
  assert.throws(
    () => hanyaRole('admin')({ user: { role: 'pegawai' } }, {}, () => {}),
    (error) => error.status === 403,
  );
});

test('deleted employee tokens are rejected immediately', async (t) => {
  const originalFindOne = User.findOne;
  const originalSecret = process.env.JWT_SECRET;
  t.after(() => {
    User.findOne = originalFindOne;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });
  process.env.JWT_SECRET = 'test-secret-for-token-revocation';
  User.findOne = () => ({
    select() { return this; },
    async lean() { return null; },
  });
  const token = jwt.sign({ id: 'employee-1', role: 'pegawai', token_version: 0 }, process.env.JWT_SECRET);
  await assert.rejects(
    verifyToken({ headers: { authorization: `Bearer ${token}` } }, {}, () => {}),
    (error) => error.status === 401,
  );
});

test('login uses the stored account role instead of a client-supplied role', async (t) => {
  const originalFindOne = User.findOne;
  const originalSecret = process.env.JWT_SECRET;
  t.after(() => {
    User.findOne = originalFindOne;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });
  process.env.JWT_SECRET = 'test-secret-for-role-login';
  const employee = {
    _id: 'employee-2',
    username: 'petugas',
    no_whatsapp: '081234567890',
    role: 'pegawai',
    token_version: 0,
    password: await bcrypt.hash('password123', 4),
  };
  User.findOne = () => ({ select: async () => employee });

  let response;
  await authController.login(
    { body: { username: 'petugas', password: 'password123', role: 'admin' } },
    { json(data) { response = data; } },
  );
  assert.equal(jwt.verify(response.token, process.env.JWT_SECRET).role, 'pegawai');
});

test('stock records support both materials and retail products with validated quantities', async (t) => {
  const mongoose = require('mongoose');
  const Inventaris = require('../models/InventarisModel');
  const PergerakanStok = require('../models/PergerakanStokModel');
  const originalCreate = Inventaris.create;
  const originalMovementCreate = PergerakanStok.create;
  const originalStartSession = mongoose.startSession;
  t.after(() => {
    Inventaris.create = originalCreate;
    PergerakanStok.create = originalMovementCreate;
    mongoose.startSession = originalStartSession;
  });
  let saved;
  let stockSession;
  const movements = [];
  mongoose.startSession = async () => (stockSession = {
    async withTransaction(callback) { return callback(); },
    async endSession() {},
  });
  Inventaris.create = async ([data]) => {
    saved = data;
    return [{ _id: 'stock-1', ...data }];
  };
  PergerakanStok.create = async (data, options) => {
    assert.equal(options.session, stockSession);
    movements.push(...data);
  };
  let response;
  await inventoryController.create(
    { body: { nama: 'HVS A4', kategori: 'bahan_cetak', jumlah: 500, satuan: 'lembar', batas_minimum: 100 } },
    { status(code) { this.statusCode = code; return this; }, json(data) { response = data; } },
  );
  assert.equal(response._id, 'stock-1');
  assert.equal(saved.kategori, 'bahan_cetak');
  assert.equal(saved.harga_jual, 0);
  assert.deepEqual(movements.map(({ arah, jumlah }) => ({ arah, jumlah })), [{ arah: 'masuk', jumlah: 500 }]);

  await inventoryController.create(
    { body: { nama: 'Map plastik', kategori: 'produk_jual', jumlah: 10, satuan: 'buah', batas_minimum: 2, harga_jual: 2500 } },
    { status() { return this; }, json(data) { response = data; } },
  );
  assert.equal(response.kategori, 'produk_jual');
  assert.equal(response.harga_jual, 2500);

  await assert.rejects(
    inventoryController.create(
      { body: { nama: 'Pulpen', kategori: 'produk_jual', jumlah: -1, satuan: 'buah', batas_minimum: 1, harga_jual: 5000 } },
      { status() { return this; }, json() {} },
    ),
    (error) => error.status === 400,
  );
});

test('seeds standard print supplies once without overwriting existing counts', async (t) => {
  const Inventaris = require('../models/InventarisModel');
  const InventarisSeeder = require('../models/InventarisSeederModel');
  const { DEFAULT_STOCK, ensureDefaultStock } = require('../services/InventarisSeedService');
  const originals = {
    updateStock: Inventaris.updateOne,
    findSeed: InventarisSeeder.findOne,
    updateSeed: InventarisSeeder.updateOne,
  };
  t.after(() => {
    Inventaris.updateOne = originals.updateStock;
    InventarisSeeder.findOne = originals.findSeed;
    InventarisSeeder.updateOne = originals.updateSeed;
  });

  const items = new Map([['Kertas HVS A4 70 gsm', { jumlah: 120, kategori: 'bahan_cetak' }]]);
  let seedExists = false;
  Inventaris.updateOne = async (filter, update) => {
    if (!items.has(filter.nama)) items.set(filter.nama, update.$setOnInsert);
  };
  InventarisSeeder.findOne = async () => (seedExists ? { key: 'bahan-cetak-standar-v2' } : null);
  InventarisSeeder.updateOne = async () => { seedExists = true; };

  await ensureDefaultStock();

  assert.equal(items.size, DEFAULT_STOCK.length);
  assert.equal(items.get('Kertas HVS A4 70 gsm').jumlah, 120);
  assert.equal(items.get('Plastik laminating A4').jumlah, 0);
  assert.equal(seedExists, true);
});

test('deducts required supplies once when an order is completed', async (t) => {
  const mongoose = require('mongoose');
  const Inventaris = require('../models/InventarisModel');
  const PergerakanStok = require('../models/PergerakanStokModel');
  const LogPenjualan = require('../models/LogPenjualanModel');
  const originalFindById = PesananPrint.findById;
  const originalStartSession = mongoose.startSession;
  const originalFindOneAndUpdate = Inventaris.findOneAndUpdate;
  const originalMovementCreate = PergerakanStok.create;
  const originalSalesCreate = LogPenjualan.create;
  t.after(() => {
    PesananPrint.findById = originalFindById;
    mongoose.startSession = originalStartSession;
    Inventaris.findOneAndUpdate = originalFindOneAndUpdate;
    PergerakanStok.create = originalMovementCreate;
    LogPenjualan.create = originalSalesCreate;
  });

  const order = {
    _id: 'order-stock-1',
    status: 'sedang_dikerjakan',
    status_pembayaran: 'lunas',
    sumber_pesanan: 'online',
    bukti_pembayaran: { nama_asli: 'proof.png' },
    rincian_layanan: [{
      kode_layanan: 'print',
      jumlah_halaman: 13,
      jumlah_rangkap: 1,
      jumlah_rangkap_fotokopi: 2,
      spesifikasi: {
        ukuran_kertas: 'a4',
        jenis_kertas: 'hvs_70',
        sisi_cetak: 'satu_sisi',
        jilid: 'ya',
        laminasi_cover: 'ya',
        fotocopy: 'ya',
      },
    }],
    async save() {},
    toObject() {
      return { _id: this._id, status: this.status, status_pembayaran: this.status_pembayaran };
    },
  };
  const deductions = [];
  const movements = [];
  const sales = [];
  let transactionSession;
  PesananPrint.findById = async () => order;
  mongoose.startSession = async () => (transactionSession = {
    async withTransaction(callback) { return callback(); },
    async endSession() {},
  });
  Inventaris.findOneAndUpdate = async (filter, update) => {
    deductions.push({ nama: filter.nama, jumlah: -update.$inc.jumlah });
    return { _id: filter.nama, nama: filter.nama, satuan: 'lembar' };
  };
  PergerakanStok.create = async (records, options) => {
    assert.equal(options.session, transactionSession);
    movements.push(...records);
  };
  LogPenjualan.create = async (records, options) => {
    assert.equal(options.session, transactionSession);
    sales.push(...records);
  };

  let response;
  await pesananAdminController.updateStatus(
    { params: { id: order._id }, body: { status: 'selesai' } },
    { json(data) { response = data; } },
  );

  assert.equal(response.status, 'selesai');
  assert.deepEqual(deductions, [
    { nama: 'Kertas HVS A4 70 gsm', jumlah: 39 },
    { nama: 'Karton cover jilid', jumlah: 6 },
    { nama: 'Plastik laminating A4', jumlah: 3 },
  ]);
  assert.equal(movements.length, 3);
  assert.ok(movements.every((movement) => movement.arah === 'keluar' && movement.sumber === 'pesanan'));
  assert.equal(sales.length, 1);
  assert.equal(sales[0].pesanan, order._id);
  assert.equal(sales[0].selesai_pada, order.selesai_pada);
  await assert.rejects(
    pesananAdminController.updateStatus(
      { params: { id: order._id }, body: { status: 'selesai' } },
      { json() {} },
    ),
    (error) => error.status === 409,
  );
  assert.equal(deductions.length, 3);
  assert.equal(sales.length, 1);
});
