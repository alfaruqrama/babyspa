# Nakes Up Klinik (Google Apps Script)

Reservasi online, E-RM bayi (TTV + SOAP + referensi ICD-10), kasir, stok, tarif, keuangan, profil klinik, dan akun staf dalam satu web app. Backend Google Apps Script, database Google Sheets, UI HTML biasa dengan Tailwind CDN + font Inter; panel admin memakai sidebar gelap + dashboard, ramah ponsel (tabel jadi kartu akordeon).

## Isi folder

| File | Fungsi |
|---|---|
| `Code.gs` | Backend penuh: dispatcher `rpc()`, sesi PIN, validasi, baca/tulis Sheets, audit stok |
| `Index.html` | Shell GAS: head + favicon, halaman publik (booking), panel admin bersidebar (dashboard, antrean, pasien, stok, tarif, laporan, staf, profil klinik, ICD-10), modal |
| `Styles.html` | CSS tambahan (font, transisi modal, helper print) |
| `App.html` | Seluruh JS klien: panggilan `rpc()`, render tiap layar, print resume/nota |
| `appsscript.json` | Manifest: zona waktu, web app, runtime V8 |
| `DESIGN.md` | Arah visual, palet, alasan keputusan |
| `dev/` | Harness preview lokal + mock rpc, tidak ikut dideploy |
| `legacy/` | Versi UI lama, arsip saja, jangan dideploy |

## Deploy

1. Buka [script.google.com](https://script.google.com), buat proyek baru.
2. Buat file dengan nama persis: `Code.gs`, `Index.html`, `Styles.html`, `App.html`; samakan manifest dengan `appsscript.json`.
3. **Deploy > New deployment > Web app**: Execute as **Me**, Who has access **Anyone** (atau sesuai kebutuhan).
4. Rekam video/sheet dibuat otomatis saat aksi pertama; ID spreadsheet ada di `APP.spreadsheetId` dan dapat ditimpa lewat Script Properties `SPREADSHEET_ID`.
5. Frontend juga bisa dihosting di Cloudflare Pages: build command `python3 -I dev/build-static.py`, output `dist` (menghasilkan `dist/index.html` mandiri yang memanggil URL GAS di `GAS_API`). Setiap ubah `Code.gs`: paste ulang di GAS → Deploy → New version.

Seed akun: **Admin `1234`** (Admin Nakes Up), **Petugas `5678`** (Ns. Ni Luh Putu Ayu Prasiska). PIN disimpan SHA-256 + salt per akun; sesi token di `CacheService` 6 jam; login gagal 20x terkunci 5 menit; semua mutasi di dalam `LockService`.

## Preview lokal

```bash
python3 -I dev/build-preview.py
python3 -m http.server 4173 --directory dev
```

Buka `http://localhost:4173/preview.html`. `dev/mock-rpc.js` meniru kontrak rpc dengan data di memori (27 layanan, 4 item stok, profil klinik, PIN seed). File preview tidak dikirim ke Apps Script.

Uji regresi cepat:

```bash
node dev/test-aktif.js && node dev/test-busy.js && node dev/test-erm.js && node dev/test-pasien-hapus.js
node dev/smoke-mobile.js   # Chrome headless 390px: login PIN, drawer, E-RM + ICD-10, hapus RM, profil klinik, cek error JS + geser horizontal
```

## Kontrak rpc

Klien memanggil `google.script.run.rpc(action, payload)`; payload sesi menyertakan `token`. Respons berupa objek biasa (bukan string JSON):

```js
{ ok: true, data: ... }
{ ok: false, error: 'pesan', code: 'BAD_REQUEST' }
```

| Aksi | Akses | Keterangan |
|---|---|---|
| `public.bootstrap` | publik | config (businessName, alamat, adminWa, jamOperasional, timeSlots, loyaltyTarget, catatanNota) dari sheet `Profil` + layanan aktif |
| `public.slots {tanggal}` | publik | `bookedSlots[]` |
| `public.book {…}` | publik | buat pasien bila baru + kunjungan `Baru`; cek bentrok slot (`CONFLICT`) |
| `auth.login {pin}` / `auth.logout` | publik / sesi | token + profil |
| `ops.bootstrap` | sesi | pasien, layanan, kunjungan, stok, mutasi, config; keuangan + pengguna bila admin |
| `pasien.save` | sesi | tambah/ubah pasien |
| `pasien.delete` | admin | hapus RM permanen (butuh `konfirmasi === id`; `hapus_kunjungan: true` untuk ikut hapus kunjungan & nota; `CONFLICT` bila kunjungan ada) |
| `kunjungan.save` | sesi | ubah TTV/SOAP/status/kode `icd10` (referensi), atau daftar walk-in |
| `stok.save`, `stok.mutate` | sesi | item stok; mutasi masuk/keluar, biaya belanja → Keuangan (admin) |
| `kunjungan.pay` | admin | tandai lunas, status jadi `Selesai` |
| `layanan.save`, `layanan.toggle` | admin | tarif & aktif/nonaktif |
| `keuangan.save`, `keuangan.delete` | admin | transaksi lain |
| `pengguna.save` | admin | akun staf + reset PIN (mencabut sesi lama) |
| `profil.save` | admin | simpan identitas klinik ke sheet `Profil` (nama wajib, slot `HH:MM` minimal satu, loyalty ≥ 1) |

Role: `admin`/`owner` = akses penuh; selain itu petugas (antrean, TTV/SOAP, pasien, inventaris).

## Struktur data

Sheet: `Pengguna`, `Pasien`, `Layanan`, `Kunjungan`, `Stok`, `MutasiStok`, `Keuangan`, `Profil` (key-value `kunci, nilai`; default di `PROFIL_DEFAULTS_`). Kolom mengikuti `APP.sheets` di `Code.gs`; kunjungan punya kolom `icd10`. Setiap sel diserialisasi lewat `serializeCell_` untuk mencegah formula injection.

Daftar kode ICD-10 bersifat **statis** di `App.html` (`ICD10_CODES`, 16 kode umum bayi/anak) — hanya referensi pelengkap asesmen, bukan diagnosis resmi, tanpa sheet/CRUD. Ubah array untuk menambah kode.

## Batasan

- Tailwind dimuat dari CDN, butuh internet di browser. Bila ingin offline, ganti dengan build Tailwind lokal.
- Cetak resume/nota memakai `window.open`; pop-up harus diizinkan. Export laporan memakai Excel `.xls` (SpreadsheetML via `Blob`) + fallback modal salin bila unduhan diblokir sandbox.
