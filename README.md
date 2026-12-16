# Nakes Up Klinik (Google Apps Script)

Reservasi online, E-RM bayi (TTV + SOAP), kasir, stok, tarif, keuangan, dan akun staf dalam satu web app. Backend Google Apps Script, database Google Sheets, UI HTML biasa dengan Tailwind CDN + font Inter.

## Isi folder

| File | Fungsi |
|---|---|
| `Code.gs` | Backend penuh: dispatcher `rpc()`, sesi PIN, validasi, baca/tulis Sheets, audit stok |
| `Index.html` | Shell GAS: head, navbar, halaman publik (booking), panel admin, 3 modal |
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

Seed akun: **Admin `1234`** (Admin Nakes Up), **Petugas `5678`** (Ns. Ni Luh Putu Ayu Prasiska). PIN disimpan SHA-256 + salt per akun; sesi token di `CacheService` 6 jam; login gagal 20x terkunci 5 menit; semua mutasi di dalam `LockService`.

## Preview lokal

```bash
python3 -I dev/build-preview.py
python3 -m http.server 4173 --directory dev
```

Buka `http://localhost:4173/preview.html`. `dev/mock-rpc.js` meniru kontrak rpc dengan data di memori (27 layanan, 4 item stok, PIN seed). File preview tidak dikirim ke Apps Script.

Uji regresi cepat:

```bash
node dev/test-aktif.js && node dev/test-busy.js && node dev/test-erm.js && node dev/test-pasien-hapus.js
node dev/smoke-mobile.js   # Chrome headless 390px: login PIN, modal E-RM & riwayat, cek error JS + geser horizontal
```

## Kontrak rpc

Klien memanggil `google.script.run.rpc(action, payload)`; payload sesi menyertakan `token`. Respons berupa objek biasa (bukan string JSON):

```js
{ ok: true, data: ... }
{ ok: false, error: 'pesan', code: 'BAD_REQUEST' }
```

| Aksi | Akses | Keterangan |
|---|---|---|
| `public.bootstrap` | publik | config (businessName, adminWa, timeSlots, loyaltyTarget) + layanan aktif |
| `public.slots {tanggal}` | publik | `bookedSlots[]` |
| `public.book {…}` | publik | buat pasien bila baru + kunjungan `Baru`; cek bentrok slot (`CONFLICT`) |
| `auth.login {pin}` / `auth.logout` | publik / sesi | token + profil |
| `ops.bootstrap` | sesi | pasien, layanan, kunjungan, stok, mutasi; keuangan + pengguna bila admin |
| `pasien.save` | sesi | tambah/ubah pasien |
| `kunjungan.save` | sesi | ubah TTV/SOAP/status, atau daftar walk-in |
| `stok.save`, `stok.mutate` | sesi | item stok; mutasi masuk/keluar, biaya belanja → Keuangan (admin) |
| `kunjungan.pay` | admin | tandai lunas, status jadi `Selesai` |
| `layanan.save`, `layanan.toggle` | admin | tarif & aktif/nonaktif |
| `keuangan.save`, `keuangan.delete` | admin | transaksi lain |
| `pengguna.save` | admin | akun staf + reset PIN (mencabut sesi lama) |

Role: `admin`/`owner` = akses penuh; selain itu petugas (antrean, TTV/SOAP, pasien, inventaris).

## Struktur data

Sheet: `Pengguna`, `Pasien`, `Layanan`, `Kunjungan`, `Stok`, `MutasiStok`, `Keuangan`. Kolom mengikuti `APP.sheets` di `Code.gs`. Setiap sel diserialisasi lewat `serializeCell_` untuk mencegah formula injection.

## Batasan

- Tailwind dimuat dari CDN, butuh internet di browser. Bila ingin offline, ganti dengan build Tailwind lokal.
- Cetak resume/nota memakai `window.open`; pop-up harus diizinkan. CSV memakai `Blob` + fallback modal salin bila unduhan diblokir sandbox.
