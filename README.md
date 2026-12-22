<p align="center">
  <img src="public/assets/aistudio/Gemini_Generated_Image__3__5801b445.png" alt="Subly Logo" width="140" />
</p>

<h1 align="center">Subly — Subscription Manager</h1>

<p align="center">
  <strong>All your subscriptions, under control.</strong><br />
  Aplikasi web manajemen langganan digital yang bersih, minimalis, dan siap di-deploy ke shared hosting cPanel (PHP 8.3+ & MySQL).
</p>

---

## ✨ Fitur Utama

- **Autentikasi Aman**: Register, Login, Logout, manajemen session (`HttpOnly`, `SameSite=Lax`, `Secure` di HTTPS), regenerasi session ID, dan proteksi CSRF + pengecekan origin.
- **Dashboard Dinamis**: Ringkasan langganan aktif, estimasi pengeluaran bulanan & tahunan (terpisah per mata uang), jadwal pembayaran mendatang, grafik pengeluaran bulanan, distribusi kategori, dan log aktivitas terbaru.
- **My Subscriptions**: CRUD penuh untuk layanan apa pun (streaming, cloud, domain, VPS, software, dll.), pencarian, filter kategori/status/mata uang, pengurutan, tampilan list/grid, dan template quick-fill opsional.
- **Subscription Details & Mark as Paid**: Detail lengkap tiap layanan, riwayat pembayaran per layanan, dan tombol *Mark as Paid* yang otomatis memajukan tanggal tagihan berikutnya sesuai siklus (`weekly`, `monthly`, `quarterly`, `semi_annually`, `annually`, `custom`).
- **Payment Calendar**: Kalender bulanan interaktif untuk memantau tanggal jatuh tempo dan pembayaran yang sudah lunas.
- **Payment History**: Riwayat seluruh transaksi dengan pencarian, filter layanan/status/rentang tanggal, pengurutan, reset filter, CRUD pembayaran, dan **Export CSV**.
- **Analytics**: Grafik tren pengeluaran, breakdown kategori, daftar layanan dengan biaya tertinggi, dan isolasi mata uang yang akurat.
- **Categories & Settings**: 9 kategori default + CRUD kategori kustom (ikon & warna), profil, ubah password, preferensi mata uang/format tanggal, tema **Light (default) / Dark / System**, backup **Export JSON/CSV**, **Import JSON** transaksional, dan hapus akun beserta seluruh datanya.

---

## 🛠 Teknologi

| Layer | Teknologi |
| --- | --- |
| **Frontend** | React 19, Vite, JavaScript, Tailwind CSS v4, React Router DOM, Axios, Recharts, Bootstrap Icons, `date-fns` |
| **Backend Production** | Native PHP 8.3+ (tanpa framework), REST API, PDO Prepared Statements |
| **Database** | MySQL 8.0+ / MariaDB 10.6+ |
| **Build Tool** | Vite + `esbuild` `0.28.0` |

---

## 📁 Struktur Proyek

```text
.
├── api/                         # Native PHP 8.3+ REST API (production backend)
│   ├── .htaccess                # Routing ke api/index.php + DirectorySlash Off + proteksi
│   ├── index.php                # Front controller API
│   ├── config/
│   │   ├── .htaccess            # Blokir akses HTTP langsung ke config
│   │   ├── config.php           # Loader .env / database.local.php & konfigurasi aplikasi
│   │   ├── database.php         # Koneksi PDO MySQL (prepared statements)
│   │   └── database.local.example.php
│   ├── middleware/auth.php      # Session, timeout, CSRF, dan validasi origin
│   ├── helpers/                 # Response JSON, validasi, normalisasi siklus, CSV escape
│   ├── auth/                    # register, login, logout, me
│   ├── subscriptions/           # index, detail, create, update, delete
│   ├── categories/index.php     # CRUD kategori
│   ├── payments/index.php       # CRUD riwayat pembayaran
│   ├── analytics/index.php      # overview, spending, categories
│   ├── activities/index.php     # Log aktivitas pengguna
│   └── settings/index.php       # profil, password, export JSON/CSV, import JSON, hapus akun
├── public/
│   ├── .htaccess                # Rewrite SPA React Router & keamanan header Apache
│   └── assets/                  # Logo & aset statis publik
├── src/                         # Source code frontend React + Vite
├── database.sql                 # Skema MySQL (InnoDB, utf8mb4, foreign keys & index)
├── .env.example                 # Template variabel lingkungan (tanpa kredensial asli)
├── DEPLOYMENT.md                # Checklist teknis lokal & hosting
└── package.json
```

---

## 🚀 Menjalankan Secara Lokal (Vite + PHP 8.3+ + MySQL)

### Prasyarat
- Node.js 20+ & `npm`
- PHP 8.3+ dengan ekstensi `pdo_mysql`, `mbstring`, `json`, dan `session`
- MySQL 8.0+ atau MariaDB 10.6+

### 1. Install Dependencies
```bash
npm install
```

### 2. Buat & Import Database
```bash
mysql -u root -p < database.sql
```
*(Atau import `database.sql` melalui phpMyAdmin / TablePlus / DBeaver.)*

