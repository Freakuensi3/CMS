# CMS Frekuensi — Anggit Putera

CMS, API, dan database PostgreSQL untuk landing page. Berdiri sendiri, terpisah dari folder `Landing`.

```
 Kamu ──► CMS (/admin) ──► API (Express) ──► PostgreSQL "CMS_freakuensi"
                                 ▲
        Landing ── GET /api/public/karya
```

## Mulai cepat

Butuh Node.js 20+ dan PostgreSQL 14+.

```bash
npm install
```

File `.env` sudah ada. Yang **wajib kamu isi sendiri**: password PostgreSQL di `DATABASE_URL`
(sekarang masih `ganti-password`).

Database bernama **`CMS_freakuensi`** (huruf besar-kecil harus persis). Kalau belum ada:

```bash
sudo -u postgres psql -c "create user anggit with password 'PASSWORD-KAMU'"
sudo -u postgres psql -c 'create database "CMS_freakuensi" owner anggit'
```

> Tanda kutip ganda penting. Tanpa itu PostgreSQL mengubah nama menjadi `cms_freakuensi` (huruf kecil)
> dan koneksi ke `CMS_freakuensi` akan gagal dengan "database does not exist".
> Kalau databasemu ternyata bernama huruf kecil, cukup samakan nama di `DATABASE_URL`.

Lalu:

```bash
npm run migrate        # membuat tabel
npm run seed           # mengisi database dengan isi landing-mu saat ini (db/seed-data.json)
npm run create-admin -- --email=kamu@contoh.com
npm start              # http://localhost:4000  →  panel di /admin/
```

Tidak ada akun atau password bawaan. Lupa password: `npm run create-admin -- --email=... --reset`.
Aturan password: 12–72 karakter, tidak memuat nama email atau kata umum (mis. "password", "freakuensi").

## Yang bisa diatur dari CMS

- **Narasi, Buku, Musik, Project, Partnership, "Bisa diajak untuk"**: tambah, ubah, hapus, sembunyikan, urutkan.
- **Buku** punya penulis, kategori, status, tahun, sinopsis, tautan baca, dan gambar sampul (URL, boleh kosong).
- **Profil & musik beranda**: nama, tautan SoundCloud, email kontak, dan **Lagu beranda**
  (tautan lagu/playlist SoundCloud yang diputar otomatis di beranda landing; kosong = tanpa musik).
- **Log aktivitas**: siapa login/gagal login/ubah apa, dari IP mana.
- **Akun & keamanan**: ganti password, keluar dari semua perangkat.

## Koneksi ke landing

Sudah terhubung. Cara kerja dan pengaturan saat deploy ada di **`landing-integration/PANDUAN.md`**.
Ringkas: `Landing/data.js` memanggil `/api/public/karya`; `CORS_ORIGINS` di `.env` harus memuat alamat landing.

## Keamanan

Lapisan yang aktif:

| Area | Perlindungan |
| --- | --- |
| Login | Password bcrypt; tanpa akun bawaan; maks. 10 gagal/15 menit per IP; akun **dikunci** 15 menit setelah 5 gagal beruntun (makin lama kalau berulang); pesan error seragam; waktu respons disamakan |
| Sesi | Disimpan di server (logout benar-benar mencabut sesi); cookie `HttpOnly` + `SameSite=Strict` + `Secure`/`__Host-` di HTTPS; habis otomatis (mutlak 8 jam, diam 2 jam); token hanya disimpan sebagai hash; maks. 5 sesi per akun; ganti password mengeluarkan perangkat lain |
| CSRF | Token per sesi wajib di header `X-CSRF-Token` **dan** pemeriksaan Origin |
| Browser | CSP ketat (tanpa skrip/gaya inline, tanpa sumber luar, tidak bisa di-frame), HSTS di produksi, Referrer-Policy, Permissions-Policy, admin tidak di-cache |
| Jaringan | `ADMIN_ALLOWED_IPS` (opsional): panel hanya bisa dibuka dari IP/CIDR tertentu; selain itu 404 |
| Data | Semua SQL berparameter; nama tabel/kolom hanya dari `src/resources.js`; validasi server untuk semua field (tautan hanya http/https, lagu hanya `https://soundcloud.com`, tanggal, pilihan) |
| Database | `db/roles.sql`: user aplikasi hanya bisa baca/tulis data (tanpa DROP/ALTER); log aktivitas hanya bisa ditambah, tidak bisa diubah/dihapus |
| Audit | Login, gagal login, penguncian, ganti password, dan semua perubahan data tercatat |
| Landing | Semua teks di-escape; tautan/gambar hanya http(s); iframe SoundCloud hanya dari domain SoundCloud |

