require('dotenv').config({ quiet: true });
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const logger = require('./middlewares/logger');
const { notFoundHandler, errorHandler } = require('./middlewares/errorHandler');

const authRoutes = require('./routes/authRoutes');
const layananPrintRoute = require('./routes/LayananPrintRoute');
const pesananPrintRoute = require('./routes/PesananPrintRoute');
const tarifPrintRoute = require('./routes/TarifPrintRoute');
const inventarisRoute = require('./routes/InventarisRoute');
const manajemenPenggunaRoute = require('./routes/ManajemenPenggunaRoute');

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET belum diisi (.env lokal atau Environment Variables di Vercel)');
}

const app = express();
const PORT = process.env.PORT || 3000;

// Koneksi dipakai ulang antar request. Di Vercel, satu instance fungsi
// melayani banyak request, jadi jangan connect ulang setiap kali.
let dbPromise = null;
function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!dbPromise) {
    dbPromise = mongoose
      .connect(process.env.DB_URI, { serverSelectionTimeoutMS: 8000 })
      .then(() => console.log('Terhubung ke MongoDB'))
      .catch((err) => {
        dbPromise = null; // izinkan percobaan ulang pada request berikutnya
        throw err;
      });
  }
  return dbPromise;
}

app.use(logger);
app.use(cors({
  origin: process.env.CORS_ORIGIN,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
}));
app.use(express.json());

// Express 5: req.body bernilai undefined bila request tidak membawa body JSON
app.use((req, res, next) => {
  req.body ??= {};
  next();
});

// Sengaja di atas middleware DB: rute ini tetap hidup walau DB bermasalah,
// jadi berguna untuk membedakan "deploy gagal" dan "koneksi DB gagal".
app.get('/', (req, res) => {
  res.json({ message: 'API Jasa Print berjalan' });
});

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    console.error('Gagal terhubung ke MongoDB:', err.message);
    next(err);
  }
});

app.use('/auth', authRoutes);
app.use('/layanan-print', layananPrintRoute);
app.use('/pesanan-print', pesananPrintRoute);
app.use('/tarif-print', tarifPrintRoute);
app.use('/admin/stok', inventarisRoute);
app.use('/admin/pengguna', manajemenPenggunaRoute);

// Urutan penting: 404 dulu, penangkap galat paling akhir
app.use(notFoundHandler);
app.use(errorHandler);

// app.listen hanya saat dijalankan langsung (npm start / npm run dev).
// Di Vercel file ini di-import, jadi cukup mengekspor app.
if (require.main === module) {
  connectDB()
    .then(() => app.listen(PORT, () => console.log(`Server berjalan di http://localhost:${PORT}`)))
    .catch((err) => {
      console.error('Gagal terhubung ke MongoDB:', err.message);
      process.exit(1);
    });
}

module.exports = app;
