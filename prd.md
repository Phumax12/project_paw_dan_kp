# Product Requirements Document (PRD) — Print.co (Ruang Cetak)

## 1. Informasi Dokumen & Ringkasan Eksekutif

| Atribut | Detail |
| :--- | :--- |
| **Nama Produk** | **Print.co (Ruang Cetak)** — Sistem Informasi Manajemen Jasa Print & Percetakan |
| **Versi Dokumen** | 1.0 |
| **Tanggal Penyusunan** | 22 Desember 2026 |
| **Basis Repositori** | `uas_paw2` (`c:\Users\Hadin\Downloads\kp printco`) |
| **Model Layanan** | Pemesanan Cetak Online (Self-Service) & Walk-in Toko (Offline) |
| **Status Implementasi** | Terimplementasi penuh (Backend API + Frontend SPA + Suite Test Node.js) |

**Print.co (Ruang Cetak)** adalah aplikasi web full-stack untuk mengelola siklus hidup jasa percetakan dokumen secara menyeluruh: mulai dari pendaftaran akun pelanggan terverifikasi OTP WhatsApp, unggah berkas multi-file dengan penghitungan jumlah halaman otomatis, kalkulasi tarif dinamis, verifikasi pembayaran QRIS dan tunai, antrean produksi pegawai, pengurangan stok bahan cetak secara atomik transaksional, pemesanan restok ke distributor melalui WhatsApp, hingga pelaporan analitik penjualan dan pergerakan stok.

### 1.1 Tumpukan Teknologi (Tech Stack)

| Lapisan | Teknologi & Versi (sesuai `package.json` & kode sumber) | Fungsi Utama |
| :--- | :--- | :--- |
| **Backend Runtime & Framework** | Node.js (CommonJS), Express `^5.3.0` | REST API server, routing, middleware pipeline |
| **Basis Data & ODM** | MongoDB Driver `^7.10.1`, Mongoose `^9.13.0` | Penyimpanan dokumen, indeks, agregasi `$facet`/`$unionWith`, transaksi ACID |
| **Penyimpanan Berkas** | GridFS (`berkasPesanan`) di produksi / Disk lokal (`uploads/pesanan`) di dev | Penyimpanan privat berkas cetak dan bukti pembayaran |
| **Unggah & Analisis Dokumen** | Multer `^2.5.0`, `pdf-lib` `^1.17.1`, LibreOffice headless (lokal opsional) | Validasi tipe/ukuran file, penghitung halaman PDF/gambar/Office |
| **Keamanan & Autentikasi** | `bcrypt` `^6.0.0`, `jsonwebtoken` `^9.0.3` (HS256), `node:crypto`, `cors` `^2.8.6` | Hashing password & OTP, JWT RBAC, token revocation pegawai |
| **Konfigurasi** | `dotenv` `^18.0.10` | Manajemen environment variables |
| **Frontend SPA** | React `^19.3.1`, React DOM `^19.3.1`, React Router `^8.5.4`, Vite `^8.4.3` | Antarmuka publik, portal pelanggan, portal pegawai, portal admin |
| **Integrasi Eksternal** | Fonnte WhatsApp Gateway (`https://api.fonnte.com/send`), WhatsApp Deep Link (`https://wa.me/...`) | Pengiriman OTP registrasi, pemesanan restok distributor, tautan kontak pelanggan |
| **Deployment** | Vercel (`vercel.json`, `api/index.js`, output `frontend/dist`) + MongoDB Atlas | Hosting terpadu same-origin (SPA statis + serverless Express API) |

---

## 2. Latar Belakang, Tujuan Bisnis & Metrik Keberhasilan (KPI)

### 2.1 Latar Belakang Masalah
Operasional jasa print konvensional menghadapi beberapa kendala utama:
1. **Antrean & pemesanan manual** — pelanggan harus mengantre atau mengirim file lewat chat tanpa spesifikasi terstruktur, sehingga instruksi cetak sering keliru.
2. **Kesalahan hitung halaman dan harga** — perhitungan manual jumlah halaman, rangkap, ukuran/jenis kertas, sisi cetak, jilid, laminasi, dan fotokopi rawan tidak konsisten.
3. **Bukti pembayaran tercecer** — verifikasi transfer/QRIS tidak terhubung langsung ke status produksi pesanan.
4. **Ketidaksesuaian stok bahan cetak** — pemakaian kertas, karton cover jilid, dan plastik laminating jarang tercatat otomatis saat pesanan selesai.
5. **Rekapitulasi penjualan lambat** — pemilik toko kesulitan memantau omzet harian/bulanan/tahunan dan pergerakan stok secara real-time.

### 2.2 Tujuan Bisnis
- Menyediakan kanal pemesanan cetak online 24/7 sekaligus pencatatan pesanan walk-in toko dalam satu antrean terpadu.
- Mengotomatisasi penghitungan halaman dokumen dan kalkulasi total biaya berdasarkan katalog tarif terpusat yang dapat diatur admin.
- Memastikan setiap pesanan hanya diproduksi setelah pembayaran dikonfirmasi (lunas).
- Menjaga akurasi persediaan bahan cetak melalui pemotongan stok otomatis berbasis transaksi ACID saat pesanan selesai.
- Memberikan visibilitas penuh kepada pemilik toko atas omzet, volume pesanan, riwayat pergerakan stok, dan kebutuhan restok distributor.

### 2.3 Metrik Keberhasilan (KPI)

| KPI | Deskripsi | Sumber Data / Pengukuran |
| :--- | :--- | :--- |
| **Akurasi Perhitungan Biaya** | 100% pesanan menggunakan tarif server-side (`hitungTotal`) dan jumlah halaman terverifikasi | `TarifPrint` & `PenghitungHalamanService` |
| **Waktu Verifikasi Pembayaran** | Mengurangi jeda antara unggah bukti bayar QRIS dan konfirmasi status `lunas` | Timestamp `bukti_pembayaran.diunggah_pada` vs produksi |
| **Tingkat Kesalahan Stok** | 0 transaksi selesai tanpa pemotongan stok bahan cetak yang sesuai spesifikasi | Transaksi ACID `KonsumsiStokService` & `PergerakanStok` |
| **Kesiapan Restok** | Barang stok menipis langsung terdeteksi dengan alert dan draft pesan WhatsApp ke distributor | `InventoryManager` & `DistributorOrders` |
| **Kelengkapan Laporan Penjualan** | 100% pesanan selesai tercatat sebagai snapshot pada `LogPenjualan` (kompatibel data legacy) | `LogController` (`/admin/log`) |

---

## 3. Persona Pengguna & Matriks Hak Akses (RBAC)

Sistem mendefinisikan 3 peran pengguna pada `models/userModel.js` (`role: enum ['user', 'pegawai', 'admin']`) yang ditegakkan melalui middleware `verifyToken.js` dan `hanyaRole.js`.

| Peran | Deskripsi Persona | Fokus Portal Frontend |
| :--- | :--- | :--- |
| **Pelanggan (`user`)** | Mahasiswa, pelajar, atau pekerja kantor yang memesan cetak dokumen secara online. | `LandingPage`, `AuthScreen`, `CustomerPortal` (`OrderComposer`, `CustomerOrders`) |
| **Pegawai (`pegawai`)** | Staf konter dan operator cetak toko yang menerima pesanan walk-in, memeriksa bukti bayar, serta memproses antrean. | `AdminPortal` mode staf (`OrderQueue`, `StaffOrderWorkspace`, `OfflineOrderForm`) |
| **Admin / Pemilik Toko (`admin`)** | Pemilik usaha yang mengawasi penuh operasional, tarif, stok, distributor, akun pengguna, dan laporan keuangan. | `AdminPortal` mode pemilik (`SalesLog`, `OrderQueue`, `ServiceManager`, `InventoryManager`, `DistributorOrders`, `PeopleManager`) |

### 3.1 Matriks Hak Akses (Role-Based Access Control)

| Fitur / Aksi | Publik | Pelanggan (`user`) | Pegawai (`pegawai`) | Admin (`admin`) |
| :--- | :---: | :---: | :---: | :---: |
| Lihat Landing Page & Cara Pesan | Ya | Ya | Ya | Ya |
| Registrasi akun (OTP WhatsApp) & Login | Ya | Ya | Ya | Ya |
| Lihat profil aktif (`GET /auth/me`) | Tidak | Ya | Ya | Ya |
| Lihat katalog tarif & info QRIS (`GET /tarif-print`) | Tidak | Ya | Ya | Ya |
| Lihat katalog legacy (`GET /layanan-print`) | Tidak | Ya | Ya | Ya |
| Analisis jumlah halaman dokumen (`POST /pesanan-print/analisis-halaman`) | Tidak | Ya | Tidak | Ya |
| Buat pesanan online (`POST /pesanan-print`) | Tidak | Ya | Tidak | Ya |
| Buat pesanan toko / walk-in (`POST /pesanan-print/offline`) | Tidak | Tidak | Ya | Ya |
| Lihat daftar & detail pesanan | Tidak | Milik sendiri | Semua pesanan | Semua pesanan |
| Unduh berkas cetak & bukti bayar | Tidak | Milik sendiri | Semua pesanan | Semua pesanan |
| Unggah bukti pembayaran QRIS (`POST /pesanan-print/:id/bukti-pembayaran`) | Tidak | Milik sendiri | Tidak | Tidak |
| Konfirmasi/tolak bukti bayar & konfirmasi tunai (`PUT /pesanan-print/:id/pembayaran`) | Tidak | Tidak | Ya | Ya |
| Ubah status produksi (`sedang_dikerjakan` / `selesai`) | Tidak | Tidak | Ya | Ya |
| Edit detail pesanan (`PATCH /pesanan-print/:id`) | Tidak | Tidak | Tidak | Ya |
| Hapus pesanan beserta file (`DELETE /pesanan-print/:id`) | Tidak | Tidak | Tidak | Ya |
| Kelola layanan & tarif cetak (`/tarif-print`, `/layanan-print`) | Tidak | Tidak | Tidak | Ya |
| Kelola inventaris & stok (`/admin/stok`) | Tidak | Tidak | Tidak | Ya |
| Pantau stok menipis & kirim pesan distributor (WhatsApp) | Tidak | Tidak | Tidak | Ya |
| Lihat log penjualan, grafik omzet & pergerakan stok (`/admin/log`) | Tidak | Tidak | Tidak | Ya |
| Kelola akun pelanggan & pegawai (`/admin/pengguna/*`) | Tidak | Tidak | Tidak | Ya |

> **Catatan keamanan sesi pegawai:** Pada `middlewares/verifyToken.js`, setiap request dari token dengan `role === 'pegawai'` divalidasi ulang terhadap koleksi `users` untuk memastikan `_id`, `role: 'pegawai'`, dan `token_version` masih cocok. Ketika admin mengubah kata sandi pegawai, `token_version` dinaikkan (`+1`) sehingga sesi lama pegawai otomatis dicabut.