### Mengaktifkan user database berhak terbatas (disarankan di server)

```bash
sudo -u postgres psql -c "create role cms_app login password 'PASSWORD-KUAT'"
sudo -u postgres psql -d CMS_freakuensi -f db/roles.sql
```

Lalu di `.env`:

```
DATABASE_URL=postgres://cms_app:PASSWORD-KUAT@localhost:5432/CMS_freakuensi
MIGRATE_DATABASE_URL=postgres://anggit:PASSWORD@localhost:5432/CMS_freakuensi
```

`npm run migrate` memakai `MIGRATE_DATABASE_URL`; aplikasi sehari-hari memakai `cms_app`.
Setelah ada migrasi yang menambah tabel, jalankan ulang `db/roles.sql`.

### Yang masih perlu kamu jaga

- **HTTPS wajib** di produksi (Caddy atau Nginx + Let's Encrypt), dan isi `TRUST_PROXY=1`.
  Tanpa HTTPS di mode produksi, login tidak akan berfungsi (cookie `Secure`). Kalau hanya dipakai lewat HTTP di
  jaringan rumah, set `COOKIE_SECURE=false` dengan sadar bahwa itu kurang aman.
- Kalau CMS ada di server rumah, isi `ADMIN_ALLOWED_IPS` (mis. `127.0.0.1,::1,192.168.1.0/24`)
  atau akses lewat VPN. Ini perlindungan terkuat untuk panel admin.
- Belum ada login dua langkah (2FA/TOTP). Pembatasan IP/VPN dan password panjang adalah penggantinya untuk saat ini.
- Penguncian akun berarti orang lain yang tahu emailmu bisa mengunci akunmu sementara (maks. 4 jam). Pembatasan IP
  menutup celah ini.
- Jangan commit `.env`. Putar `SESSION_SECRET`/`JWT_SECRET` kalau pernah bocor (semua sesi otomatis tidak berlaku).

## Referensi API

### Publik (tanpa login)

| Method | Path | Isi |
| --- | --- | --- |
| GET | `/api/public/karya` | Semua data: `profil` (termasuk `lagu_beranda`), `Narasi`, `buku`, `musik`, `project`, `partnership`, `kolaborasi` |
| GET | `/api/public/profil` | Profil |
| GET | `/api/public/{Narasi\|buku\|musik\|project\|partnership\|kolaborasi}` | Satu jenis data |
| GET | `/api/health` | Cek server dan database |

### Admin (login + header `X-CSRF-Token`)

| Method | Path | Fungsi |
| --- | --- | --- |
| POST | `/api/auth/login` | `{ email, password }` → `{ email, csrf }` |
| POST | `/api/auth/logout`, `/api/auth/logout-all` | Keluar / keluar dari semua perangkat |
| GET | `/api/auth/me` | Cek sesi (mengembalikan token CSRF) |
| POST | `/api/auth/password` | `{ lama, baru }` |
| GET | `/api/admin/schema`, `/api/admin/audit` | Skema form, log aktivitas |
| GET / PUT | `/api/admin/profil` | Profil dan lagu beranda |
| GET / POST | `/api/admin/:jenis` | Daftar / tambah |
| GET / PUT / PATCH / DELETE | `/api/admin/:jenis/:id` | Satu data |
| POST | `/api/admin/:jenis/reorder` | `{ ids: [3,1,2] }` |

## Menambah jenis karya baru

Definisikan di `src/resources.js`, tambah tabel di migrasi baru (`db/migrations/003_....sql`), jalankan `npm run migrate`.
API dan form CMS otomatis ikut.

## Backup dan tes

```bash
pg_dump -Fc CMS_freakuensi > backup-$(date +%F).dump
pg_restore -d CMS_freakuensi --clean --if-exists backup.dump
```

Tes integrasi memakai database khusus yang **dikosongkan** setiap dijalankan:

```bash
TEST_DATABASE_URL=postgres://anggit:PASSWORD@localhost:5432/CMS_freakuensi_test npm test
```

---

# Fitur lanjutan: Perpustakaan, Art Work, Musik, Store

Semua fitur di bawah memakai database `CMS_freakuensi` yang sama dan dikelola dari panel `/admin/`.
Jalankan `npm run migrate` sekali untuk membuat tabel baru (migrasi 005–007).
Skema lengkap dengan diagram relasi: **[docs/SKEMA.md](docs/SKEMA.md)**.

## 1. Perpustakaan: baca buku EPUB

**Alur:** naskah/scan → OCR & rapikan → susun EPUB → **unggah di CMS** → `.epub` + sampul disimpan ke storage
→ metadata dicatat di database → pembaca membuka `baca.html?slug=<slug>` → frontend `GET /api/books/:slug`
→ epub.js mengunduh `fileUrl` → render per halaman → progres, penanda, dan anotasi dikirim/dimuat lewat API.

Di CMS buka **Buku** → **+ Unggah EPUB** (buku baru) atau tombol **EPUB / Ganti EPUB** pada baris buku.
Judul, penulis, tahun, dan sinopsis yang dikosongkan diisi dari metadata EPUB; jumlah kata dihitung otomatis.
Di katalog landing, buku yang punya EPUB mendapat tombol **Baca**, dan `buku.html?b=<slug>` membuka detail buku langsung.

**Pemetaan ke struktur `perpustakaan/` yang kamu rancang** (digabung ke proyek yang sudah ada, bukan proyek ketiga):

| Rancanganmu | Di proyek ini |
| --- | --- |
| `server/index.js`, `server/db.js` | `CMS/src/server.js`, `CMS/src/app.js`, `CMS/src/db.js` |
| `server/routes/books.js` | `CMS/src/routes/books.js` — `GET /api/books`, `GET /api/books/:slug` |
| `server/routes/reader.js` | `CMS/src/routes/reader.js` — progres, bookmark, anotasi |
| `server/routes/admin.js` (upload) | `CMS/src/routes/admin-buku.js` — `POST /api/admin/upload/epub` |
| `server/lib/epub.js` | `CMS/src/lib/epub.js` — validasi EPUB, metadata, hitung kata |
| `web/baca.html`, `web/baca.js` | `Landing/baca.html`, `Landing/baca.js` (+ `Landing/assets/vendor/` epub.js & jszip) |
| (tambahan) | `CMS/src/lib/storage.js` (penyimpanan berkas), `CMS/src/lib/respons.js` (format respons) |

**Format respons seragam** untuk API buku, pembaca, dan store:
`{ "ok": true, "data": ..., "meta": ... }` atau `{ "ok": false, "error": { "code", "message", "fields" } }`.
(`/api/public/karya` sengaja tidak diubah supaya landing lama tetap jalan.)

**Metadata buku** — `GET /api/books/:slug` mengembalikan: `slug`, `judul`, `penulis`, `kategori`, `tahun`, `ringkas`,
`bahasa`, `penerbit`, `jumlahKata`, `estimasiMenitBaca`, `hakCipta`, `sumber`, `lisensi`, `coverUrl`, `fileUrl`,
`fileSize`, `versi`, `bisaDibaca`.

**Progres, penanda, anotasi** (pembaca anonim; identitas = token acak di `localStorage`, hanya hash-nya di database):

| Method | Path | Fungsi |
| --- | --- | --- |
| POST | `/api/reader/session` | Buat identitas pembaca (mengembalikan token) |
| GET | `/api/reader/books/:slug/state` | Progres + penanda + anotasi sekaligus |
| PUT | `/api/reader/books/:slug/progress` | `{ cfi, persen }` |
| POST / DELETE | `/api/reader/books/:slug/bookmarks[/:id]` | Penanda |
| POST / PATCH / DELETE | `/api/reader/books/:slug/annotations[/:id]` | Highlight + catatan (`warna`: kuning, hijau, biru, pink) |
| DELETE | `/api/reader/me` | Hapus semua data pembaca ini |

Header: `Authorization: Bearer <token>`. Progres dikirim setiap pindah halaman dengan **debounce 2 detik**
(dan dikirim paksa saat tab ditutup/disembunyikan atau pembaca ditinggalkan).

### Checklist sebelum go-live

- [ ] **CORS (storage/CDN):** `CORS_ORIGINS` harus memuat domain landing, kalau tidak epub.js gagal mengunduh EPUB.
  Berkas disajikan dari `PUBLIC_BASE_URL/files/epub/...` dengan header CORS, dukungan Range, dan cache panjang.
  Kalau nanti pindah ke bucket (S3/R2/MinIO), setel CORS bucket: `GET`/`HEAD`, header `Range`, origin = domain landing.
- [x] **Auth admin:** `/api/admin/*` hanya untuk admin (sesi + CSRF + pembatas IP opsional); password bcrypt.
- [x] **Validasi unggahan:** ekstensi `.epub`, batas ukuran (`MAX_EPUB_MB`), tanda tangan ZIP, `mimetype`
  = `application/epub+zip`, `container.xml`, OPF, spine; proteksi zip-bomb (batas jumlah berkas & ukuran setelah dibuka);
  berkas kembar (SHA-256) ditolak; berkas gagal tidak meninggalkan sisa di storage.
- [x] **Hak cipta:** unggah ditolak kalau `hak_cipta` masih "Belum ditentukan" atau `sumber` kosong (dijaga juga oleh
  constraint database). Tampil di detail buku. Hanya unggah naskah domain publik/lisensi terbuka/seizin.
- [ ] **Performa:** pasang CDN di depan `/files` (mis. Cloudflare). Berkas bernama acak + `immutable`, jadi aman
  di-cache lama. `book.locations` sudah di-cache di browser (`book.locations.save()`), dikunci oleh `versi` buku
  sehingga otomatis dihitung ulang kalau EPUB diganti.
- [x] **Keamanan konten buku:** epub.js menampilkan buku di iframe ber-`sandbox` tanpa izin menjalankan skrip, jadi
  skrip di dalam EPUB tidak berjalan.

> **Storage:** bawaannya disk lokal (`STORAGE_DIR`, ikut di-backup). Untuk bucket, ganti fungsi di `src/lib/storage.js`
> dan `urlBerkas()`; bagian lain tidak berubah. Driver S3 belum disertakan.

## 2. Art Work

Menu **Art Work** di CMS: unggah gambar (JPG/PNG/WebP), judul, nama pencipta, **username Instagram** pencipta,
tahun, deskripsi. Gambar **disimpan di database** (tabel `media`, tipe `bytea`) setelah diperkecil ke WebP
(penuh maks. 1800 px + versi mini 480 px; metadata EXIF/GPS dibuang; SVG ditolak).
Landing: halaman **Art Work** (galeri + jendela besar + tautan Instagram) dan deretan Art Work di beranda,
tepat di bawah heading "kolektif" dan sebelum menu. Karya yang disembunyikan juga tidak bisa diakses lewat URL gambarnya.

## 3. Daftar lagu SoundCloud

Menu **Daftar lagu** di CMS: tempel tautan satu lagu (tautan pendek `on.soundcloud.com` otomatis dikanonikkan);
judul diambil otomatis dari SoundCloud (oEmbed) kalau dikosongkan, atau isi sendiri. Urutkan dengan ↑ ↓.
Landing: satu pemutar untuk seluruh situs dengan tombol **sebelumnya / putar-jeda / berikutnya / stop**.
Pindah menu (termasuk membuka pembaca buku) **tidak menghentikan musik**, karena halaman diganti tanpa memuat ulang
dokumen. Musik berhenti hanya saat pengunjung menekan jeda/stop (pilihan diingat di browser).
Daftar judul lagu tampil di beranda (tanpa gambar).

> Batas browser: suara otomatis hampir selalu diblokir sampai pengunjung menyentuh halaman. Karena itu musik mulai
> pada klik/tap pertama; sebelum itu tombol putar berdenyut. Memuat ulang halaman (F5) memulai pemutar dari awal.

## 4. Store

**Produk** (CMS → *Store · Produk*): kategori **Apparel** (kaos/celana/dll), **Kopi (beans)**, **Kaset (cassette)**,
**Vinyl records**, plus subkategori. Setiap produk punya satu atau lebih **varian** (ukuran, berat kopi, edisi) yang
menyimpan **harga, stok, dan berat (gram)**, serta hingga 8 gambar yang disimpan di database.
Selama belum ada produk yang ditampilkan, halaman Store di landing **hanya** menampilkan pesan
"Store Freakuensi sedang disiapkan. Cek Kembali nanti untuk karya fisik, merch, dan hal lain yang bisa lo bawa pulang".

**Alur pembeli:** pilih produk → varian & jumlah → **Beli** → form (nama penerima, alamat lengkap, kode pos, nomor
WhatsApp, email) → pilih kurir & layanan (Reguler, Ekspres/Sameday, Kargo, Hemat/Ekonomis, dengan **estimasi waktu**
dan **ongkir otomatis** berdasarkan berat & tujuan) → rincian: harga barang + ongkir + **biaya layanan aplikasi Rp5.000**
= total → **Bayar sekarang** (Midtrans Snap) → halaman status pesanan. Bukti pembelian dikirim ke email setelah lunas.
Kode pos diminta karena dibutuhkan untuk menghitung ongkir.

**Pesanan** (CMS → *Store · Pesanan*): daftar, detail pembeli, dan peralihan status
`dibayar → diproses → dikirim (wajib nomor resi) → selesai`, atau `batal` (stok dikembalikan; refund manual di dasbor Midtrans).

### Di mana menaruh kunci Midtrans

Semuanya di **`CMS/.env`**:

```
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxx   # RAHASIA: hanya dipakai backend (CMS). Jangan ke landing/git.
MIDTRANS_CLIENT_KEY=SB-Mid-client-xxxx   # boleh publik: CMS meneruskannya ke landing lewat /api/store/config
MIDTRANS_IS_PRODUCTION=false             # false = sandbox, true = uang sungguhan
```

Landing **tidak** menyimpan kunci apa pun; `store.js` mengambil client key dari CMS lalu memuat `snap.js`.
Ambil kunci di dasbor Midtrans → Settings → Access Keys (mulai dari Sandbox).
Lalu di dasbor Midtrans isi **Payment Notification URL**: `<PUBLIC_BASE_URL>/api/store/midtrans/notification`
(saat uji lokal butuh tunnel, mis. ngrok/cloudflared, karena Midtrans harus bisa menjangkau CMS-mu).
Notifikasi diverifikasi dengan signature SHA-512 dan dicocokkan dengan nominal pesanan; pesanan yang sama tidak
diproses dua kali, dan email bukti hanya dikirim sekali.

### Ongkir

- `SHIPPING_PROVIDER=mock` (bawaan): tarif **perkiraan** lokal untuk uji; halaman menandainya "mode uji".
- `SHIPPING_PROVIDER=biteship` + `BITESHIP_API_KEY=...`: tarif asli JNE, J&T, SiCepat, GoSend, dll lewat Biteship
  (daftar akun di biteship.com; kunci uji berawalan `biteship_test.`). Isi `STORE_ORIGIN_POSTAL_CODE` dengan kode pos asalmu.
  Catatan: kurir *instant* seperti GoSend/Grab di Biteship umumnya butuh koordinat lokasi, sedangkan form ini memakai kode pos,
  jadi GoSend bisa saja tidak muncul di mode Biteship.
- Harga barang, berat, ongkir, dan total **selalu dihitung ulang di server**; angka dari browser diabaikan.
  Stok dikunci saat checkout dan dikembalikan otomatis kalau pembayaran kedaluwarsa/dibatalkan.

### Email bukti pembelian

Isi `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` di `.env`. Kalau kosong, email tidak dikirim
(tercatat di log server dan detail pesanan menunjukkan "Belum terkirim"); Midtrans tetap bisa mengirim bukti sendiri
dari dasbornya.

> **Data pribadi pembeli** (nama, alamat, telepon, email) tersimpan di tabel `pesanan`. Hanya admin yang bisa membacanya;
> rencanakan kapan menghapusnya dan jangan membagikannya.

### Yang belum teruji di lingkungan pengembangan

Midtrans, Biteship, SMTP, dan SoundCloud **sungguhan** tidak bisa dijangkau dari lingkungan tempat kode ini dibuat. Alur
lengkapnya diuji dengan server Midtrans tiruan, adapter Biteship dengan respons contoh sesuai dokumentasinya, dan
pemutar SoundCloud tiruan. Sebelum go-live, coba satu transaksi di **sandbox Midtrans**, satu cek ongkir dengan kunci uji
Biteship, kirim satu email uji, dan dengarkan lagunya di browser sungguhan.

## Referensi API tambahan

| Area | Endpoint |
| --- | --- |
| Buku | `GET /api/books`, `GET /api/books/:slug` |
| Pembaca | `/api/reader/...` (tabel di atas) |
| Berkas | `GET /files/epub/:uuid.epub`, `GET /files/cover/:uuid.webp`, `GET /api/public/media/:uuid` |
| Store publik | `GET /api/store/config`, `GET /api/store/products`, `POST /api/store/shipping/rates`, `POST /api/store/checkout`, `GET /api/store/orders/:kode?token=`, `POST /api/store/midtrans/notification` |
| Admin | `POST /api/admin/upload/epub`, `DELETE /api/admin/upload/epub/:id`, `/api/admin/produk`, `/api/admin/pesanan`, `/api/admin/lagu`, `/api/admin/artwork` |

Tes otomatis: `npm test` (44 tes: EPUB, pembaca, art work, store, keamanan).
