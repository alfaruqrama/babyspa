'use strict';

/**
 * Local preview harness. Mirrors the rpc(action, payload) contract in Code.gs
 * with an in-memory dataset so the client can be clicked through without
 * Apps Script. Responses are plain objects: { ok:true, data } / { ok:false, error, code }.
 *
 * Generated preview only, not deployed.
 */

(function () {
  var APP = {
    businessName: 'Nakes Up Klinik',
    adminWa: '6287768836616',
    loyaltyTarget: 5,
    timeSlots: ['09:00', '10:30', '12:00', '13:30', '15:00', '16:30'],
  };

  function iso(d) {
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function today() { return iso(new Date()); }
  function shift(days) { var d = new Date(); d.setDate(d.getDate() + days); return iso(d); }
  function now() { return iso(new Date()) + ' ' + new Date().toTimeString().slice(0, 8); }
  function rupiahNum(v) { return Number(v) || 0; }

  var db = {
    profil: {
      businessName: 'Nakes Up Klinik',
      alamat: 'Jl. Kenanga No. 3, Denpasar',
      adminWa: '6287768836616',
      jamOperasional: 'Buka setiap hari 09.00-17.00',
      loyaltyTarget: '5',
      timeSlots: '09:00,10:30,12:00,13:30,15:00,16:30',
      catatanNota: 'Terima kasih atas kunjungan Bunda & Si Kecil!',
    },
    pengguna: [
      { id: 'USR-001', nama: 'Admin Nakes Up', peran: 'admin', aktif: true, dibuat: '2026-01-01 08:00:00' },
      { id: 'USR-002', nama: 'Ns. Ni Luh Putu Ayu Prasiska', peran: 'petugas', aktif: true, dibuat: '2026-01-01 08:00:00' },
    ],
    pins: { 'USR-001': '1234', 'USR-002': '5678' },
    pasien: [
      { id: 'PSN-20261213-001', nama_bayi: 'Arka Putra', tgl_lahir: '2026-06-02', jenis_kelamin: 'L', nama_ortu: 'Dinda', hubungan: 'Ibu', no_hp: '6281211112222', alamat: 'Jl. Kenanga 3', alergi: 'Lotion beraroma', catatan: '', dibuat: now() },
      { id: 'PSN-20261213-002', nama_bayi: 'Bima Adi', tgl_lahir: '2025-11-18', jenis_kelamin: 'L', nama_ortu: 'Yusuf', hubungan: 'Ayah', no_hp: '6281233334444', alamat: 'Jl. Anggrek 8', alergi: '-', catatan: '', dibuat: now() },
      { id: 'PSN-20261213-003', nama_bayi: 'Cinta Laras', tgl_lahir: '2026-09-20', jenis_kelamin: 'P', nama_ortu: 'Maya', hubungan: 'Ibu', no_hp: '6281255556666', alamat: 'Jl. Mawar 21', alergi: '-', catatan: '', dibuat: now() },
    ],
    layanan: [],
    kunjungan: [],
    stok: [
      { id: 'STK-001', nama: 'Organic Lavender Baby Oil (100ml)', kategori: 'Minyak Pijat', satuan: 'botol', jumlah: 14, minimum: 5, harga_beli: 45000, aktif: true },
      { id: 'STK-002', nama: 'Swim Diaper / Popok Renang M', kategori: 'Perlengkapan', satuan: 'pcs', jumlah: 28, minimum: 10, harga_beli: 6500, aktif: true },
      { id: 'STK-003', nama: 'Cairan NaCl / Nebulizer Kit', kategori: 'Terapi', satuan: 'pcs', jumlah: 12, minimum: 5, harga_beli: 15000, aktif: true },
      { id: 'STK-004', nama: 'Stapler Tindik Bayi Steril', kategori: 'Perlengkapan', satuan: 'pasang', jumlah: 8, minimum: 4, harga_beli: 25000, aktif: true },
    ],
    mutasi: [],
    keuangan: [],
    sessions: {},
    seq: { pasien: 3, layanan: 0, kunjungan: 0, stok: 4, mutasi: 0, keuangan: 0, pengguna: 2, trx: 0 },
  };

  // Seed 27 layanan persis seperti Code.gs
  [
    ['Paket 1: Baby Spa', 'Paket Spa Baby', 45, 100000, 75000, 'Berenang + Massage Baby'],
    ['Paket 2: Baby Spa Premium', 'Paket Spa Baby', 60, 125000, 100000, 'Berenang + Massage Baby + Brain Gym'],
    ['Paket 3: Baby Spa Premium Komplit', 'Paket Spa Baby', 60, 150000, 125000, 'Berenang + Massage Baby + Brain Gym + Baby Gym'],
    ['Baby Massage + Baby Gym (0–12 Bln)', 'Usia 0–12 Bln', 45, 0, 60000, 'Massage seluruh badan bayi + baby gym durasi 35–45 menit'],
    ['Massage Terapi Sakit (0–12 Bln)', 'Usia 0–12 Bln', 20, 0, 20000, 'Pijatan di titik tertentu sesuai keluhan (batuk/pilek/sembelit/kolik)'],
    ['Terapi Treatment Batuk Pilek (0–12 Bln)', 'Usia 0–12 Bln', 45, 0, 120000, 'Massage seluruh badan bayi, terapi bapil, nebulizer, sinar infrared'],
    ['Toddler Massage (12–24 Bln)', 'Usia 12–24 Bln', 45, 0, 65000, 'Massage seluruh badan bayi durasi 35–45 menit'],
    ['Massage Terapi Sakit (12–24 Bln)', 'Usia 12–24 Bln', 20, 0, 20000, 'Pijatan di titik tertentu sesuai keluhan (batuk/pilek/sembelit/kolik)'],
    ['Terapi Treatment Batuk Pilek (12–24 Bln)', 'Usia 12–24 Bln', 45, 0, 120000, 'Massage seluruh badan bayi, terapi bapil, nebulizer, sinar infrared'],
    ['Kids Massage (> 24 Bln)', 'Usia > 24 Bln', 60, 0, 75000, 'Massage seluruh badan anak durasi 60 menit'],
    ['Massage Terapi Sakit (> 24 Bln)', 'Usia > 24 Bln', 20, 0, 20000, 'Pijatan di titik tertentu sesuai keluhan (batuk/pilek/sembelit/kolik)'],
    ['Terapi Treatment Batuk Pilek (> 24 Bln)', 'Usia > 24 Bln', 60, 0, 125000, 'Massage seluruh badan anak, terapi bapil, nebulizer, sinar infrared'],
    ['Massage GTM (Stimulasi Nafsu Makan)', 'Babycare Lainnya', 30, 0, 55000, 'Pijat stimulasi nafsu makan untuk si kecil yang sedang GTM'],
    ['Massage Baby Brain', 'Babycare Lainnya', 30, 0, 60000, 'Pijat stimulasi perkembangan otak bayi'],
    ['Massage Baby Gym Ball', 'Babycare Lainnya', 30, 0, 60000, 'Pijat & latihan motorik menggunakan gym ball'],
    ['Massage Baby Gym', 'Babycare Lainnya', 30, 0, 50000, 'Pijat lembut & stimulasi baby gym'],
    ['Massage Batuk Pilek', 'Babycare Lainnya', 30, 0, 55000, 'Pijat khusus area dada, punggung & sinus untuk meredakan bapil'],
    ['Massage Baby Kolik', 'Babycare Lainnya', 30, 0, 55000, 'Pijat lembut area perut untuk membantu meredakan kolik & kembung'],
    ['Cukur Gundul Bayi', 'Babycare Lainnya', 30, 0, 30000, 'Perawatan cukur rambut bayi dengan alat steril & lembut'],
    ['Nebulizer', 'Babycare Lainnya', 20, 0, 25000, 'Terapi uap untuk membantu melegakan saluran pernapasan'],
    ['Cuci Hidung', 'Babycare Lainnya', 15, 0, 25000, 'Pembersihan rongga hidung bayi agar bernapas lebih lega'],
    ['Tindik Bayi (Stapler Modern)', 'Babycare Lainnya', 15, 0, 50000, 'Tindik bayi higienis, cepat, dan minim nyeri dengan stapler modern'],
    ['Terapi Sinar Infrared (Baby)', 'Babycare Lainnya', 15, 0, 25000, 'Terapi penghangatan sinar infrared untuk relaksasi & bapil'],
    ['Paket Massage Ibu Nifas', 'Mom Care', 60, 0, 75000, 'Perawatan pijat pemulihan untuk ibu pasca melahirkan'],
    ['Pijat Oksitosin (Melancarkan ASI)', 'Mom Care', 30, 0, 50000, 'Pijat punggung lembut untuk membantu melancarkan produksi ASI'],
    ['Massage Mom Non Bumil + Totok Wajah', 'Mom Care', 60, 0, 75000, 'Pijat relaksasi ibu (non-hamil) dilengkapi totok wajah'],
    ['Terapi Sinar Infrared (Mom Care)', 'Mom Care', 20, 0, 25000, 'Terapi penghangatan sinar infrared untuk relaksasi otot ibu'],
  ].forEach(function (row, i) {
    db.layanan.push({
      id: 'LAY-' + ('00' + (i + 1)).slice(-3),
      nama: row[0],
      kategori: row[1],
      durasi_menit: row[2],
      harga_normal: row[3],
      harga: row[4],
      keterangan: row[5],
      aktif: true,
    });
    db.seq.layanan++;
  });

  // Seed kunjungan hari ini & kemarin
  function addVisit(patientId, layananId, tanggal, jam, status, bayar, metode, extra) {
    var svc = db.layanan.filter(function (l) { return l.id === layananId; })[0];
    db.seq.kunjungan++;
    var v = {
      id: 'KNJ-' + tanggal.replace(/-/g, '') + '-' + ('00' + db.seq.kunjungan).slice(-3),
      pasien_id: patientId,
      tanggal: tanggal,
      jam: jam,
      durasi_menit: svc.durasi_menit,
      layanan_id: layananId,
      terapis: '',
      status: status,
      keluhan: '',
      subjektif: '',
      bb: '',
      tb: '',
      lk: '',
      suhu: '',
      objektif: '',
      assessment: '',
      plan: '',
      catatan_treatment: '',
      harga: svc.harga,
      diskon: 0,
      total: svc.harga,
      status_bayar: bayar,
      metode_bayar: metode,
      dibayar_pada: bayar === 'Lunas' ? now() : '',
      icd10: '',
      dibuat: now(),
      diubah: now(),
    };
    Object.assign(v, extra || {});
    db.kunjungan.push(v);
    return v;
  }

  addVisit('PSN-20261213-001', 'LAY-001', today(), '09:00', 'Terkonfirmasi', 'Belum Bayar', '-');
  addVisit('PSN-20261213-002', 'LAY-007', today(), '10:30', 'Screening TTV', 'Belum Bayar', '-', { bb: '9.1', tb: '78.2', suhu: '36.7', subjektif: 'Bayi aktif' });
  addVisit('PSN-20261213-003', 'LAY-002', today(), '13:30', 'Selesai', 'Lunas', 'QRIS', { bb: '6.8', tb: '64.1', lk: '41.5', suhu: '36.6', objektif: 'Kulit bersih', assessment: 'Sehat, sesi lancar', plan: 'Lanjut pijat 2 minggu' });
  addVisit('PSN-20261213-001', 'LAY-013', shift(-1), '15:00', 'Selesai', 'Lunas', 'Tunai', { bb: '5.2', tb: '60.4' });
  addVisit('PSN-20261213-003', 'LAY-025', shift(-2), '16:30', 'Selesai', 'Lunas', 'Transfer Bank', {});
  addVisit('PSN-20261213-002', 'LAY-003', shift(1), '09:00', 'Baru', 'Belum Bayar', '-');

  db.mutasi.push(
    { id: 'MUT-0001', tanggal: today(), stok_id: 'STK-001', tipe: 'keluar', jumlah: 1, keterangan: 'Pemakaian sesi hari ini', kunjungan_id: '', oleh: 'Ns. Ni Luh Putu Ayu Prasiska', dibuat: now() },
    { id: 'MUT-0002', tanggal: today(), stok_id: 'STK-002', tipe: 'keluar', jumlah: 2, keterangan: 'Popok renang 2 sesi', kunjungan_id: '', oleh: 'Admin Nakes Up', dibuat: now() },
    { id: 'MUT-0003', tanggal: shift(-1), stok_id: 'STK-003', tipe: 'masuk', jumlah: 12, keterangan: 'Restok mingguan', kunjungan_id: '', oleh: 'Admin Nakes Up', dibuat: now() }
  );
  db.seq.mutasi = 3;

  db.keuangan.push(
    { id: 'TRX-0001', tanggal: shift(-1), tipe: 'Pemasukan', kategori: 'Layanan', keterangan: 'Pembayaran sesi Ibu Maya', metode: 'Transfer Bank', jumlah: 50000, referensi_id: '', oleh: 'Admin Nakes Up', dibuat: now() },
    { id: 'TRX-0002', tanggal: shift(-2), tipe: 'Pengeluaran', kategori: 'Belanja Stok', keterangan: 'Restok NaCl 12 pcs', metode: 'Tunai', jumlah: 180000, referensi_id: 'MUT-0003', oleh: 'Admin Nakes Up', dibuat: now() }
  );
  db.seq.keuangan = 2;
  db.seq.trx = 2;

  function nextId(prefix, key, pad) {
    db.seq[key]++;
    return prefix + ('000' + db.seq[key]).slice(-(pad || 3));
  }

  function sortByDate(arr) {
    return arr.slice().sort(function (a, b) { return String(b.dibuat || '').localeCompare(String(a.dibuat || '')); });
  }

  function find(list, id) {
    return list.filter(function (x) { return String(x.id) === String(id); })[0];
  }

  function sessionUser(token) {
    var s = db.sessions[token];
    return s || null;
  }

  function requireSession(token) {
    var s = sessionUser(token);
    if (!s) throw rpcError('Sesi tidak valid atau sudah kedaluwarsa. Silakan login kembali.', 'UNAUTHORIZED');
    return s;
  }

  function isAdmin(user) {
    var p = String(user.peran || '').toLowerCase();
    return p === 'admin' || p === 'owner';
  }

  function rpcError(message, code) {
    var e = new Error(message);
    e.code = code || 'BAD_REQUEST';
    return e;
  }

  function normalizePhone(phone) {
    var d = String(phone || '').replace(/\D/g, '');
    if (d.startsWith('0')) d = '62' + d.slice(1);
    else if (d.startsWith('8')) d = '62' + d;
    return d;
  }

  function profilConfig() {
    var p = db.profil;
    return {
      version: '1.2.0-local',
      businessName: p.businessName || APP.businessName,
      alamat: p.alamat || '',
      adminWa: p.adminWa || APP.adminWa,
      jamOperasional: p.jamOperasional || '',
      loyaltyTarget: Number(p.loyaltyTarget || 5) || 5,
      timeSlots: String(p.timeSlots || APP.timeSlots.join(',')).split(',').map(function (t) { return t.trim(); }).filter(Boolean),
      catatanNota: p.catatanNota || '',
    };
  }

  // ======================================================================
  // Handlers
  // ======================================================================
  var handlers = {
    'public.bootstrap': function () {
      return {
        config: profilConfig(),
        layanan: db.layanan.filter(function (l) { return l.aktif; }),
      };
    },

    'public.slots': function (payload) {
      var dateStr = String(payload.tanggal || '');
      return {
        bookedSlots: db.kunjungan.filter(function (k) { return k.tanggal === dateStr && k.status !== 'Batal'; }).map(function (k) { return k.jam; }),
      };
    },

    'public.book': function (payload) {
      var tanggal = String(payload.tanggal || '');
      var jam = String(payload.jam || '');
      var layananId = String(payload.layanan_id || '');
      var namaBayi = String(payload.nama_bayi || '').trim();
      var namaOrtu = String(payload.nama_ortu || '').trim();
      var noHp = normalizePhone(payload.no_hp);

      if (APP.timeSlots.indexOf(jam) === -1) throw rpcError('Slot jam yang dipilih tidak tersedia.', 'BAD_REQUEST');
      if (!layananId || !namaBayi || !namaOrtu || noHp.length < 9) {
        throw rpcError('Lengkapi nama bayi, nama orang tua, layanan, dan nomor WhatsApp aktif.', 'BAD_REQUEST');
      }

      if (db.kunjungan.some(function (k) { return k.tanggal === tanggal && k.jam === jam && k.status !== 'Batal'; })) {
        throw rpcError('Slot jam ' + jam + ' pada ' + tanggal + ' baru saja terisi. Silakan pilih jam lain.', 'CONFLICT');
      }

      var layanan = db.layanan.filter(function (l) { return l.id === layananId && l.aktif; })[0];
      if (!layanan) throw rpcError('Paket layanan tidak ditemukan atau sedang nonaktif.', 'NOT_FOUND');

      var pasien = db.pasien.filter(function (p) { return p.no_hp === noHp && p.nama_bayi.toLowerCase() === namaBayi.toLowerCase(); })[0];
      if (!pasien) {
        pasien = {
          id: 'PSN-' + tanggal.replace(/-/g, '') + '-' + ('00' + (++db.seq.pasien)).slice(-3),
          nama_bayi: namaBayi,
          tgl_lahir: String(payload.tgl_lahir || ''),
          jenis_kelamin: String(payload.jenis_kelamin || '-'),
          nama_ortu: namaOrtu,
          hubungan: String(payload.hubungan || 'Ibu'),
          no_hp: noHp,
          alamat: String(payload.alamat || '-'),
          alergi: String(payload.alergi || '-'),
          catatan: String(payload.catatan || ''),
          dibuat: now(),
        };
        db.pasien.push(pasien);
      }

      var kunjungan = addVisit(pasien.id, layanan.id, tanggal, jam, 'Baru', 'Belum Bayar', '-', {
        keluhan: String(payload.keluhan || ''),
        subjektif: String(payload.keluhan || ''),
      });
      return { kunjungan: kunjungan, pasien: pasien, layanan: layanan, adminWa: APP.adminWa };
    },

    'auth.login': function (payload) {
      var pin = String(payload.pin || '').trim();
      var user = db.pengguna.filter(function (u) { return u.aktif && db.pins[u.id] === pin; })[0];
      if (!user) throw rpcError('PIN tidak valid atau akun nonaktif.', 'UNAUTHORIZED');
      var token = 'mock-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      db.sessions[token] = { id: user.id, nama: user.nama, peran: user.peran };
      return { token: token, user: { id: user.id, nama: user.nama, peran: user.peran }, expiresIn: 21600 };
    },

    'auth.logout': function (payload) {
      delete db.sessions[payload.token];
      return { loggedOut: true };
    },

    'ops.bootstrap': function (payload) {
      var user = requireSession(payload.token);
      var admin = isAdmin(user);
      return {
        user: { id: user.id, nama: user.nama, peran: user.peran },
        pasien: sortByDate(db.pasien),
        layanan: db.layanan.slice(),
        kunjungan: sortByDate(db.kunjungan),
        stok: db.stok.slice(),
        mutasi: db.mutasi.slice().reverse().slice(0, 60),
        keuangan: admin ? db.keuangan.slice().reverse() : [],
        pengguna: admin ? db.pengguna.map(function (u) { return { id: u.id, nama: u.nama, peran: u.peran, aktif: u.aktif, dibuat: u.dibuat }; }) : [],
        config: profilConfig(),
      };
    },

    'pasien.save': function (payload, user) {
      requireSession(payload.token);
      var item = payload.data || {};
      var namaBayi = String(item.nama_bayi || '').trim();
      var namaOrtu = String(item.nama_ortu || '').trim();
      if (!namaBayi || !namaOrtu) throw rpcError('Nama bayi dan nama orang tua wajib diisi.', 'BAD_REQUEST');

      var clean = {
        nama_bayi: namaBayi,
        tgl_lahir: String(item.tgl_lahir || ''),
        jenis_kelamin: String(item.jenis_kelamin || '-'),
        nama_ortu: namaOrtu,
        hubungan: String(item.hubungan || 'Ibu'),
        no_hp: normalizePhone(item.no_hp),
        alamat: String(item.alamat || '-') || '-',
        alergi: String(item.alergi || '-') || '-',
        catatan: String(item.catatan || ''),
      };

      if (item.id) {
        var existing = find(db.pasien, item.id);
        if (!existing) throw rpcError('Data pasien tidak ditemukan.', 'NOT_FOUND');
        Object.assign(existing, clean);
        return existing;
      }

      var pasien = Object.assign({ id: 'PSN-' + today().replace(/-/g, '') + '-' + ('00' + (++db.seq.pasien)).slice(-3), dibuat: now() }, clean);
      db.pasien.push(pasien);
      return pasien;
    },

    'kunjungan.save': function (payload, user) {
      var item = payload.data || {};
      if (item.id) {
        var visit = find(db.kunjungan, item.id);
        if (!visit) throw rpcError('Data kunjungan tidak ditemukan.', 'NOT_FOUND');
        var status = String(item.status || 'Screening TTV');
        if (['Baru', 'Terkonfirmasi', 'Screening TTV', 'Selesai', 'Batal'].indexOf(status) === -1) {
          throw rpcError('Status kunjungan tidak valid.', 'BAD_REQUEST');
        }
        Object.assign(visit, {
          terapis: String(item.terapis || user.nama),
          status: status,
          keluhan: String(item.keluhan || ''),
          subjektif: String(item.subjektif || ''),
          bb: String(item.bb || ''),
          tb: String(item.tb || ''),
          lk: String(item.lk || ''),
          suhu: String(item.suhu || ''),
          objektif: String(item.objektif || ''),
          assessment: String(item.assessment || ''),
          plan: String(item.plan || ''),
          catatan_treatment: String(item.catatan_treatment || ''),
          icd10: String(item.icd10 || ''),
          diubah: now(),
        });
        return visit;
      }

      var pasien = find(db.pasien, item.pasien_id);
      if (!pasien) throw rpcError('Pasien tidak ditemukan. Tambahkan data pasien terlebih dahulu.', 'NOT_FOUND');
      var layanan = db.layanan.filter(function (l) { return l.id === item.layanan_id && l.aktif; })[0];
      if (!layanan) throw rpcError('Layanan tidak valid atau sedang nonaktif.', 'NOT_FOUND');

      var tanggal = String(item.tanggal || today());
      var jam = String(item.jam || '09:00');
      if (db.kunjungan.some(function (k) { return k.tanggal === tanggal && k.jam === jam && k.status !== 'Batal'; })) {
        throw rpcError('Slot ' + tanggal + ' jam ' + jam + ' sudah terisi kunjungan lain.', 'CONFLICT');
      }

      return addVisit(pasien.id, layanan.id, tanggal, jam, 'Terkonfirmasi', 'Belum Bayar', '-', {
        terapis: String(item.terapis || user.nama),
        keluhan: String(item.keluhan || ''),
      });
    },

    'kunjungan.pay': function (payload, user) {
      if (!isAdmin(requireSession(payload.token))) throw rpcError('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
      var item = payload.data || {};
      var visit = find(db.kunjungan, item.id);
      if (!visit) throw rpcError('Data kunjungan tidak ditemukan.', 'NOT_FOUND');
      if (visit.status === 'Batal') throw rpcError('Kunjungan berstatus Batal tidak dapat ditandai Lunas.', 'BAD_REQUEST');

      var harga = rupiahNum(item.harga);
      var diskon = rupiahNum(item.diskon || 0);
      if (diskon > harga) throw rpcError('Diskon tidak boleh melebihi harga layanan.', 'BAD_REQUEST');

      Object.assign(visit, {
        harga: harga,
        diskon: diskon,
        total: harga - diskon,
        status_bayar: 'Lunas',
        metode_bayar: String(item.metode_bayar || 'QRIS'),
        dibayar_pada: now(),
        status: 'Selesai',
        diubah: now(),
      });
      return visit;
    },

    'stok.save': function (payload, user) {
      requireSession(payload.token);
      var item = payload.data || {};
      var nama = String(item.nama || '').trim();
      if (!nama) throw rpcError('Nama barang wajib diisi.', 'BAD_REQUEST');

      if (item.id) {
        var existing = find(db.stok, item.id);
        if (!existing) throw rpcError('Item stok tidak ditemukan.', 'NOT_FOUND');
        Object.assign(existing, {
          nama: nama,
          kategori: String(item.kategori || 'Perlengkapan'),
          satuan: String(item.satuan || 'pcs'),
          minimum: rupiahNum(item.minimum),
          harga_beli: rupiahNum(item.harga_beli),
          aktif: item.aktif !== false,
        });
        return existing;
      }

      var newItem = {
        id: nextId('STK-', 'stok', 3),
        nama: nama,
        kategori: String(item.kategori || 'Perlengkapan'),
        satuan: String(item.satuan || 'pcs'),
        jumlah: rupiahNum(item.jumlah || 0),
        minimum: rupiahNum(item.minimum !== undefined ? item.minimum : 5),
        harga_beli: rupiahNum(item.harga_beli),
        aktif: true,
      };
      db.stok.push(newItem);
      return newItem;
    },

    'stok.mutate': function (payload, user) {
      var session = requireSession(payload.token);
      var item = payload.data || {};
      var target = find(db.stok, item.stok_id);
      if (!target) throw rpcError('Item stok tidak ditemukan.', 'NOT_FOUND');

      var tipe = String(item.tipe || '').toLowerCase();
      if (['masuk', 'keluar'].indexOf(tipe) === -1) throw rpcError('Tipe mutasi stok harus "masuk" atau "keluar".', 'BAD_REQUEST');
      var qty = rupiahNum(item.jumlah);
      if (qty <= 0) throw rpcError('Jumlah mutasi harus lebih dari 0.', 'BAD_REQUEST');

      var newQty = tipe === 'masuk' ? target.jumlah + qty : target.jumlah - qty;
      if (newQty < 0) throw rpcError('Stok tidak mencukupi (tersisa ' + target.jumlah + ' ' + target.satuan + ').', 'BAD_REQUEST');

      target.jumlah = newQty;
      var mutasi = {
        id: nextId('MUT-', 'mutasi', 4),
        tanggal: today(),
        stok_id: target.id,
        tipe: tipe,
        jumlah: qty,
        keterangan: String(item.keterangan || ''),
        kunjungan_id: String(item.kunjungan_id || ''),
        oleh: session.nama,
        dibuat: now(),
      };
      db.mutasi.push(mutasi);

      var biaya = rupiahNum(item.biaya_belanja || 0);
      if (tipe === 'masuk' && biaya > 0 && isAdmin(session)) {
        db.keuangan.push({
          id: nextId('TRX-', 'keuangan', 4),
          tanggal: today(),
          tipe: 'Pengeluaran',
          kategori: 'Belanja Stok',
          keterangan: 'Restok ' + qty + ' ' + target.satuan + ' ' + target.nama + (mutasi.keterangan ? ' (' + mutasi.keterangan + ')' : ''),
          metode: String(item.metode_bayar || 'Tunai'),
          jumlah: biaya,
          referensi_id: mutasi.id,
          oleh: session.nama,
          dibuat: now(),
        });
      }

      return { stok: target, mutasi: mutasi };
    },

    'layanan.save': function (payload, user) {
      if (!isAdmin(requireSession(payload.token))) throw rpcError('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
      var item = payload.data || {};
      var nama = String(item.nama || '').trim();
      if (!nama) throw rpcError('Nama layanan wajib diisi.', 'BAD_REQUEST');

      if (item.id) {
        var existing = find(db.layanan, item.id);
        if (!existing) throw rpcError('Layanan tidak ditemukan.', 'NOT_FOUND');
        Object.assign(existing, {
          nama: nama,
          kategori: String(item.kategori || 'Babycare Lainnya'),
          durasi_menit: rupiahNum(item.durasi_menit || 30),
          harga_normal: rupiahNum(item.harga_normal),
          harga: rupiahNum(item.harga),
          keterangan: String(item.keterangan || ''),
          aktif: item.aktif !== false,
        });
        return existing;
      }

      var svc = {
        id: 'LAY-' + ('00' + (++db.seq.layanan)).slice(-3),
        nama: nama,
        kategori: String(item.kategori || 'Babycare Lainnya'),
        durasi_menit: rupiahNum(item.durasi_menit || 30),
        harga_normal: rupiahNum(item.harga_normal),
        harga: rupiahNum(item.harga),
        keterangan: String(item.keterangan || ''),
        aktif: true,
      };
      db.layanan.push(svc);
      return svc;
    },

    'layanan.toggle': function (payload, user) {
      if (!isAdmin(requireSession(payload.token))) throw rpcError('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
      var svc = find(db.layanan, payload.id);
      if (!svc) throw rpcError('Layanan tidak ditemukan.', 'NOT_FOUND');
      svc.aktif = Boolean(payload.aktif);
      return svc;
    },

    'keuangan.save': function (payload, user) {
      var session = requireSession(payload.token);
      if (!isAdmin(session)) throw rpcError('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
      var item = payload.data || {};
      var keterangan = String(item.keterangan || '').trim();
      var jumlah = rupiahNum(item.jumlah);
      var tipe = String(item.tipe || 'Pengeluaran');
      if (!keterangan) throw rpcError('Keterangan transaksi wajib diisi.', 'BAD_REQUEST');
      if (jumlah <= 0) throw rpcError('Nominal transaksi harus lebih dari 0.', 'BAD_REQUEST');
      if (['Pemasukan', 'Pengeluaran'].indexOf(tipe) === -1) throw rpcError('Tipe transaksi tidak valid.', 'BAD_REQUEST');

      var trx = {
        id: nextId('TRX-', 'keuangan', 4),
        tanggal: String(item.tanggal || today()),
        tipe: tipe,
        kategori: String(item.kategori || 'Operasional'),
        keterangan: keterangan,
        metode: String(item.metode || 'Tunai'),
        jumlah: jumlah,
        referensi_id: '',
        oleh: session.nama,
        dibuat: now(),
      };
      db.keuangan.push(trx);
      return trx;
    },

    'keuangan.delete': function (payload, user) {
      if (!isAdmin(requireSession(payload.token))) throw rpcError('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
      var idx = db.keuangan.findIndex(function (t) { return String(t.id) === String(payload.id); });
      if (idx === -1) throw rpcError('Transaksi tidak ditemukan.', 'NOT_FOUND');
      db.keuangan.splice(idx, 1);
      return { deleted: true };
    },

    'pasien.delete': function (payload, user) {
      if (!isAdmin(requireSession(payload.token))) throw rpcError('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
      var id = String(payload.id || '').trim();
      if (!id) throw rpcError('ID pasien wajib diisi.', 'BAD_REQUEST');
      if (String(payload.konfirmasi || '').trim() !== id) throw rpcError('Konfirmasi hapus tidak cocok.', 'BAD_REQUEST');
      if (!db.pasien.some(function (p) { return String(p.id) === id; })) throw rpcError('Pasien tidak ditemukan.', 'NOT_FOUND');
      var visits = db.kunjungan.filter(function (k) { return String(k.pasien_id) === id; });
      if (visits.length && !payload.hapus_kunjungan) throw rpcError('Pasien masih punya kunjungan.', 'CONFLICT');
      var visitIds = visits.map(function (k) { return String(k.id); });
      var nota = db.keuangan.filter(function (t) { return visitIds.indexOf(String(t.referensi_id)) !== -1; });
      db.keuangan = db.keuangan.filter(function (t) { return nota.indexOf(t) === -1; });
      db.kunjungan = db.kunjungan.filter(function (k) { return visitIds.indexOf(String(k.id)) === -1; });
      db.pasien = db.pasien.filter(function (p) { return String(p.id) !== id; });
      return { deleted: true, kunjungan: visits.length, nota: nota.length };
    },

    'profil.save': function (payload, user) {
      if (!isAdmin(requireSession(payload.token))) throw rpcError('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
      var item = payload.data || {};
      var keys = Object.keys(db.profil);
      keys.forEach(function (k) {
        if (item[k] !== undefined) db.profil[k] = String(item[k]).trim();
      });
      if (!db.profil.businessName) throw rpcError('Nama klinik wajib diisi.', 'BAD_REQUEST');
      var slots = String(db.profil.timeSlots || '').split(',').map(function (t) { return t.trim(); }).filter(function (t) { return /^[0-9]{2}:[0-9]{2}$/.test(t); });
      if (!slots.length) throw rpcError('Slot jam minimal satu, format HH:MM dipisah koma.', 'BAD_REQUEST');
      db.profil.timeSlots = slots.join(',');
      if (Number(db.profil.loyaltyTarget) < 1) throw rpcError('Target loyalty minimal 1.', 'BAD_REQUEST');
      return { config: profilConfig() };
    },

    'pengguna.save': function (payload, user) {
      var session = requireSession(payload.token);
      if (!isAdmin(session)) throw rpcError('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
      var item = payload.data || {};
      var nama = String(item.nama || '').trim();
      var pin = String(item.pin || '').trim();
      var peran = isAdmin({ peran: item.peran }) ? 'admin' : 'petugas';
      if (!nama) throw rpcError('Nama staf wajib diisi.', 'BAD_REQUEST');
      if (pin && pin.length < 4) throw rpcError('PIN minimal 4 karakter.', 'BAD_REQUEST');

      if (item.id) {
        var existing = find(db.pengguna, item.id);
        if (!existing) throw rpcError('Akun pengguna tidak ditemukan.', 'NOT_FOUND');
        existing.nama = nama;
        existing.peran = peran;
        existing.aktif = item.aktif !== false;
        if (pin) {
          if (db.pengguna.some(function (u) { return u.aktif && u.id !== existing.id && db.pins[u.id] === pin; })) {
            throw rpcError('PIN tersebut sudah digunakan oleh akun aktif lain.', 'CONFLICT');
          }
          db.pins[existing.id] = pin;
        }
        // revoke sesi lama akun ini
        Object.keys(db.sessions).forEach(function (t) {
          if (db.sessions[t].id === existing.id) delete db.sessions[t];
        });
        return existing;
      }

      if (!pin) throw rpcError('PIN login wajib diisi untuk akun baru.', 'BAD_REQUEST');
      if (db.pengguna.some(function (u) { return u.aktif && db.pins[u.id] === pin; })) {
        throw rpcError('PIN tersebut sudah digunakan oleh akun aktif lain.', 'CONFLICT');
      }
      var newUser = {
        id: 'USR-' + ('00' + (++db.seq.pengguna)).slice(-3),
        nama: nama,
        peran: peran,
        aktif: item.aktif !== false,
        dibuat: now(),
      };
      db.pengguna.push(newUser);
      db.pins[newUser.id] = pin;
      return newUser;
    },
  };

  function dispatch(action, payload) {
    payload = payload && typeof payload === 'object' ? payload : {};
    var handler = handlers[action];
    if (!handler) return { ok: false, error: 'Aksi tidak dikenal: ' + action, code: 'NOT_FOUND' };
    try {
      var session = payload.token ? db.sessions[payload.token] || null : null;
      return { ok: true, data: handler(payload, session) };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err), code: (err && err.code) || 'INTERNAL' };
    }
  }

  // Stub google.script.run: runner baru tiap akses, seperti GAS asli
  window.google = window.google || {};
  window.google.script = {
    run: {
      withSuccessHandler: function (fn) {
        var failureCb = null;
        var runner = {
          withFailureHandler: function (f) { failureCb = f; return runner; },
          withUserObject: function () { return runner; },
          rpc: function (action, payload) {
            var res = dispatch(action, payload);
            setTimeout(function () {
              try {
                // GAS memanggil success handler dengan objek {ok:false,...} juga;
                // failure handler hanya untuk error transport.
                if (fn) fn(res);
              } catch (e) {
                console.error(e);
              }
            }, 60);
          },
        };
        return runner;
      },
    },
  };
})();