---

## 4. Ruang Lingkup & Batasan Sistem (Lokal vs Produksi Vercel)

Berdasarkan `middlewares/uploadPesanan.js`, `services/fileStorageService.js`, `services/PenghitungHalamanService.js`, dan `DEPLOYMENT.md`:

| Aspek Teknis | Lingkungan Lokal / Development | Lingkungan Produksi (Vercel Hobby) |
| :--- | :--- | :--- |
| **Batas Ukuran per File** | 20 MB | 3 MB |
| **Batas Total Ukuran Upload per Request** | 100 MB | 3 MB (batas payload Vercel Function 4,5 MB) |
| **Batas Ukuran Field Non-File** | 1 MB | 512 KB |
| **Batas Jumlah File per Pesanan** | Maksimal 20 file (maks 10 field) | Maksimal 20 file (maks 10 field) |
| **Format Berkas Pesanan** | `.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx`, `.png`, `.jpg`, `.jpeg` | `.pdf`, `.png`, `.jpg`, `.jpeg` (Office ditolak) |
| **Format Bukti Pembayaran** | `.pdf`, `.png`, `.jpg`, `.jpeg` | `.pdf`, `.png`, `.jpg`, `.jpeg` |
| **Penghitung Halaman Dokumen Office** | Didukung via LibreOffice headless (`soffice` / `soffice.com`, timeout 120 detik) | Tidak tersedia; pengguna diminta mengonversi ke PDF |
| **Penyimpanan Berkas Permanen** | Disk lokal (`uploads/pesanan`, kunci 40 hex char) | MongoDB Atlas GridFS (`berkasPesanan`, kunci `gfs_<24 hex>`) |
| **Batas Halaman Dokumen** | 1–10.000 halaman per file | 1–10.000 halaman per file |
| **Batas Rangkap / Fotokopi** | 1–1.000 rangkap | 1–1.000 rangkap |
| **Metode Pembayaran Aktif** | Online: `qris`; Toko/Walk-in: `tunai` | Online: `qris`; Toko/Walk-in: `tunai` |

> **Kompatibilitas Skema Pembayaran:** Meskipun endpoint `POST /pesanan-print` saat ini hanya mengizinkan `metode_pembayaran === 'qris'` untuk pesanan online dan `POST /pesanan-print/offline` menggunakan `'tunai'`, skema `PesananPrintModel.js` dan antarmuka `CustomerOrders.jsx` tetap menyimpan dukungan enum `['transfer_bank', 'qris', 'e_wallet', 'tunai']`.

---

## 5. Kebutuhan Fungsional (FR-01 s.d. FR-09)

### FR-01: Landing Page & Navigasi Publik
- **Komponen:** `LandingPage.jsx`.
- Menampilkan informasi layanan utama Print.co (Print dokumen, Jilid, Laminasi, Fotocopy) dan panduan **6 langkah pemesanan**: (1) Pilih layanan, (2) Unggah berkas, (3) Atur pesanan, (4) Bayar & kirim bukti, (5) Konfirmasi, (6) Ambil pesanan.
- Menyediakan navigasi scroll halus antar bagian (`info`, `cara-pesan`) dengan penanda aktif (`IntersectionObserver`) dan tombol transisi ke layar autentikasi (`AuthScreen`).

### FR-02: Autentikasi, Registrasi OTP WhatsApp & Sesi JWT
- **Komponen:** `authRoutes.js`, `authController.js`, `fonnteService.js`, `verifyToken.js`, `AuthScreen.jsx`.
- **Registrasi (`POST /auth/register`):**
  - Validasi `username` (string wajib, trim, lowercase, min 3 karakter, unik di `users`).
  - Validasi `no_whatsapp` terhadap regex `/^\+?[0-9][0-9\s()-]{7,19}$/`; normalisasi awalan `0` menjadi `62` saat pengiriman OTP.
  - Validasi `password` (minimal 8 karakter, maksimal 72 byte sesuai batas bcrypt); di-hash dengan `bcrypt` (10 salt rounds).
  - Membangkitkan OTP 6 digit acak via `crypto.randomInt(100000, 1000000)`, disimpan sebagai hash SHA-256 pada koleksi `registrationotps` dengan masa berlaku **10 menit** (`expires_at`, indeks TTL otomatis 0 detik), jeda kirim ulang **60 detik** (`resend_at`), dan dikirim melalui Fonnte WhatsApp Gateway.
- **Verifikasi OTP (`POST /auth/register/verify`):**
  - Memeriksa kode 6 digit, masa berlaku, dan batas maksimal **5 kali percobaan gagal** (`attempts >= 5` menghasilkan HTTP 429).
  - Jika valid, membuat dokumen baru di `users` dengan `role: 'user'` dan menghapus dokumen sementara di `registrationotps`.
- **Kirim Ulang OTP (`POST /auth/register/resend`):**
  - Hanya diizinkan setelah melewati cooldown `resend_at` (HTTP 429 jika terlalu cepat), mereset `attempts` ke 0.
- **Login (`POST /auth/login`) & Profil (`GET /auth/me`):**
  - Memvalidasi tipe string untuk mencegah injeksi operator NoSQL (`$ne`, dll.), mengembalikan pesan generik untuk kegagalan username maupun password (HTTP 401).
  - Menerbitkan JWT HS256 (`JWT_EXPIRES_IN`, default `1h`) berisi `id`, `username`, `no_whatsapp`, `role`, dan `token_version`.
  - Frontend menyimpan token di `localStorage` dengan kunci `ruang-cetak-token`.

### FR-03: Pemesanan Online, Multi-File & Analisis Halaman Otomatis
- **Komponen:** `OrderComposer.jsx`, `PesananPrintController.js`, `PesananPrintService.js`, `PenghitungHalamanService.js`.
- **Analisis Halaman (`POST /pesanan-print/analisis-halaman`):**
  - PDF dibaca menggunakan `pdf-lib` (`ignoreEncryption: false`); menolak PDF terenkripsi/rusak/tanpa halaman (HTTP 422) atau > 10.000 halaman (HTTP 400).
  - Gambar PNG/JPEG divalidasi menggunakan **magic bytes header** (`89 50 4E 47 0D 0A 1A 0A` untuk PNG, `FF D8 FF` untuk JPEG) dan dihitung sebagai 1 halaman.
  - Dokumen Office (hanya environment lokal) dikonversi sementara ke PDF via LibreOffice headless lalu dihitung halamannya.
  - Pemrosesan paralel dibatasi worker pool maksimal **2 file sekaligus**; seluruh file sementara dihapus pada blok `finally`.
- **Pembuatan Pesanan (`POST /pesanan-print`):**
  - Menerima `multipart/form-data` berisi field JSON `order` dan array file `berkas`.
  - Memaksa `metode_pembayaran === 'qris'` dan minimal 1 file.
  - Mendukung asosiasi **multi-file**: setiap layanan dapat dikaitkan ke indeks file (`berkas_index`) dan memiliki objek `spesifikasi` sendiri-sendiri. Setiap file wajib memiliki minimal satu layanan.
  - Menghitung ulang `jumlah_halaman` dan `total_biaya` di sisi server (tidak mempercayai nilai harga dari klien).
  - Menghasilkan `kode_pesanan` berurutan atomik format `PSN-001`, `PSN-002`, ... memakai koleksi `counters` (`_id: 'pesanan-global'`).
  - Menyimpan berkas ke GridFS (produksi) atau disk lokal (development) dan menghapus berkas yang sudah terunggah jika proses gagal (rollback).

### FR-04: Pembayaran QRIS & Verifikasi Pembayaran
- **Komponen:** `CustomerOrders.jsx`, `StaffOrderWorkspace.jsx`, `AdminOrderCard.jsx`, `PesananPrintController.js`, `PesananAdminController.js`.
- Pelanggan melihat gambar dan label QRIS dari `GET /tarif-print` (`pembayaran.gambar_qris`, `pembayaran.label_qris`) serta dapat mengunduh gambar QRIS.
- **Unggah Bukti (`POST /pesanan-print/:id/bukti-pembayaran`):**
  - Khusus pemilik pesanan (`role: 'user'`). Ditolak (HTTP 409) jika pesanan sudah `lunas`, `diambil`, atau sedang `menunggu_verifikasi`.
  - Mengubah `status_pembayaran` menjadi `menunggu_verifikasi`. Jika sebelumnya ada bukti (misal setelah ditolak), bukti lama dihapus dari penyimpanan.
- **Verifikasi Pembayaran (`PUT /pesanan-print/:id/pembayaran`):**
  - Khusus `admin` dan `pegawai` dengan payload `{ keputusan: 'konfirmasi' | 'tolak' }`.
  - Untuk pesanan online: wajib sudah memiliki `bukti_pembayaran` dan berstatus `menunggu_verifikasi`; keputusan mengubah status menjadi `lunas` atau `ditolak`.
  - Untuk pesanan toko (`sumber_pesanan: 'toko'`, `metode_pembayaran: 'tunai'`): dapat langsung dikonfirmasi dari `belum_dibayar` menjadi `lunas`.
  - Pegawai dapat mempratinjau bukti PDF (melalui `iframe`) atau gambar secara langsung melalui blob terproteksi (`Authorization: Bearer`).

### FR-05: Pemesanan Toko (Walk-in) & Alur Produksi
- **Komponen:** `OfflineOrderForm.jsx`, `PesananAdminController.js`, `AdminPortal.jsx`, `StaffOrderWorkspace.jsx`.
- **Pesanan Toko (`POST /pesanan-print/offline`):**
  - Khusus `admin` dan `pegawai`. Tidak membutuhkan akun pelanggan maupun unggahan berkas.
  - `no_whatsapp` bersifat opsional; `sumber_pesanan: 'toko'`, `metode_pembayaran: 'tunai'`; status pembayaran ditentukan oleh boolean `sudah_dibayar` (`lunas` atau `belum_dibayar`).
- **Transisi Status Produksi (`PUT /pesanan-print/:id/status`):**
  - Hanya menerima `'sedang_dikerjakan'` atau `'selesai'`.
  - Syarat umum: `status_pembayaran === 'lunas'`.
  - Syarat `belum_dikerjakan` -> `sedang_dikerjakan`: pesanan online wajib memiliki `bukti_pembayaran`.
  - Syarat `sedang_dikerjakan` -> `selesai`: memicu transaksi ACID pemotongan stok + pencatatan `PergerakanStok` + snapshot `LogPenjualan` (lihat FR-07).
  - Normalisasi kompatibilitas status legacy di `formatPesanan()`: `diterima`, `menunggu_pembayaran`, `menunggu_verifikasi`, `ditolak` -> `belum_dikerjakan`; `diproses` -> `sedang_dikerjakan`; `diambil` -> `selesai`.
