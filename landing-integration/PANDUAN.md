# Koneksi CMS ↔ Landing

Landing sudah terhubung ke CMS lewat API. Panduan ini menjelaskan cara kerjanya dan cara mengubahnya.

## Alurnya

```
CMS /admin  →  PostgreSQL (CMS_freakuensi)  →  GET /api/public/karya  →  Landing/data.js  →  script.js
```

- `Landing/data.js` mengambil data dari `API_BASE + /api/public/karya` setiap halaman dibuka.
- Kalau CMS tidak menjawab dalam 1,8 detik, dipakai salinan terakhir di browser pengunjung,
  atau cadangan (SNAPSHOT) di dalam `data.js` itu sendiri. Situs tidak pernah kosong walau CMS mati.
- `Landing/script.js` menunggu data siap sebelum membangun halaman.

## Yang perlu kamu atur

1. **Saat pengembangan lokal:** tidak perlu apa-apa. `API_BASE` di `Landing/data.js` sudah `http://localhost:4000`,
   dan `CMS/.env` sudah mengizinkan landing dari `localhost:5500` (Live Server) dan `localhost:5173` (Vite).
2. **Saat deploy:**
   - Ubah `API_BASE` di `Landing/data.js` menjadi alamat CMS-mu, mis. `https://cms.domainkamu.com`.
   - Ubah `CORS_ORIGINS` di `CMS/.env` menjadi domain landing-mu, mis. `https://domainkamu.com`.
     Kalau salah, browser akan memblokir pembacaan data dan landing memakai cadangan.

## Memperbarui cadangan (SNAPSHOT)

Setelah banyak mengubah isi lewat CMS, simpan isinya ke cadangan landing:

```bash
cd CMS
npm run export:landing -- ../Landing/data.js
```

Hanya blok di antara `SNAPSHOT:MULAI` dan `SNAPSHOT:SELESAI` yang diganti. Kode pemanggil API tidak tersentuh.

## Musik beranda

Di CMS buka **Profil & musik beranda**, isi **Lagu beranda (SoundCloud)** dengan tautan lagu atau playlist,
lalu simpan. Mengosongkannya mematikan musik. Halaman Musik memakai lagu yang sama untuk pemutarnya
(kalau kosong, memakai tautan profil SoundCloud).

> Cache: API publik di-cache browser sampai 60 detik, jadi perubahan di CMS bisa butuh sekitar satu menit untuk terlihat.

## Fitur yang lewat API selain `/api/public/karya`

Alamat CMS cukup diatur sekali di `Landing/data.js` (`API_BASE`); `script.js`, `baca.js`, dan `store.js` memakainya untuk
gambar (art work, produk), berkas EPUB/sampul, serta API pembaca dan store. Pastikan `CORS_ORIGINS` di `CMS/.env` memuat
domain landing, dan isi `PUBLIC_BASE_URL` (alamat publik CMS) serta `STORE_PUBLIC_URL` (alamat landing) saat deploy.
Rincian lengkap: bagian "Fitur lanjutan" di `CMS/README.md`.
