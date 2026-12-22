const Inventaris = require('../models/InventarisModel');
const PergerakanStok = require('../models/PergerakanStokModel');
const { errorHttp } = require('../middlewares/errorHandler');

const PAPER_SIZES = { a4: 'A4', a3: 'A3', f4: 'F4' };
const PAPER_TYPES = {
  hvs_70: 'HVS 70 gsm',
  hvs_80: 'HVS 80 gsm',
  art_paper: 'Art Paper',
  glossy: 'Glossy',
};

function jenisLayanan(line) {
  const code = String(line.kode_layanan || '').toLowerCase();
  const name = String(line.nama_layanan || line.layanan?.nama || '').toLowerCase();
  const service = `${code} ${name}`;
  if (service.includes('scan')) return 'scan';
  if (service.includes('fotokopi') || service.includes('fotocopy')) return 'fotokopi';
  if (service.includes('jilid')) return 'jilid';
  if (service.includes('print') || service.includes('cetak') || !service.trim()) return 'print';
  throw errorHttp(409, `Pemakaian stok untuk layanan “${line.nama_layanan || line.layanan?.nama || code}” belum dikonfigurasi`);
}

function jumlahPositif(value, label) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) {
    throw errorHttp(409, `${label} pesanan tidak valid untuk menghitung pemakaian stok`);
  }
  return number;
}

function namaKertas(specifications) {
  const size = PAPER_SIZES[specifications.ukuran_kertas] || PAPER_SIZES.a4;
  const type = PAPER_TYPES[specifications.jenis_kertas] || PAPER_TYPES.hvs_70;
  return type.startsWith('HVS')
    ? `Kertas HVS ${size} ${type.slice(4)}`
    : `Kertas ${type} ${size}`;
}

function hitungKebutuhanStok(order) {
  const requirements = new Map();
  const add = (name, quantity) => {
    if (quantity > 0) requirements.set(name, (requirements.get(name) || 0) + quantity);
  };
  const lines = order.rincian_layanan?.length
    ? order.rincian_layanan
    : order.layanan
      ? [{
        layanan: order.layanan,
        jumlah: order.jumlah,
        jumlah_halaman: order.jumlah,
        jumlah_rangkap: 1,
        spesifikasi: order.spesifikasi,
      }]
      : [];

  for (const line of lines) {
    const kind = jenisLayanan(line);
    if (kind === 'scan') continue;

    const copies = jumlahPositif(line.jumlah_rangkap || line.jumlah || 1, 'Jumlah rangkap');
    const specs = line.spesifikasi || order.spesifikasi || {};
    if (kind === 'jilid') {
      add('Karton cover jilid', copies * 2);
      continue;
    }

    const pages = jumlahPositif(line.jumlah_halaman || line.jumlah || 0, 'Jumlah halaman');
    const sheetsPerCopy = specs.sisi_cetak === 'bolak_balik' ? Math.ceil(pages / 2) : pages;
    const paper = namaKertas(specs);
    const photocopyCopies = kind === 'print' && specs.fotocopy !== 'tanpa' && specs.fotocopy
      ? jumlahPositif(line.jumlah_rangkap_fotokopi || 1, 'Jumlah rangkap fotokopi')
      : kind === 'fotokopi' ? copies : 0;
    const printCopies = kind === 'print' ? copies : 0;

    add(paper, sheetsPerCopy * printCopies);
    add(paper, sheetsPerCopy * photocopyCopies);

    const finishedSets = printCopies + photocopyCopies;
    if (specs.jilid && specs.jilid !== 'tanpa') {
      add('Karton cover jilid', finishedSets * 2);
    }
    if (specs.laminasi_cover && specs.laminasi_cover !== 'tanpa') {
      add(`Plastik laminating ${PAPER_SIZES[specs.ukuran_kertas] || PAPER_SIZES.a4}`, finishedSets);
    }
  }

  return [...requirements].map(([nama, jumlah]) => ({ nama, jumlah }));
}

async function kurangiStok(requirements, session, order) {
  for (const requirement of requirements) {
    const filter = { nama: requirement.nama, kategori: 'bahan_cetak', jumlah: { $gte: requirement.jumlah } };
    const updated = await Inventaris.findOneAndUpdate(
      filter,
      { $inc: { jumlah: -requirement.jumlah } },
      { new: true, session },
    );
    if (!updated) {
      const query = Inventaris.findOne({ nama: requirement.nama, kategori: 'bahan_cetak' });
      const stock = await (typeof query.session === 'function' ? query.session(session) : query);
      if (!stock) {
        throw errorHttp(409, `Barang stok “${requirement.nama}” belum tersedia di inventaris`);
      }
      throw errorHttp(
        409,
        `Stok “${requirement.nama}” tidak cukup: tersedia ${stock.jumlah} ${stock.satuan}, dibutuhkan ${requirement.jumlah} ${stock.satuan}`,
      );
    }
    await PergerakanStok.create([{
      inventaris: updated._id,
      nama_barang: updated.nama || requirement.nama,
      satuan: updated.satuan || 'unit',
      arah: 'keluar',
      jumlah: requirement.jumlah,
      sumber: 'pesanan',
      alasan: `Pemakaian pesanan ${order.kode_pesanan}`,
      pesanan: order._id,
      kode_pesanan: order.kode_pesanan,
    }], { session });
  }
}

module.exports = { hitungKebutuhanStok, kurangiStok };