- **Edit & Hapus Pesanan (Khusus Admin):**
  - `PATCH /pesanan-print/:id`: memperbarui `nama_pelanggan`, `no_whatsapp`, atau `catatan`.
  - `DELETE /pesanan-print/:id`: menghapus seluruh berkas pesanan dan bukti pembayaran dari GridFS/disk lalu menghapus dokumen pesanan.

### FR-06: Katalog Layanan & Mesin Tarif Dinamis
- **Komponen:** `TarifPrintModel.js`, `TarifPrintController.js`, `config/printCatalog.js`, `ServiceManager.jsx`, `TariffEditor.jsx`, serta rute legacy `LayananPrintRoute.js`.
- Dokumen singleton `TarifPrint` (`kunci: 'utama'`) menyimpan:
  - `layanan` (1 s.d. 30 item): default `print` (`Print`, satuan `halaman`, harga Rp 500). Mendukung satuan `halaman` atau `rangkap`. Layanan yang masih tercatat di `PesananPrint` tidak dapat dihapus (HTTP 409).
  - `opsi` (7 grup spesifikasi wajib):

| Kode Grup | Nama Opsi | Basis Hitung | Pilihan Default & Harga Tambahan Awal (Rp) |
| :--- | :--- | :--- | :--- |
| `ukuran_kertas` | Ukuran kertas | `halaman` | `a4` (0), `f4` (+200), `a3` (+500) |
| `warna` | Pilihan warna | `halaman` | `hitam_putih` (0), `warna` (+1.000) |
| `jenis_kertas` | Jenis kertas | `halaman` | `hvs_70` (0), `hvs_80` (+100), `art_paper` (+1.000), `glossy` (+1.500) |
| `sisi_cetak` | Sisi cetak | `halaman` | `satu_sisi` (0), `bolak_balik` (+100) |
| `jilid` | Jilid | `rangkap` | `tanpa` (0), `ya` (+5.000) |
| `laminasi_cover` | Laminasi | `rangkap` | `tanpa` (0), `ya` (+2.000) |
| `fotocopy` | Fotocopy | `halaman` (× rangkap fotokopi) | `tanpa` (0), `ya` (+300) |

- **Rumus Kalkulasi Total Biaya (`hitungTotal` di `PesananPrintService.js`):**

$$\text{total\_biaya} = \sum_{i \in \text{rincian}} \left( \text{harga\_layanan}_i \times u_i + \sum_{g \in \text{opsi}} \text{harga\_tambahan}_{i,g} \times v_{i,g} \right)$$

  dengan:
  - $u_i = \text{jumlah\_halaman}_i \times \text{jumlah\_rangkap}_i$ jika satuan layanan `halaman`, atau $\text{jumlah\_rangkap}_i$ jika satuan `rangkap`.
  - $v_{i,g} = \text{jumlah\_halaman}_i \times \text{jumlah\_rangkap\_fotokopi}_i$ jika $g =$ `fotocopy` dan dipilih `ya` (0 jika `tanpa`); selain itu $v_{i,g} = \text{jumlah\_halaman}_i \times \text{jumlah\_rangkap}_i$ untuk basis `halaman`, atau $\text{jumlah\_rangkap}_i$ untuk basis `rangkap`.
- **Rute Legacy `/layanan-print`:** Tetap dipertahankan untuk operasi CRUD koleksi `layananprints` (dilengkapi proteksi hapus jika masih direferensikan oleh `pesananprints`).

### FR-07: Manajemen Inventaris & Pengurangan Stok Otomatis Transaksional
- **Komponen:** `InventarisController.js`, `InventarisSeedService.js`, `KonsumsiStokService.js`, `InventoryManager.jsx`.
- **Kategori Barang:** `bahan_cetak` dan `produk_jual` dengan indeks unik gabungan `(nama, kategori)`.
- **Auto-Seeding Default:** Saat pertama kali diakses, `ensureDefaultStock()` mengisi **22 bahan cetak standar** (dengan `jumlah: 0`) dan mencatat penanda di koleksi `inventarisseeders` (`key: 'bahan-cetak-standar-v2'`) agar hanya berjalan sekali:
  - Kertas HVS A4/A3/F4 (70 gsm & 80 gsm) — 6 item.
  - Kertas Art Paper A4/A3/F4 — 3 item.
  - Kertas Glossy A4/A3/F4 — 3 item.
  - Tinta printer (hitam, cyan, magenta, kuning) — 4 item.
  - Karton cover jilid, Lakban jilid, Spiral jilid, Staples jilid — 4 item.
  - Plastik laminating A4 & A3 — 2 item.
- **CRUD Inventaris Transaksional:** Setiap `create` (`jumlah > 0`), `update` (selisih `jumlah != 0`), dan `remove` (`jumlah > 0`) dieksekusi di dalam transaksi MongoDB dan otomatis menulis riwayat ke `pergerakanstoks` (`sumber: 'manual'`).
- **Pengurangan Stok Otomatis saat Pesanan `selesai` (Transaksi ACID):**
  1. Layanan `scan` tidak mengonsumsi stok.
  2. Layanan `jilid` murni mengonsumsi `Karton cover jilid` sebanyak `2 × jumlah_rangkap`.
  3. Untuk `print`/`fotokopi`: `lembarPerRangkap = bolak_balik ? ceil(jumlah_halaman / 2) : jumlah_halaman`.
  4. Konsumsi kertas dihitung dari `lembarPerRangkap × (printCopies + photocopyCopies)` dengan nama item dinamis (contoh: `Kertas HVS A4 70 gsm`, `Kertas Art Paper A3`).
  5. `finishedSets = printCopies + photocopyCopies`: jika `jilid != 'tanpa'` -> `Karton cover jilid += 2 × finishedSets`; jika `laminasi_cover != 'tanpa'` -> `Plastik laminating {ukuran} += 1 × finishedSets`.
  6. Pengurangan memakai filter atomik `jumlah: { $gte: kebutuhan }`. Jika stok tidak cukup atau barang tidak ditemukan, seluruh transaksi di-rollback dan mengembalikan HTTP 409 beserta detail kekurangan.
  7. Bila berhasil: menyimpan `PergerakanStok` (`sumber: 'pesanan'`, `arah: 'keluar'`), memperbarui `PesananPrint` (`status: 'selesai'`, `selesai_pada`), dan menulis snapshot `LogPenjualan`.

### FR-08: Pemesanan Restok ke Distributor
- **Komponen:** `DistributorOrders.jsx`, `AdminPortal.jsx`.
- Menampilkan daftar barang yang perlu dipesan ulang lengkap dengan pratinjau pesan terformat.
- Menyediakan tombol **Salin daftar** (`navigator.clipboard.writeText`) dan **Kirim lewat WhatsApp** (`https://wa.me/{nomor}?text={pesan_terencode}`, dengan normalisasi awalan `0` -> `62`).
- **Catatan inkonsistensi kode saat ini:** Banner peringatan stok menipis pada `AdminPortal.jsx` dan indikator pada `InventoryManager.jsx` memakai kondisi `batas_minimum > 0 && jumlah <= batas_minimum`, sedangkan daftar pada `DistributorOrders.jsx` memakai ambang tetap `jumlah < 15`. (Lihat Bagian 10.)

### FR-09: Pelaporan Analitik (Log) & Manajemen Pengguna
- **Laporan Penjualan & Pergerakan Stok (`GET /admin/log`, `LogController.js`, `SalesLog.jsx`):**
  - Filter `periode`: `harian` (dikelompokkan per jam `00`–`23`), `bulanan` (per tanggal), `tahunan` (per bulan `01`–`12`), seluruhnya memakai zona waktu **`Asia/Jakarta` (UTC+7)**.
  - Menggabungkan snapshot `logpenjualans` dengan pesanan `selesai`/`diambil` legacy yang belum memiliki snapshot melalui MongoDB `$unionWith`.
  - Menggunakan `$facet` untuk menghasilkan `ringkasan` (jumlah pesanan, omzet, agregasi stok masuk/keluar per satuan), `grafik`, tabel `penjualan`, dan tabel `pergerakan_stok` dengan paginasi **20 baris per halaman**.
- **Manajemen Akun Pengguna (`/admin/pengguna/pelanggan` & `/admin/pengguna/pegawai`, `ManajemenPenggunaController.js`, `PeopleManager.jsx`):**
  - CRUD penuh untuk akun `user` dan `pegawai` (username 3–40 karakter, WA valid, password 8–72 byte).
  - Akun pelanggan yang masih memiliki riwayat di `pesananprints` tidak dapat dihapus (HTTP 409).
  - Pembaruan password menaikkan `token_version` untuk membatalkan JWT lama (berlaku langsung pada `pegawai`).

---

## 6. Kebutuhan Non-Fungsional (NFR)

| Kategori | Persyaratan & Implementasi Aktual |
| :--- | :--- |
| **Keamanan** | Autentikasi JWT HS256; bcrypt 10 rounds; OTP SHA-256 + TTL + rate limit 5 percobaan; pemeriksaan `typeof === 'string'` untuk mencegah injeksi NoSQL; `select: false` pada field `password`; `filterMilikPengguna` mencegah IDOR antar pelanggan; validasi magic bytes gambar; CORS allowlist berbasis `CORS_ORIGIN` dan `VERCEL_URL`. |
| **Kinerja & Skalabilitas** | Reuse koneksi Mongoose antar pemanggilan serverless Vercel (`dbPromise`); pemrosesan hitung halaman paralel dibatasi 2 worker; agregasi `$facet` tunggal; paginasi 20 item per halaman; indeks unik dan komposit pada field pencarian/urut utama. |
| **Keandalan & Integritas Data** | Transaksi multi-dokumen MongoDB ACID pada penyelesaian pesanan dan CRUD inventaris; `counters` atomik (`$inc`) + cek duplikat untuk kode pesanan; pembersihan otomatis file sementara/GridFS ketika upload gagal atau pesanan dihapus; endpoint healthcheck `GET /` terpisah di atas middleware koneksi DB. |
| **Usability & Aksesibilitas** | Desain SPA responsif (`Theme.css`, `Portal.css`, `Management.css`); sinkronisasi tombol back/forward browser via `useBrowserHistory.js`; atribut ARIA (`role="alert"`, `role="status"`, `role="tablist"`, `aria-label`); format Rupiah (`Intl.NumberFormat('id-ID')`) dan tanggal Indonesia. |
| **Observabilitas & Error Handling** | Middleware `logger.js` untuk logging request HTTP; `errorHandler.js` terpusat menerjemahkan error Multer, JSON parse error, Mongoose `ValidationError` (400), `CastError` (400), duplicate key `11000` (409), serta error 500 generik tanpa membocorkan stack trace ke klien. |

---

## 7. Arsitektur Sistem & Spesifikasi Endpoint API

### 7.1 Ringkasan Arsitektur Berlapis