### 3. Konfigurasi Koneksi Database
Salin template konfigurasi lokal (file ini sudah masuk `.gitignore`):
```bash
cp api/config/database.local.example.php api/config/database.local.php
```
Isi `host`, `port`, `name`, `user`, dan `pass` MySQL lokal Anda di `api/config/database.local.php` (atau gunakan file `.env` berdasarkan `.env.example`).

### 4. Jalankan Server PHP API
```bash
php -S 127.0.0.1:8000 api/index.php
```

### 5. Jalankan Frontend Vite (dengan proxy `/api`)
Di terminal terpisah:
```bash
PHP_API_TARGET=http://127.0.0.1:8000 npm run dev:vite
```
Buka URL yang tampil di terminal (default `http://localhost:5173`). Seluruh request `/api/*` diteruskan langsung ke server PHP 8.3+ dan MySQL lokal Anda.

### Build Production
```bash
npm run build
```
Hasil build statis berada di folder `dist/`.

---

## 🌐 Deploy ke Hosting cPanel (Shared Hosting)

1. Jalankan `npm run build` di komputer lokal.
2. Di **cPanel → MySQL® Database Wizard**, buat database (contoh: `usercpanel_subly`), buat user dengan **ALL PRIVILEGES**, lalu catat kredensialnya.
3. Di **phpMyAdmin**, pilih database tersebut lalu import `database.sql`. *(Jika muncul error `Access denied` pada `CREATE DATABASE` / `USE`, hapus 2 baris tersebut di bagian atas file sebelum import.)*
4. Di **File Manager** (`Show Hidden Files` aktif):
   - Upload seluruh **isi** folder `dist/` (termasuk `.htaccess`) ke `public_html/`.
   - Upload folder `api/` (termasuk `api/.htaccess` dan `api/config/.htaccess`) ke `public_html/api/`.
5. Di `public_html/api/config/`, salin `database.local.example.php` menjadi **`database.local.php`** lalu isi kredensial MySQL cPanel.
6. Di **Select PHP Version / MultiPHP Manager**, pilih **PHP 8.3+** dengan ekstensi `pdo_mysql`, `mbstring`, `json`, dan `session`.
7. Aktifkan **SSL/HTTPS** (AutoSSL / Let's Encrypt) agar cookie session `Secure` berjalan optimal.

---

## 🔌 Ringkasan Endpoint API

| Method | Endpoint | Deskripsi |
| --- | --- | --- |
| `POST` | `/api/auth/register` | Daftar akun baru & seed 9 kategori default |
| `POST` | `/api/auth/login` | Login, regenerasi session ID, & kirim CSRF token |
| `POST` | `/api/auth/logout` | Logout & bersihkan session cookie |
| `GET` | `/api/auth/me` | Cek session aktif, settings, & CSRF token |
| `GET/POST` | `/api/subscriptions` | List (search/filter/sort) & tambah langganan |
| `GET/PUT/DELETE` | `/api/subscriptions/:id` | Detail (+ history), edit, & hapus langganan |
| `GET/POST` | `/api/categories` | List & tambah kategori |
| `PUT/DELETE` | `/api/categories/:id` | Edit & hapus kategori |
| `GET/POST` | `/api/payments` | List (filter/search/sort) & catat pembayaran |
| `PUT/DELETE` | `/api/payments/:id` | Edit & hapus riwayat pembayaran |
| `GET` | `/api/analytics/overview` | Ringkasan dashboard |
| `GET` | `/api/analytics/spending` | Tren & layanan termahal per mata uang |
| `GET` | `/api/analytics/categories` | Breakdown pengeluaran per kategori |
| `GET` | `/api/activities` | Log aktivitas terbaru pengguna |
| `GET/PUT` | `/api/settings` | Profil & preferensi aplikasi |
| `PUT` | `/api/settings/password` | Ganti password akun |
| `GET` | `/api/settings/export` | Export data (`?format=json` atau `?format=csv&type=subscriptions\|payments`) |
| `POST` | `/api/settings/import` | Import backup JSON secara transaksional |
| `DELETE` | `/api/settings/account` | Hapus akun beserta seluruh data (konfirmasi password) |

---

## 🔒 Keamanan

- Password di-hash di server menggunakan `password_hash()` dan diverifikasi dengan `password_verify()`.
- Seluruh query database menggunakan **PDO Prepared Statements** (`ATTR_EMULATE_PREPARES => false`) dan literal SQL standar.
- Isolasi data ketat menggunakan `user_id` dari session server di setiap operasi baca/tulis/hapus.
- Proteksi **CSRF token** (`X-CSRF-Token` + `hash_equals`), validasi `Origin`/`Host`, session timeout, dan cookie `HttpOnly` + `SameSite=Lax` (+ `Secure` pada HTTPS).
- Kredensial database tidak pernah ditulis di kode frontend atau repository (`.env` dan `api/config/database.local.php` masuk `.gitignore`, serta diblokir oleh `.htaccess`).
- Export CSV menetralkan karakter awal berisiko formula injection (`=`, `+`, `-`, `@`).

---

## 📄 Lisensi

Proyek ini dirilis untuk penggunaan pribadi maupun pengembangan lebih lanjut. Jangan pernah meng-commit file `.env` atau `api/config/database.local.php` ke repository publik.
