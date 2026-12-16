# Print.co — Frontend

Frontend React untuk pelanggan dan admin Print.co.

## Menjalankan aplikasi

1. Jalankan backend dari folder utama project dengan `npm run dev`. API berjalan di `http://localhost:3000`.
2. Salin `.env.example` menjadi `.env` bila alamat API berbeda dari default.
3. Jalankan frontend dengan `npm run dev` dari folder `frontend`. Vite berjalan di `http://localhost:5173`.

Atur `VITE_API_URL` untuk mengubah alamat API backend.

## Alur pesanan

- Pelanggan mendaftar dengan nama akun, nomor WhatsApp, dan kata sandi.
- Setelah masuk, pelanggan memilih layanan, halaman/rangkap, spesifikasi cetak, metode pembayaran, dan memilih satu atau beberapa file.
- Kode pesanan dibuat otomatis. Pelanggan melihat pesanan miliknya, mengunggah bukti pembayaran, lalu menunggu verifikasi admin.
- Admin/pemilik mengelola layanan, tarif tambahan, stok bahan dan produk, pelanggan, akun pegawai, serta seluruh pesanan dari satu ruang kerja.
- Layanan, harga dasar, tarif opsi cetak, dan instruksi pembayaran tersedia bersama dalam satu tab Layanan. Pengelolaan layanan, pelanggan, dan pegawai dilakukan langsung di halaman tanpa popup.
- Menu Barang menyediakan tombol untuk menambahkan contoh stok bertanda DEMO. Barang dapat ditambah dan diedit langsung pada halaman tanpa popup; penambahan data contoh tidak menimpa stok nyata.
- Pegawai masuk melalui halaman login yang sama. Dari antrean, pegawai memilih **Kerjakan** untuk membuka ruang detail pekerjaan, memeriksa/mengunduh file dan bukti pembayaran, mengonfirmasi pembayaran, memulai cetak, lalu mengonfirmasi pekerjaan selesai. Status produksi: **Belum dikerjakan → Sedang dalam proses → Selesai**.
- Pesanan toko dapat dicatat tanpa akun pelanggan atau file unggahan; pegawai dapat menandai pembayaran tunai sudah diterima.

Tarif bawaan adalah harga percobaan: print Rp500/halaman, fotokopi Rp300/halaman, scan Rp1.000/halaman, dan jilid Rp5.000/rangkap, ditambah opsi cetak yang dipilih. Tarif ini dapat diedit oleh admin. Database pengembangan lama yang tarifnya masih seluruhnya nol akan memakai harga percobaan; tarif yang telah diubah admin tidak ditimpa. Untuk menyiapkan barang contoh di database lokal, jalankan `npm run seed:demo` dari folder utama. Barang DEMO ditambahkan hanya jika belum ada dan stok yang sudah ada tidak diubah. Data bank/QRIS bawaan adalah demo dan bukan instruksi pembayaran nyata; ubah melalui variabel `PAYMENT_*` di `.env` sebelum menerima pembayaran.

Unggahan disimpan privat pada folder `uploads/pesanan` di server lokal. Batasnya 20 file, 20 MB per file, dan 100 MB total per pesanan. Penyimpanan lokal hanya cocok untuk pengembangan; gunakan object storage persisten sebelum deploy ke serverless/Vercel.

Jumlah halaman dihitung otomatis saat file dipilih: PDF dihitung dari jumlah halaman aslinya, gambar PNG/JPG dihitung satu halaman, dan dokumen Word/Excel/PowerPoint dirender ke PDF menggunakan LibreOffice. LibreOffice harus terpasang pada mesin backend; bila executable tidak ada di `PATH`, atur `LIBREOFFICE_PATH` ke lokasi `soffice.com` (Windows) atau `soffice` (Linux). Backend menghitung ulang halaman ketika pesanan dibuat agar total biaya memakai jumlah yang benar.

API menggunakan `rincian_layanan` untuk daftar layanan, `spesifikasi` untuk opsi cetak, dan `bukti_pembayaran` untuk metadata bukti. Pesanan lama satu-layanan masih dapat dibaca admin.

Akun publik hanya dapat mendaftar sebagai pelanggan. Role ditentukan dari data akun di backend dan tidak dipilih saat login. Admin membuat akun pegawai dari menu Pegawai; akun lama juga dapat diubah di MongoDB, misalnya `db.users.updateOne({ username: "nama_akun" }, { $set: { role: "pegawai" } })`. Setelah perubahan role, akun perlu login kembali agar token memakai role terbaru. Data akun dan kata sandi awal harus diberikan kepada pegawai secara langsung. Menu Barang mencatat jumlah persediaan secara manual—jumlah barang tidak otomatis berkurang saat pesanan dibuat. Riwayat pesanan melindungi data pelanggan dari penghapusan.