1. **Client Layer (React 19 SPA):** `LandingPage`, `AuthScreen`, `CustomerPortal`, `AdminPortal` berkomunikasi melalui `fetch` (`frontend/src/api.js`) dengan header `Authorization: Bearer <JWT>`.
2. **Routing & Serverless Layer (`vercel.json` / `api/index.js`):** Permintaan ke `/auth`, `/layanan-print`, `/pesanan-print`, `/tarif-print`, dan `/admin` diteruskan ke Express 5 serverless function; sisanya disajikan dari `frontend/dist`.
3. **Middleware Layer:** `logger` -> `cors` -> `express.json` -> `connectDB` -> `verifyToken` -> `hanyaRole` -> `uploadPesanan` -> `notFoundHandler` / `errorHandler`.
4. **Controller & Service Layer:** 8 controller mengelola HTTP I/O, dibantu 6 service domain (`PesananPrintService`, `PenghitungHalamanService`, `KonsumsiStokService`, `InventarisSeedService`, `fileStorageService`, `fonnteService`).
5. **Data Layer:** 10 model Mongoose + 2 koleksi GridFS (`berkasPesanan.files`, `berkasPesanan.chunks`) pada MongoDB Atlas (atau disk lokal saat dev).

### 7.2 Daftar Lengkap Endpoint API

| Method | Path | Akses / Role | Middleware Khusus | Deskripsi |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | Publik | Sebelum `connectDB` | Healthcheck API Jasa Print |
| `POST` | `/auth/register` | Publik | — | Memulai registrasi & kirim OTP WhatsApp (202) |
| `POST` | `/auth/register/verify` | Publik | — | Verifikasi OTP 6 digit & buat akun `user` (201) |
| `POST` | `/auth/register/resend` | Publik | — | Kirim ulang OTP registrasi (cooldown 60 detik) |
| `POST` | `/auth/login` | Publik | — | Login & terbitkan token JWT HS256 |
| `GET` | `/auth/me` | Login (semua role) | `verifyToken` | Baca profil & masa berlaku token aktif |
| `GET` | `/layanan-print` | Login (semua role) | `verifyToken` | Daftar layanan cetak (koleksi legacy) |
| `GET` | `/layanan-print/:id` | Login (semua role) | `verifyToken` | Detail layanan legacy |
| `POST` | `/layanan-print` | `admin` | `verifyToken`, `hanyaRole` | Tambah layanan legacy |
| `PUT` | `/layanan-print/:id` | `admin` | `verifyToken`, `hanyaRole` | Ubah layanan legacy |
| `DELETE` | `/layanan-print/:id` | `admin` | `verifyToken`, `hanyaRole` | Hapus layanan legacy (cek referensi pesanan) |
| `GET` | `/tarif-print` | Login (semua role) | `verifyToken` | Ambil konfigurasi layanan, opsi tarif & info pembayaran |
| `PUT` | `/tarif-print` | `admin` | `verifyToken`, `hanyaRole` | Perbarui seluruh konfigurasi layanan & opsi tarif |
| `POST` | `/tarif-print/layanan` | `admin` | `verifyToken`, `hanyaRole` | Tambah layanan baru ke katalog `TarifPrint` |
| `PUT` | `/tarif-print/layanan/:kode` | `admin` | `verifyToken`, `hanyaRole` | Ubah satu layanan berdasarkan `kode` |
| `DELETE` | `/tarif-print/layanan/:kode` | `admin` | `verifyToken`, `hanyaRole` | Hapus layanan (cek min 1 & tidak dipakai pesanan) |
| `GET` | `/pesanan-print` | Login (semua role) | `verifyToken` | Daftar pesanan (pelanggan: milik sendiri; query `?status=`) |
| `GET` | `/pesanan-print/:id` | Login (pemilik/staf/admin) | `verifyToken` | Detail satu pesanan |
| `GET` | `/pesanan-print/:id/berkas/:fileId` | Login (pemilik/staf/admin) | `verifyToken` | Unduh stream berkas cetak terproteksi |
| `GET` | `/pesanan-print/:id/bukti-pembayaran` | Login (pemilik/staf/admin) | `verifyToken` | Unduh/pratinjau bukti pembayaran terproteksi |
| `POST` | `/pesanan-print/analisis-halaman` | `user`, `admin` | `uploadBerkasPesanan`, `batasTotalUpload` | Hitung jumlah halaman tiap file tanpa membuat pesanan |
| `POST` | `/pesanan-print` | `user`, `admin` | `uploadBerkasPesanan`, `batasTotalUpload` | Buat pesanan online (multi-file + QRIS) |
| `POST` | `/pesanan-print/offline` | `admin`, `pegawai` | `verifyToken`, `hanyaRole` | Buat pesanan walk-in toko (tunai) |
| `POST` | `/pesanan-print/:id/bukti-pembayaran` | `user` (pemilik) | `aksesPesanan`, `uploadBuktiPembayaran`, `batasTotalUpload` | Unggah bukti pembayaran QRIS |
| `PUT` | `/pesanan-print/:id/pembayaran` | `admin`, `pegawai` | `verifyToken`, `hanyaRole` | Konfirmasi atau tolak pembayaran |
| `PUT` | `/pesanan-print/:id/status` | `admin`, `pegawai` | `verifyToken`, `hanyaRole` | Ubah status produksi (`sedang_dikerjakan`/`selesai` + potong stok & log) |
| `PATCH` | `/pesanan-print/:id` | `admin` | `verifyToken`, `hanyaRole` | Edit detail pelanggan/catatan pesanan |
| `DELETE` | `/pesanan-print/:id` | `admin` | `verifyToken`, `hanyaRole` | Hapus pesanan beserta seluruh berkas di storage |
| `GET` | `/admin/stok` | `admin` | `verifyToken`, `hanyaRole` | Daftar stok (auto-seed 22 bahan standar bila belum ada) |
| `POST` | `/admin/stok` | `admin` | `verifyToken`, `hanyaRole` | Tambah item inventaris (+ catat `PergerakanStok` masuk) |
| `PUT` | `/admin/stok/:id` | `admin` | `verifyToken`, `hanyaRole` | Ubah item inventaris (+ catat selisih ke `PergerakanStok`) |
| `DELETE` | `/admin/stok/:id` | `admin` | `verifyToken`, `hanyaRole` | Hapus item inventaris (+ catat `PergerakanStok` keluar) |
| `GET` | `/admin/log` | `admin` | `verifyToken`, `hanyaRole` | Laporan omzet, grafik & pergerakan stok (`periode`, `nilai`, `halaman`, `halaman_pergerakan`) |
| `GET` | `/admin/pengguna/pelanggan` | `admin` | `verifyToken`, `hanyaRole` | Daftar akun pelanggan (`role: 'user'`) |
| `POST` | `/admin/pengguna/pelanggan` | `admin` | `verifyToken`, `hanyaRole` | Buat akun pelanggan |
| `PUT` | `/admin/pengguna/pelanggan/:id` | `admin` | `verifyToken`, `hanyaRole` | Edit akun pelanggan |
| `DELETE` | `/admin/pengguna/pelanggan/:id` | `admin` | `verifyToken`, `hanyaRole` | Hapus akun pelanggan (ditolak jika punya pesanan) |
| `GET` | `/admin/pengguna/pegawai` | `admin` | `verifyToken`, `hanyaRole` | Daftar akun pegawai (`role: 'pegawai'`) |
| `POST` | `/admin/pengguna/pegawai` | `admin` | `verifyToken`, `hanyaRole` | Buat akun pegawai |
| `PUT` | `/admin/pengguna/pegawai/:id` | `admin` | `verifyToken`, `hanyaRole` | Edit akun pegawai (ganti password menaikkan `token_version`) |
| `DELETE` | `/admin/pengguna/pegawai/:id` | `admin` | `verifyToken`, `hanyaRole` | Hapus akun pegawai |

---

## 8. Pemodelan Sistem

### 8.1 Use Case Diagram

Diagram berikut menggambarkan interaksi seluruh aktor manusia dan sistem eksternal dengan fitur-fitur di dalam batas sistem **Print.co (Ruang Cetak)**, termasuk relasi `<<include>>` dan `<<extend>>`.

![Use Case Diagram Print.co](./use_case_printco.svg)

<details>
<summary>Lihat versi teks Mermaid</summary>

```mermaid
flowchart LR
    %% Aktor Utama & Eksternal
    Pelanggan(["Pelanggan (user)"])
    Pegawai(["Pegawai (pegawai)"])
    Admin(["Admin / Pemilik Toko (admin)"])
    Fonnte(["Fonnte WhatsApp Gateway"])
    Distributor(["Distributor Barang"])
    LibreOffice(["LibreOffice Renderer (Lokal)"])

    subgraph SYS["Sistem Print.co (Ruang Cetak)"]
        subgraph AUTH["Modul Autentikasi & Publik"]
            UC01(["UC-01: Lihat Landing Page & Info Layanan"])
            UC02(["UC-02: Registrasi Akun Pelanggan"])
            UC03(["UC-03: Verifikasi / Kirim Ulang OTP WA"])
            UC04(["UC-04: Login & Kelola Sesi JWT"])
        end

        subgraph ORDER["Modul Pemesanan & Pembayaran"]
            UC05(["UC-05: Buat Pesanan Cetak Online"])
            UC06(["UC-06: Analisis Jumlah Halaman Berkas"])
            UC07(["UC-07: Hitung Estimasi Biaya Tarif"])
            UC08(["UC-08: Lihat QRIS & Unggah Bukti Bayar"])
            UC09(["UC-09: Pantau Riwayat & Unduh Berkas"])
        end

        subgraph PROD["Modul Antrean & Produksi"]
            UC10(["UC-10: Catat Pesanan Toko (Walk-in)"])
            UC11(["UC-11: Lihat Antrean & Unduh Berkas Cetak"])
            UC12(["UC-12: Verifikasi Pembayaran (QRIS / Tunai)"])
            UC13(["UC-13: Update Status Produksi Pesanan"])
            UC14(["UC-14: Potong Stok & Catat Log Penjualan"])
            UC15(["UC-15: Edit Detail / Hapus Pesanan"])
        end

        subgraph MGMT["Modul Manajemen & Analitik"]
            UC16(["UC-16: Kelola Katalog Layanan & Tarif"])
            UC17(["UC-17: Kelola Inventaris & Stok Barang"])
            UC18(["UC-18: Buat & Kirim Pesanan Restok"])
            UC19(["UC-19: Lihat Log Penjualan & Grafik Omzet"])
            UC20(["UC-20: Kelola Akun Pelanggan & Pegawai"])
        end
    end

    %% Relasi Aktor -> Use Case
    Pelanggan --> UC01
    Pelanggan --> UC02
    Pelanggan --> UC03
    Pelanggan --> UC04
    Pelanggan --> UC05
    Pelanggan --> UC08
    Pelanggan --> UC09

    Pegawai --> UC04
    Pegawai --> UC10
    Pegawai --> UC11
    Pegawai --> UC12
    Pegawai --> UC13

    Admin --> UC04
    Admin --> UC05
    Admin --> UC10
    Admin --> UC11
    Admin --> UC12
    Admin --> UC13
    Admin --> UC15
    Admin --> UC16
    Admin --> UC17
    Admin --> UC18
    Admin --> UC19
    Admin --> UC20

    %% Relasi Include & Extend
    UC02 -. "«include»" .-> UC03
    UC05 -. "«include»" .-> UC06
    UC05 -. "«include»" .-> UC07
    UC10 -. "«include»" .-> UC07
    UC13 -. "«include»" .-> UC14
    UC08 -. "«extend»" .-> UC09

    %% Aktor Sistem Eksternal
    UC03 --> Fonnte
    UC06 -. "Dokumen Office (lokal)" .-> LibreOffice
    UC18 --> Distributor
```

