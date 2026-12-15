# DESIGN.md: Nakes Up Klinik

## Design Read

Aplikasi operasional + halaman booking untuk satu klinik baby spa. Dipakai staf di meja dan ponsel di antara sesi, dan orang tua dari ponsel. Bahasa visual: bersih, kartu putih, biru langit (sky) untuk aksi, emerald untuk status lunas, tipografi Inter.

Dials: ENERGY 2/5 (tenang, klinis, bukan playful), RHYTHM 3/5 (rapat di tabel, lega di hero), MOTION 1/5 (transisi 120ms, tanpa animasi dekoratif). Ikon memakai numeral kategori dan penanda teks, bukan emoji.

## Halaman

1. **Publik**: hero ringkas, katalog 27 layanan (kartu bisa diklik → memilih paket di form), form booking (mode Studio/Homecare, tanggal, slot jam real-time), kotak sukses + tombol WhatsApp, FAQ.
2. **Admin** (login PIN, RBAC): 6 sub-tab, yaitu Antrean & Pemeriksaan (KPI, filter, aksi TTV & SOAP/Kasir/WA), Data Pasien & No. RM (loyalty 5 kunjungan = 1 gratis), Stok & Inventaris (+ audit mutasi), Manajemen Tarif, Laporan & Export (omzet, kunjungan lunas, buku keuangan, CSV), Staf & Akun.
3. **Modal**: ERM (TTV + SOAP + status + cetak resume), Kasir (add-on, diskon, metode, cetak nota), quickModal dinamis untuk pasien/stok/tarif/keuangan/staf/walk-in.

## Palet

| Token | Tailwind | Pemakaian |
|---|---|---|
| Latar | `bg-slate-50` | halaman |
| Kartu | `bg-white` + `border-slate-200` | panel, tabel, modal |
| Aksi utama | `sky-600` / `sky-700` | tombol, tab aktif, badge RM |
| Sukses/Lunas | `emerald-600` | kasir, status selesai, omzet |
| Peringatan | `amber-*` | menunggu bayar |
| Bahaya/Batal | `rose-600` | error, hapus, stok menipis |
| Netral teks | `slate-900` / `slate-500` | judul / keterangan |

Status kunjungan: Baru (sky), Terkonfirmasi (amber), Screening TTV (purple), Selesai (emerald), Batal (rose).

## Tipografi & bentuk

- Inter 400/500/600/700, fallback system-ui. Ukuran kecil (11–13px) untuk tabel operasional, 14–16px untuk form, 24–30px untuk hero.
- Sudut: `rounded-xl` (kontrol), `rounded-2xl` (panel/modal), `rounded-full` (badge/status).
- Bayangan tipis hanya pada navbar dan toast; kartu mengandalkan border.

## Keputusan

- **Tailwind CDN** dipilih user agar iterasi cepat tanpa build step di GAS. Konsekuensi: butuh internet; JIT memindai innerHTML lewat MutationObserver sehingga markup dinamis tetap ter-style.
- **Satu dispatcher `rpc()`** menggantikan banyak fungsi GAS lama; respons objek, bukan string, jadi klien tidak mem-parse JSON.
- **Tanpa localStorage**: seluruh state berasal dari `ops.bootstrap`; refresh = bootstrap ulang.
- **Homecare** dipetakan ke kolom `alamat` + awalan `keluhan` karena skema tidak punya kolom mode.
- **Loyalty** dihitung dari kunjungan `Selesai` mod `loyaltyTarget` (default 5), ditampilkan di direktori pasien.
- **Print** resume/nota via `window.open` + `document.write` + `print()`; tidak menambah dependensi PDF.