</details>

#### Tabel Ringkasan Spesifikasi Use Case

| Kode | Nama Use Case | Aktor Utama | Ringkasan Alur & Aturan Bisnis |
| :--- | :--- | :--- | :--- |
| **UC-01** | Lihat Landing Page & Info Layanan | Pelanggan | Menampilkan layanan Print, Jilid, Laminasi, Fotocopy dan 6 langkah pemesanan. |
| **UC-02** | Registrasi Akun Pelanggan | Pelanggan | Validasi username/WA/password, simpan pending di `registrationotps`, memicu UC-03. |
| **UC-03** | Verifikasi / Kirim Ulang OTP WA | Pelanggan, Fonnte | Kirim 6 digit OTP via Fonnte, TTL 10 menit, maks 5 percobaan, cooldown 60 detik. |
| **UC-04** | Login & Kelola Sesi JWT | Semua Peran | Terbitkan JWT HS256; sesi pegawai diverifikasi via `token_version`. |
| **UC-05** | Buat Pesanan Cetak Online | Pelanggan, Admin | Upload maks 20 file (PDF/gambar/Office lokal), pilih spesifikasi per file, bayar QRIS. |
| **UC-06** | Analisis Jumlah Halaman Berkas | Sistem, LibreOffice | Hitung halaman via `pdf-lib`, magic bytes gambar, atau LibreOffice (lokal). |
| **UC-07** | Hitung Estimasi Biaya Tarif | Sistem | Server-side calculation menggunakan singleton `TarifPrint`. |
| **UC-08** | Lihat QRIS & Unggah Bukti Bayar | Pelanggan | Unggah bukti PDF/PNG/JPG, status pembayaran berubah menjadi `menunggu_verifikasi`. |
| **UC-09** | Pantau Riwayat & Unduh Berkas | Pelanggan | Melihat progres pesanan milik sendiri & mengunduh file yang pernah diunggah. |
| **UC-10** | Catat Pesanan Toko (Walk-in) | Pegawai, Admin | Pesanan offline tunai tanpa akun pelanggan; opsi langsung `lunas` atau `belum_dibayar`. |
| **UC-11** | Lihat Antrean & Unduh Berkas Cetak | Pegawai, Admin | Pencarian & filter status; mengunduh berkas cetak dan pratinjau bukti bayar. |
| **UC-12** | Verifikasi Pembayaran | Pegawai, Admin | Konfirmasi (`lunas`) / tolak (`ditolak`) bukti QRIS, atau konfirmasi tunai walk-in. |
| **UC-13** | Update Status Produksi Pesanan | Pegawai, Admin | Transisi `belum_dikerjakan` -> `sedang_dikerjakan` -> `selesai` (wajib `lunas`). |
| **UC-14** | Potong Stok & Catat Log Penjualan | Sistem | Eksekusi transaksi ACID saat status menjadi `selesai` (`KonsumsiStokService` + `LogPenjualan`). |
| **UC-15** | Edit Detail / Hapus Pesanan | Admin | Memperbarui data kontak/catatan atau menghapus pesanan beserta seluruh file di storage. |
| **UC-16** | Kelola Katalog Layanan & Tarif | Admin | CRUD layanan (maks 30) & harga tambahan 7 grup opsi spesifikasi (`TarifPrint`). |
| **UC-17** | Kelola Inventaris & Stok Barang | Admin | CRUD bahan cetak & produk jual + pencatatan otomatis `PergerakanStok` manual. |
| **UC-18** | Buat & Kirim Pesanan Restok | Admin, Distributor | Susun daftar barang stok menipis, salin clipboard atau kirim ke `wa.me` distributor. |
| **UC-19** | Lihat Log Penjualan & Grafik Omzet | Admin | Agregasi harian/bulanan/tahunan zona `Asia/Jakarta` + pergerakan stok berpaginasi. |
| **UC-20** | Kelola Akun Pelanggan & Pegawai | Admin | CRUD akun `user` (blokir hapus jika ada pesanan) & `pegawai` (rotasi `token_version`). |

---

### 8.2 ERD — Entity Relationship Diagram (Konseptual / Logis)

Diagram ini merepresentasikan entitas bisnis logis, atribut kunci utama, serta kardinalitas antar entitas pada domain **Print.co**, independen dari detail fisik BSON/GridFS MongoDB.

![ERD Konseptual Print.co](./erd_printco.svg)

<details>
<summary>Lihat versi teks Mermaid</summary>

```mermaid
erDiagram
    PENGGUNA ||--o{ PESANAN_PRINT : "memiliki (online)"
    OTP_REGISTRASI |o..o| PENGGUNA : "diverifikasi menjadi"
    PESANAN_PRINT ||--|{ RINCIAN_LAYANAN : "memuat"
    PESANAN_PRINT ||--o{ BERKAS_PESANAN : "melampirkan"
    TARIF_PRINT ||--o{ RINCIAN_LAYANAN : "menentukan tarif"
    LAYANAN_PRINT_LEGACY |o--o{ RINCIAN_LAYANAN : "referensi legacy"
    COUNTER ||--o{ PESANAN_PRINT : "menerbitkan kode"
    PESANAN_PRINT ||--o| LOG_PENJUALAN : "menghasilkan snapshot"
    PESANAN_PRINT ||--o{ PERGERAKAN_STOK : "memicu pemakaian"
    INVENTARIS ||--o{ PERGERAKAN_STOK : "dicatat mutasinya"

    PENGGUNA {
        ObjectId id PK
        String username UK
        String no_whatsapp
        String password_hash
        Enum role
        Number token_version
    }

    OTP_REGISTRASI {
        ObjectId id PK
        String username UK
        String no_whatsapp
        String otp_hash
        Date expires_at
        Number attempts
    }

    PESANAN_PRINT {
        ObjectId id PK
        String kode_pesanan UK
        ObjectId pemilik FK
        String nama_pelanggan
        String no_whatsapp
        Number total_biaya
        Enum metode_pembayaran
        Enum sumber_pesanan
        Enum status_pembayaran
        Enum status
        Date selesai_pada
    }

    RINCIAN_LAYANAN {
        ObjectId id PK
        String kode_layanan
        String nama_layanan
        Number jumlah_halaman
        Number jumlah_rangkap
        Number jumlah_rangkap_fotokopi
        Number berkas_index
        Subdoc spesifikasi
    }

    BERKAS_PESANAN {
        ObjectId id PK
        String nama_asli
        String kunci_simpan
        String mime_type
        Number ukuran_byte
        Enum jenis_berkas
    }

    TARIF_PRINT {
        ObjectId id PK
        String kunci UK
        Array_Subdoc layanan
        Array_Subdoc opsi
    }

    LAYANAN_PRINT_LEGACY {
        ObjectId id PK
        String nama UK
        Number harga_per_unit
        String satuan
    }

    COUNTER {
        String id PK
        Number urutan
    }

    INVENTARIS {
        ObjectId id PK
        String nama UK
        Enum kategori UK
        Number jumlah
        String satuan
        Number batas_minimum
        Number harga_jual
    }

    PERGERAKAN_STOK {
        ObjectId id PK
        ObjectId inventaris FK
        ObjectId pesanan FK
        String nama_barang
        Enum arah
        Number jumlah
        Enum sumber
        String alasan
    }

    LOG_PENJUALAN {
        ObjectId id PK
        ObjectId pesanan FK, UK
        String kode_pesanan
        String nama_pelanggan
        Number total_biaya
        Enum sumber_pesanan
        Date selesai_pada
    }
```

</details>

#### Penjelasan Relasi & Kardinalitas Logis

| Relasi | Kardinalitas | Keterangan Bisnis |
| :--- | :---: | :--- |
| `PENGGUNA` -> `PESANAN_PRINT` | `1 : 0..N` | Satu pelanggan dapat membuat banyak pesanan online. Pesanan toko (`walk-in`) tidak terikat ke akun pelanggan (`pemilik` opsional/null). |
| `OTP_REGISTRASI` -> `PENGGUNA` | `0..1 : 0..1` | Data registrasi sementara dihapus setelah OTP valid dan akun pelanggan dibuat di `PENGGUNA`. |
| `PESANAN_PRINT` -> `RINCIAN_LAYANAN` | `1 : 1..N` | Setiap pesanan minimal memiliki satu item layanan cetak. |
| `PESANAN_PRINT` -> `BERKAS_PESANAN` | `1 : 0..N` | Pesanan online melampirkan 1–20 berkas cetak (+ maks 1 bukti bayar); pesanan walk-in dapat tanpa lampiran. |
| `TARIF_PRINT` -> `RINCIAN_LAYANAN` | `1 : 0..N` | Dokumen konfigurasi tunggal menjadi acuan validasi kode layanan dan harga saat pesanan dibuat. |
| `LAYANAN_PRINT_LEGACY` -> `RINCIAN_LAYANAN` | `0..1 : 0..N` | Relasi kompatibilitas mundur untuk membaca pesanan lama yang memakai referensi `ObjectId` layanan. |
| `COUNTER` -> `PESANAN_PRINT` | `1 : 0..N` | Penghitung atomik menghasilkan kode unik `PSN-XXX` untuk setiap pesanan baru. |
| `PESANAN_PRINT` -> `LOG_PENJUALAN` | `1 : 0..1` | Satu pesanan yang mencapai status `selesai` menghasilkan tepat satu snapshot penjualan. |
| `PESANAN_PRINT` -> `PERGERAKAN_STOK` | `1 : 0..N` | Penyelesaian satu pesanan dapat memicu pengurangan beberapa jenis bahan cetak (kertas, karton, plastik laminating). |
| `INVENTARIS` -> `PERGERAKAN_STOK` | `1 : 0..N` | Setiap perubahan stok (manual maupun dari pesanan) tercatat sebagai riwayat keluar/masuk. |

---

### 8.3 ERD Fisik — Physical ERD (MongoDB / Mongoose & GridFS)

Diagram berikut memodelkan **koleksi fisik aktual** yang dibuat oleh Mongoose dan GridFS pada MongoDB Atlas, lengkap dengan nama koleksi, tipe data BSON, kunci (`PK`, `FK`, `UK`), subdokumen embedded, serta relasi referensi `ObjectId` maupun kunci string GridFS (`gfs_<id>`).

![ERD Fisik Print.co](./erd_fisik_printco.svg)

<details>
<summary>Lihat versi teks Mermaid</summary>

```mermaid
erDiagram
    users ||--o{ pesananprints : "pemilik_ObjectId"
    layananprints |o--o{ pesananprints : "layanan_legacy_ObjectId"
    pesananprints ||--o| logpenjualans : "pesanan_ObjectId_unique"
    pesananprints ||--o{ pergerakanstoks : "pesanan_ObjectId"
    inventaris ||--o{ pergerakanstoks : "inventaris_ObjectId"
    counters ||..o{ pesananprints : "urutan_to_kode_pesanan"
    tarifprints ||..o{ pesananprints : "kode_layanan_lookup"
    inventarisseeders ||..o{ inventaris : "seed_key_guard"
    pesananprints }o..o{ berkasPesanan_files : "kunci_simpan_gfs_id"
    berkasPesanan_files ||--|{ berkasPesanan_chunks : "files_id_ObjectId"

    users {
        ObjectId _id PK
        String username UK
        String no_whatsapp
        String password
        String role
        Number token_version
        Date createdAt
        Date updatedAt
    }

    registrationotps {
        ObjectId _id PK
        String username UK
        String no_whatsapp
        String password_hash
        String otp_hash
        Date expires_at
        Date resend_at
        Number attempts
        Date createdAt
        Date updatedAt
    }

    pesananprints {
        ObjectId _id PK
        String kode_pesanan UK
        ObjectId pemilik FK
        String nama_pelanggan
        String no_whatsapp
        Subdoc kontak
        Array_Subdoc rincian_layanan
        Subdoc spesifikasi
        String catatan
        Array_Subdoc berkas
        ObjectId layanan FK
        Number jumlah
        Number total_biaya
        String metode_pembayaran
        String sumber_pesanan
        String status_pembayaran
        Subdoc bukti_pembayaran
        Date selesai_pada
        String status
        Date createdAt
        Date updatedAt
    }

    tarifprints {
        ObjectId _id PK
        String kunci UK
        Array_Subdoc layanan
        Array_Subdoc opsi
        Date createdAt
        Date updatedAt
    }

    layananprints {
        ObjectId _id PK
        String nama UK
        Number harga_per_unit
        String satuan
        Date createdAt
        Date updatedAt
    }

    inventaris {
        ObjectId _id PK
        String nama UK
        String kategori UK
        Number jumlah
        String satuan
        Number batas_minimum
        Number harga_jual
        Date createdAt
        Date updatedAt
    }

    pergerakanstoks {
        ObjectId _id PK
        ObjectId inventaris FK
        String nama_barang
        String satuan
        String arah
        Number jumlah
        String sumber
        String alasan
        ObjectId pesanan FK
        String kode_pesanan
        Date createdAt
        Date updatedAt
    }

    logpenjualans {
        ObjectId _id PK
        ObjectId pesanan FK, UK
        String kode_pesanan
        String nama_pelanggan
        Number total_biaya
        String sumber_pesanan
        Date selesai_pada
        Array_Subdoc rincian_layanan
        Date createdAt
        Date updatedAt
    }

    counters {
        String _id PK
        Number urutan
    }

    inventarisseeders {
        ObjectId _id PK
        String key UK
        Date createdAt
        Date updatedAt
    }

    berkasPesanan_files {
        ObjectId _id PK
        Number length
        Number chunkSize
        Date uploadDate
        String filename
        Subdoc metadata
    }

    berkasPesanan_chunks {
        ObjectId _id PK
        ObjectId files_id FK
        Number n
        BinData data
    }
```

</details>

#### Struktur Subdokumen Embedded (Mongoose Schemas)

| Subdokumen | Dipakai Pada Koleksi | Field & Tipe Fisik |
| :--- | :--- | :--- |
| **`kontakSchema`** (`_id: false`) | `pesananprints.kontak` | `no_hp: String`, `email: String` (legacy) |
| **`spesifikasiSchema`** (`_id: false`) | `pesananprints.spesifikasi` & `rincian_layanan[].spesifikasi` | `ukuran_kertas`, `warna`, `jenis_kertas`, `sisi_cetak`, `jilid`, `laminasi_cover`, `fotocopy` (seluruhnya `String`) |
| **`rincianLayananSchema`** | `pesananprints.rincian_layanan[]` | `kode_layanan: String`, `nama_layanan: String`, `jumlah_halaman: Number (min 1)`, `jumlah_rangkap: Number (min 1)`, `jumlah_rangkap_fotokopi: Number (min 1)`, `berkas_index: Number (min 0)`, `spesifikasi: Subdoc`, `layanan: ObjectId (ref LayananPrint)`, `jumlah: Number (min 1)` |
| **`fileSchema`** | `pesananprints.berkas[]` & `pesananprints.bukti_pembayaran` | `nama_asli: String`, `kunci_simpan: String (regex 40-hex atau gfs_24-hex)`, `mime_type: String`, `ukuran_byte: Number (min 1)`, `diunggah_pada: Date` |
| **`layananSchema`** (`_id: false`) | `tarifprints.layanan[]` | `kode: String (regex ^[a-z0-9][a-z0-9_-]{1,39}$)`, `nama: String`, `satuan: Enum['halaman','rangkap']`, `harga_per_unit: Number (min 0)` |
| **`opsiSchema`** (`_id: false`) | `tarifprints.opsi[]` | `kode: Enum (7 kode opsi)`, `nama: String`, `basis: Enum['halaman','rangkap']`, `pilihan: [pilihanSchema]` |
| **`pilihanSchema`** (`_id: false`) | `tarifprints.opsi[].pilihan[]` | `kode: String`, `nama: String`, `harga_tambahan: Number (min 0)` |
| **`ringkasanLayananSchema`** (`_id: false`) | `logpenjualans.rincian_layanan[]` | `nama_layanan: String`, `jumlah_halaman: Number (min 0)`, `jumlah_rangkap: Number (min 0)` |
| **`metadata` GridFS** | `berkasPesanan.files.metadata` | `contentType: String` |

#### Daftar Indeks Fisik MongoDB

| Koleksi | Definisi Indeks | Sifat / Tujuan |
| :--- | :--- | :--- |
| `users` | `{ username: 1 }` | Unique index — mencegah duplikasi akun, mempercepat login |
| `registrationotps` | `{ username: 1 }` | Unique index — satu permintaan OTP aktif per username |
| `registrationotps` | `{ expires_at: 1 }` | **TTL index (`expires: 0`)** — penghapusan otomatis OTP kedaluwarsa |
| `pesananprints` | `{ kode_pesanan: 1 }` | Unique index — kode `PSN-XXX` unik global |
| `pesananprints` | `{ pemilik: 1 }` | Index — mempercepat query daftar pesanan per pelanggan |
| `tarifprints` | `{ kunci: 1 }` | Unique index — memastikan singleton dokumen `utama` |
| `layananprints` | `{ nama: 1 }` | Unique index — mencegah duplikasi nama layanan legacy |
| `inventaris` | `{ nama: 1, kategori: 1 }` | **Compound Unique index** — keunikan nama barang per kategori |
| `pergerakanstoks` | `{ createdAt: -1, arah: 1 }` | Compound index — mempercepat filter laporan log pergerakan stok |
| `pergerakanstoks` | `{ pesanan: 1, createdAt: -1 }` | Compound index — penelusuran mutasi stok per pesanan |
| `logpenjualans` | `{ pesanan: 1 }` | Unique index — menjamin maksimal 1 snapshot per pesanan selesai |
| `logpenjualans` | `{ selesai_pada: -1 }` | Index — mempercepat agregasi grafik omzet & riwayat penjualan |
| `inventarisseeders` | `{ key: 1 }` | Unique index — mencegah auto-seeding ganda |
| `berkasPesanan.chunks` | `{ files_id: 1, n: 1 }` | Unique index bawaan GridFS untuk merakit ulang stream file |

> **Catatan Penyimpanan Lokal (Non-Produksi):** Pada `NODE_ENV !== 'production'` dan bukan Vercel, berkas fisik disimpan pada sistem berkas lokal `uploads/pesanan/<40-hex-char>` tanpa membuat dokumen pada `berkasPesanan.files` maupun `berkasPesanan.chunks`.

---

### 8.4 DFD Context — Diagram Konteks

Diagram Konteks memosisikan **Print.co** sebagai satu proses tunggal (`0.`) dan memperlihatkan seluruh aliran data masuk dan keluar dengan 5 entitas eksternal.

![DFD Context Print.co](./dfd_context_printco.svg)

<details>
<summary>Lihat versi teks Mermaid</summary>

```mermaid
flowchart LR
    Pelanggan["Pelanggan"]
    Pegawai["Pegawai"]
    Admin["Admin (Pemilik Toko)"]
    Fonnte["Fonnte WhatsApp Gateway"]
    Distributor["Distributor"]

    P0(("0. Sistem Informasi Jasa Print Print.co"))

    %% Pelanggan
    Pelanggan -- "Data registrasi, OTP, kredensial login, berkas cetak, spesifikasi & catatan, bukti bayar QRIS" --> P0
    P0 -- "Token sesi, katalog tarif & QRIS, hasil hitung halaman, kode & status pesanan, berkas unduhan" --> Pelanggan

    %% Pegawai
    Pegawai -- "Kredensial login, data pesanan toko walk-in, keputusan verifikasi bayar, pembaruan status produksi" --> P0
    P0 -- "Token sesi, daftar antrean, detail & berkas cetak, bukti bayar pelanggan, notifikasi status" --> Pegawai

    %% Admin
    Admin -- "Kredensial login, kelola tarif & layanan, kelola stok, edit/hapus pesanan, kelola akun, filter laporan, nomor WA distributor" --> P0
    P0 -- "Token sesi, antrean pesanan, alert stok menipis, draf pesan restok, grafik omzet, log penjualan & pergerakan stok, data akun" --> Admin

    %% Fonnte
    P0 -- "Request kirim pesan OTP 6 digit & nomor WA tujuan" --> Fonnte
    Fonnte -- "Status pengiriman OTP (berhasil / gagal)" --> P0

    %% Distributor
    P0 -- "Tautan & draf pesan daftar barang stok menipis (WhatsApp)" --> Distributor
```

</details>

#### Tabel Aliran Data Diagram Konteks

| Sumber | Tujuan | Data yang Mengalir |
| :--- | :--- | :--- |
| Pelanggan | Sistem 0 | Data registrasi, kode OTP, kredensial login, file cetak, spesifikasi pesanan, catatan, bukti bayar QRIS |
| Sistem 0 | Pelanggan | Token JWT, info layanan & tarif, gambar QRIS, jumlah halaman terdeteksi, kode `PSN-XXX`, total biaya, status pesanan, unduhan file |
| Pegawai | Sistem 0 | Kredensial login, data pesanan walk-in (tunai), keputusan `konfirmasi`/`tolak` bayar, update status produksi |
| Sistem 0 | Pegawai | Token JWT, antrean pesanan, rincian instruksi cetak, file cetak, pratinjau bukti pembayaran |
| Admin | Sistem 0 | Kredensial login, konfigurasi tarif/layanan, data CRUD inventaris, edit/hapus pesanan, CRUD akun pelanggan/pegawai, filter periode log, nomor WA distributor |
| Sistem 0 | Admin | Token JWT, seluruh antrean pesanan, peringatan stok menipis, draf pesan restok, laporan ringkasan & grafik omzet, riwayat penjualan & pergerakan stok, daftar akun |
| Sistem 0 | Fonnte | API Token, nomor WA ternormalisasi (`62...`), teks kode OTP 6 digit |
| Fonnte | Sistem 0 | Status respons pengiriman HTTP/JSON |
| Sistem 0 | Distributor | Pesan daftar barang stok menipis melalui tautan `https://wa.me/...` |

---

### 8.5 DFD Level 0 — Overview Diagram

Diagram Level 0 mendekomposisi **Proses 0** menjadi **7 proses utama** dan **7 data store (`D1`–`D7`)**, dengan entitas eksternal dan aliran batas luar yang seimbang (*balanced*) terhadap Diagram Konteks.

![DFD Level 0 Print.co](./dfd_level0_printco.svg)

<details>
<summary>Lihat versi teks Mermaid</summary>

```mermaid
flowchart TB
    %% Entitas Eksternal
    Pelanggan["Pelanggan"]
    Pegawai["Pegawai"]
    Admin["Admin (Pemilik Toko)"]
    Fonnte["Fonnte WhatsApp Gateway"]
    Distributor["Distributor"]

    %% Proses Utama
    P1(("1.0 Autentikasi & Verifikasi OTP"))
    P2(("2.0 Pemesanan Cetak & Analisis Halaman"))
    P3(("3.0 Pembayaran & Verifikasi Bukti"))
    P4(("4.0 Produksi Pesanan & Pencatatan Transaksi"))
    P5(("5.0 Pengelolaan Katalog Layanan & Tarif"))
    P6(("6.0 Pengelolaan Inventaris & Restok Distributor"))
    P7(("7.0 Manajemen Pengguna & Pelaporan Analitik"))

    %% Data Store
    D1[("D1: Data Pengguna & OTP")]
    D2[("D2: Katalog Layanan & Tarif")]
    D3[("D3: Data Pesanan & Counter")]
    D4[("D4: Penyimpanan Berkas & Bukti")]
    D5[("D5: Data Inventaris")]
    D6[("D6: Log Pergerakan Stok")]
    D7[("D7: Log Penjualan")]

    %% 1.0 Autentikasi
    Pelanggan -- "Data registrasi, OTP, login" --> P1
    Pegawai -- "Kredensial login" --> P1
    Admin -- "Kredensial login" --> P1
    P1 -- "Permintaan kirim OTP" --> Fonnte
    Fonnte -- "Status kirim OTP" --> P1
    P1 -- "Simpan/cek OTP & akun" --> D1
    P1 -- "Token sesi & profil" --> Pelanggan
    P1 -- "Token sesi & profil" --> Pegawai
    P1 -- "Token sesi & profil" --> Admin

    %% 2.0 Pemesanan
    Pelanggan -- "Berkas cetak, spesifikasi, catatan" --> P2
    Pegawai -- "Data pesanan toko (walk-in)" --> P2
    Admin -- "Pesanan baru / edit / hapus" --> P2
    D2 -- "Daftar layanan & tarif aktif" --> P2
    P2 -- "Simpan/hapus berkas cetak" --> D4
    P2 -- "Simpan pesanan & ambil kode PSN" --> D3
    P2 -- "Hasil hitung halaman, kode & total" --> Pelanggan
    P2 -- "Konfirmasi pesanan toko" --> Pegawai

    %% 3.0 Pembayaran
    Pelanggan -- "Bukti pembayaran QRIS" --> P3
    Pegawai -- "Keputusan konfirmasi/tolak bayar" --> P3
    Admin -- "Keputusan konfirmasi/tolak bayar" --> P3
    D2 -- "Info pembayaran QRIS" --> P3
    P3 -- "Simpan/baca bukti bayar" --> D4
    P3 -- "Update status pembayaran" --> D3
    P3 -- "Info QRIS & status bayar" --> Pelanggan
    P3 -- "Pratinjau bukti & status bayar" --> Pegawai

    %% 4.0 Produksi
    Pegawai -- "Update status mulai / selesai" --> P4
    Admin -- "Update status mulai / selesai" --> P4
    D3 -- "Data pesanan lunas" --> P4
    D4 -- "Stream berkas cetak" --> P4
    P4 -- "Berkas cetak & antrean kerja" --> Pegawai
    P4 -- "Status progres pesanan" --> Pelanggan
    P4 -- "Update status selesai" --> D3
    P4 -- "Kurangi stok bahan cetak" --> D5
    P4 -- "Catat stok keluar pesanan" --> D6
    P4 -- "Simpan snapshot penjualan" --> D7

    %% 5.0 Katalog & Tarif
    Admin -- "Perubahan layanan & tarif opsi" --> P5
    P5 -- "Simpan/baca katalog tarif" --> D2
    P5 -- "Konfirmasi katalog terbaru" --> Admin
    D2 -- "Katalog tarif & opsi cetak" --> Pelanggan

    %% 6.0 Inventaris & Distributor
    Admin -- "CRUD barang & nomor WA distributor" --> P6
    P6 -- "Simpan/baca stok barang" --> D5
    P6 -- "Catat pergerakan stok manual" --> D6
    P6 -- "Alert stok menipis & draf pesan" --> Admin
    P6 -- "Draf pesanan restok (WA)" --> Distributor

    %% 7.0 Manajemen Pengguna & Pelaporan
    Admin -- "CRUD pelanggan/pegawai & filter log" --> P7
    P7 -- "Kelola data akun" --> D1
    D3 -- "Cek riwayat pesanan & data legacy" --> P7
    D6 -- "Data mutasi stok" --> P7
    D7 -- "Data transaksi selesai" --> P7
    P7 -- "Laporan omzet, grafik, stok & daftar akun" --> Admin
```

</details>

#### Tabel Dekomposisi & Verifikasi Balancing (Konteks vs Level 0)

| Proses Level 0 | Data Store Terkait | Aliran Batas Eksternal yang Terpetakan dari Konteks |
| :--- | :--- | :--- |
| **1.0 Autentikasi & Verifikasi OTP** | `D1` | Pelanggan/Pegawai/Admin (login, registrasi, OTP, token), Fonnte (kirim & status OTP) |
| **2.0 Pemesanan Cetak & Analisis Halaman** | `D2`, `D3`, `D4` | Pelanggan (upload berkas, spesifikasi, hasil halaman, total), Pegawai (pesanan walk-in), Admin (edit/hapus/buat) |
| **3.0 Pembayaran & Verifikasi Bukti** | `D2`, `D3`, `D4` | Pelanggan (QRIS, bukti bayar, status), Pegawai & Admin (verifikasi/tolak/konfirmasi tunai) |
| **4.0 Produksi Pesanan & Pencatatan Transaksi** | `D3`, `D4`, `D5`, `D6`, `D7` | Pegawai & Admin (unduh berkas, ubah status), Pelanggan (pantau status selesai) |
| **5.0 Pengelolaan Katalog Layanan & Tarif** | `D2` | Admin (kelola layanan/tarif), Pelanggan (baca katalog & harga) |
| **6.0 Pengelolaan Inventaris & Restok Distributor** | `D5`, `D6` | Admin (CRUD stok, alert, nomor WA distributor), Distributor (draf pesan restok) |
| **7.0 Manajemen Pengguna & Pelaporan Analitik** | `D1`, `D3`, `D6`, `D7` | Admin (CRUD akun pelanggan/pegawai, filter log, grafik omzet & laporan) |

---

### 8.6 DFD Logis — Logical DFD

DFD Logis berfokus sepenuhnya pada **APA** aktivitas bisnis dan aliran informasi yang terjadi, **tanpa** menyebut nama teknologi, library, protokol HTTP, database, maupun struktur folder kode.

![DFD Logis Print.co](./dfd_logis_printco.svg)

<details>
<summary>Lihat versi teks Mermaid</summary>

```mermaid
flowchart LR
    %% Aktor Bisnis
    P_EXT["Pelanggan"]
    S_EXT["Staf Percetakan"]
    M_EXT["Pemilik Usaha"]
    G_EXT["Layanan Pesan Eksternal"]
    V_EXT["Pemasok Bahan"]

    %% Proses Bisnis Murni
    L1(("Mendaftarkan & Memverifikasi Identitas"))
    L2(("Menerima & Menghitung Nilai Pesanan"))
    L3(("Memvalidasi Bukti Pembayaran"))
    L4(("Melaksanakan Pencetakan & Penyelesaian"))
    L5(("Menetapkan Katalog & Kebijakan Harga"))
    L6(("Mengendalikan Persediaan & Pengadaan"))
    L7(("Menyusun Laporan Kinerja Usaha"))

    %% Penyimpanan Data Logis
    LD1[("Arsip Akun & Kode Verifikasi")]
    LD2[("Daftar Harga & Layanan")]
    LD3[("Buku Pesanan")]
    LD4[("Arsip Dokumen & Bukti Bayar")]
    LD5[("Kartu Persediaan Bahan")]
    LD6[("Catatan Keluar-Masuk Bahan")]
    LD7[("Buku Besar Penjualan")]

    P_EXT -- "Identitas diri & kode konfirmasi" --> L1
    L1 -- "Permintaan penyampaian kode" --> G_EXT
    L1 -- "Hak akses masuk" --> P_EXT
    L1 -- "Hak akses masuk" --> S_EXT
    L1 -- "Hak akses masuk" --> M_EXT
    L1 <--> LD1

    P_EXT -- "Dokumen & instruksi cetak" --> L2
    S_EXT -- "Permintaan cetak di tempat" --> L2
    LD2 -- "Aturan tarif cetak" --> L2
    L2 -- "Berkas asli" --> LD4
    L2 -- "Rincian pesanan & tagihan" --> LD3
    L2 -- "Jumlah halaman & tagihan" --> P_EXT

    P_EXT -- "Tanda bukti lunas" --> L3
    S_EXT -- "Pemeriksaan uang / bukti" --> L3
    L3 -- "Salinan bukti" --> LD4
    L3 -- "Status kelunasan" --> LD3
    L3 -- "Kabar konfirmasi bayar" --> P_EXT

    S_EXT -- "Laporan mulai & selesai cetak" --> L4
    LD3 -- "Antrean pesanan lunas" --> L4
    LD4 -- "Dokumen siap cetak" --> L4
    L4 -- "Pengurangan bahan terpakai" --> LD5
    L4 -- "Catatan pemakaian bahan" --> LD6
    L4 -- "Nilai transaksi selesai" --> LD7
    L4 -- "Pemberitahuan selesai ambil" --> P_EXT

    M_EXT -- "Kebijakan layanan & tarif" --> L5
    L5 <--> LD2

    M_EXT -- "Penyesuaian stok fisik" --> L6
    L6 <--> LD5
    L6 -- "Catatan mutasi manual" --> LD6
    L6 -- "Daftar kekurangan stok" --> M_EXT
    L6 -- "Daftar permintaan bahan" --> V_EXT

    M_EXT -- "Permintaan rekap periode" --> L7
    LD7 -- "Transaksi selesai" --> L7
    LD6 -- "Riwayat bahan" --> L7
    LD3 -- "Arsip pesanan terdahulu" --> L7
    LD1 -- "Data pelanggan & staf" --> L7
    L7 -- "Rekap pendapatan, stok & akun" --> M_EXT
```

</details>

---

### 8.7 DFD Fisik — Physical DFD

DFD Fisik berfokus pada **BAGAIMANA** sistem benar-benar diimplementasikan secara teknis: komponen antarmuka React, middleware Express, library pemrosesan, protokol eksternal, dan nama koleksi fisik MongoDB/GridFS.

![DFD Fisik Print.co](./dfd_fisik_printco.svg)

<details>
<summary>Lihat versi teks Mermaid</summary>

```mermaid
flowchart LR
    %% Antarmuka Klien & Layanan Eksternal
    UI_C["Browser SPA (CustomerPortal.jsx + localStorage)"]
    UI_S["Browser SPA (AdminPortal.jsx / StaffOrderWorkspace.jsx)"]
    UI_A["Browser SPA (AdminPortal.jsx / SalesLog.jsx / PeopleManager.jsx)"]
    FONNTE["Fonnte REST API (POST api.fonnte.com/send)"]
    WA_LINK["WhatsApp Deep Link (https://wa.me/...)"]
    LO["CLI LibreOffice (soffice headless, lokal)"]

    %% Lapisan API & Service Backend
    MW["Express 5 + CORS + verifyToken (HS256) + hanyaRole"]
    AUTH_C["authController.js (bcrypt + crypto SHA-256)"]
    UP_MW["uploadPesanan.js (Multer disk tmp, maks 3 MB Vercel / 20 MB lokal)"]
    PG_SVC["PenghitungHalamanService.js (pdf-lib / magic bytes)"]
    ORD_C["PesananPrintController & PesananAdminController"]
    STOK_SVC["KonsumsiStokService.js (Mongoose ACID Session)"]
    FS_SVC["fileStorageService.js (GridFS / uploads/pesanan)"]
    INV_C["InventarisController & InventarisSeedService"]
    LOG_C["LogController.js (Aggregation $unionWith + $facet, UTC+7)"]
    USR_C["ManajemenPenggunaController & TarifPrintController"]

    %% Penyimpanan Fisik
    MDB_U[("MongoDB: users & registrationotps (TTL)")]
    MDB_T[("MongoDB: tarifprints & layananprints")]
    MDB_O[("MongoDB: pesananprints & counters")]
    MDB_GFS[("GridFS: berkasPesanan.files/.chunks (atau Disk Lokal)")]
    MDB_I[("MongoDB: inventaris & inventarisseeders")]
    MDB_M[("MongoDB: pergerakanstoks")]
    MDB_L[("MongoDB: logpenjualans")]

    UI_C -- "HTTPS JSON / multipart" --> MW
    UI_S -- "HTTPS JSON" --> MW
    UI_A -- "HTTPS JSON" --> MW

    MW --> AUTH_C
    AUTH_C <--> MDB_U
    AUTH_C -- "x-www-form-urlencoded + API Token" --> FONNTE

    MW --> UP_MW
    UP_MW --> PG_SVC
    PG_SVC -. "execFile .doc/.xls/.ppt" .-> LO
    PG_SVC --> ORD_C
    ORD_C <--> MDB_T
    ORD_C <--> MDB_O
    ORD_C <--> FS_SVC
    FS_SVC <--> MDB_GFS

    ORD_C --> STOK_SVC
    STOK_SVC -- "findOneAndUpdate ($inc)" --> MDB_I
    STOK_SVC -- "create (sumber: pesanan)" --> MDB_M
    STOK_SVC -- "create snapshot" --> MDB_L

    MW --> INV_C
    INV_C <--> MDB_I
    INV_C -- "create (sumber: manual)" --> MDB_M

    MW --> LOG_C
    LOG_C <--> MDB_L
    LOG_C <--> MDB_M
    LOG_C <--> MDB_O

    MW --> USR_C
    USR_C <--> MDB_U
    USR_C <--> MDB_T

    UI_A -- "window.open(wa.me)" --> WA_LINK
```

</details>

#### Perbandingan DFD Logis vs DFD Fisik

| Aspek | DFD Logis | DFD Fisik |
| :--- | :--- | :--- |
| **Fokus** | **Apa** yang dilakukan bisnis (proses informasi konseptual) | **Bagaimana** sistem diimplementasikan (alat, protokol, komponen) |
| **Penamaan Proses** | Kata kerja bisnis murni (mis. *Memvalidasi Bukti Pembayaran*) | Nama file/komponen nyata (mis. `PesananAdminController`, `KonsumsiStokService`) |
| **Media & Protokol** | Tidak disebut (abstrak) | HTTPS JSON, `multipart/form-data`, JWT HS256, `x-www-form-urlencoded`, `wa.me`, `execFile` |
| **Penyimpanan Data** | Istilah konseptual (mis. *Buku Besar Penjualan*) | Koleksi fisik MongoDB (`logpenjualans`, `pesananprints`), GridFS (`berkasPesanan`), disk lokal, `localStorage` |
| **Stabilitas** | Tetap stabil meski teknologi diganti | Berubah jika framework, DB, atau gateway diganti |

---

## 9. Alur Siklus Hidup Pesanan & Pembayaran (State Diagram)

```mermaid
stateDiagram-v2
    state "Siklus Status Pembayaran" as PAY {
        [*] --> belum_dibayar: Pesanan dibuat (online / walk-in belum bayar)
        [*] --> lunas: Walk-in (sudah_dibayar = true)
        belum_dibayar --> menunggu_verifikasi: Pelanggan unggah bukti QRIS
        belum_dibayar --> lunas: Admin/Pegawai konfirmasi tunai (toko)
        menunggu_verifikasi --> lunas: Admin/Pegawai konfirmasi bukti
        menunggu_verifikasi --> ditolak: Admin/Pegawai tolak bukti
        ditolak --> menunggu_verifikasi: Pelanggan unggah ulang bukti
    }

    state "Siklus Status Produksi" as PROD {
        [*] --> belum_dikerjakan: Pesanan tersimpan
        belum_dikerjakan --> sedang_dikerjakan: Syarat lunas (+ bukti utk online)
        sedang_dikerjakan --> selesai: Transaksi ACID (potong stok + log)
        selesai --> [*]
    }
```

---

## 10. Risiko, Temuan Teknis dari Kode & Rekomendasi Pengembangan

### 10.1 Temuan Teknis & Risiko Aktual

| Prioritas | Temuan pada Kode Sumber | Dampak & Risiko | Rekomendasi Mitigasi |
| :---: | :--- | :--- | :--- |
| **Tinggi** | **Inkonsistensi ambang stok menipis:** `AdminPortal.jsx` & `InventoryManager.jsx` memakai `batas_minimum > 0 && jumlah <= batas_minimum`, sedangkan `DistributorOrders.jsx` memakai konstanta tetap `LOW_STOCK_THRESHOLD = 15`. | Jumlah badge stok menipis di sidebar (`AdminPortal`) dapat berbeda dengan daftar barang yang muncul di tab Pemesanan Distributor. | Satukan logika pada `DistributorOrders.jsx` agar menggunakan `batas_minimum` tiap item (dengan fallback jika 0). |
| **Tinggi** | **Batasan Vercel Hobby (3 MB & tanpa LibreOffice):** `uploadPesanan.js` dan `PenghitungHalamanService.js` menolak file > 3 MB dan dokumen Office di lingkungan Vercel. | Pelanggan yang mengunggah dokumen Word/PowerPoint atau PDF berukuran besar gagal membuat pesanan di produksi. | Pertimbangkan object storage eksternal (S3/R2 dengan presigned URL) atau layanan konversi dokumen terpisah di luar Vercel Functions. |
| **Sedang** | **Skema legacy vs skema aktif:** Koleksi/rute `LayananPrint` (`/layanan-print`) masih aktif berdampingan dengan `TarifPrint` (`/tarif-print`); middleware `cekApiKey.js` ada di repositori namun tidak dipakai di `app.js`. | Berpotensi membingungkan pengembang baru dan memperbesar permukaan pemeliharaan. | Tandai rute legacy `/layanan-print` sebagai deprecated atau migrasikan seluruh data lama ke format `TarifPrint`. |
| **Sedang** | **Konsumsi stok untuk layanan kustom baru:** `KonsumsiStokService.js` hanya mengenali kata kunci `scan`, `fotokopi`/`fotocopy`, `jilid`, `print`/`cetak`; layanan baru di luar kata kunci tersebut melempar HTTP 409 saat diselesaikan. | Admin dapat menambahkan layanan baru lewat `TarifPrint`, tetapi penyelesaian pesanan gagal sampai aturan konsumsi stok ditambahkan. | Tambahkan pemetaan bahan cetak langsung pada konfigurasi tiap layanan di `TarifPrint`. |
| **Rendah** | **Metode pembayaran online tunggal:** `POST /pesanan-print` membatasi hanya `qris` statis dengan verifikasi manual, dan belum ada notifikasi WhatsApp otomatis ke pelanggan saat pesanan selesai atau pembayaran ditolak. | Beban kerja pegawai meningkat saat volume pesanan tinggi karena konfirmasi manual. | Integrasikan payment gateway QRIS dinamis (webhook otomatis) serta kirim notifikasi status melalui `fonnteService.js`. |
| **Rendah** | **Fitur akun:** Belum tersedia mekanisme lupa kata sandi mandiri untuk pelanggan dan belum ada fitur ekspor laporan penjualan ke CSV/PDF. | Pelanggan harus menghubungi admin jika lupa sandi; rekap keuangan harus disalin manual. | Tambahkan alur reset password berbasis OTP WhatsApp dan tombol ekspor CSV/PDF pada halaman `SalesLog`. |

---

*Dokumen ini disusun secara menyeluruh berdasarkan inspeksi langsung seluruh berkas sumber pada repositori proyek Print.co (`c:\Users\Hadin\Downloads\kp printco`).*
