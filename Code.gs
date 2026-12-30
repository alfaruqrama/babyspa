/**
 * Baby Spa Ledger · Nakes Up Klinik
 * Backend Google Apps Script dengan Google Sheets sebagai database relasional.
 *
 * Client berkomunikasi melalui satu pintu dispatcher: rpc(action, payload).
 * Format respons standar: { ok: true, data } atau { ok: false, error, code }.
 */

var APP = {
  version: '1.2.0',
  tz: 'Asia/Jakarta',
  sessionSeconds: 21600, // 6 jam
  maxLoginFailures: 20,
  loginLockSeconds: 300, // 5 menit
  spreadsheetId: '1S9n6R9zLT4TiHxMNwaJVGvp7TDf8H7dMexSdSUrhPgI',
  businessName: 'Nakes Up Klinik',
  adminWa: '6287768836616',
  loyaltyTarget: 5,
  timeSlots: ['09:00', '10:30', '12:00', '13:30', '15:00', '16:30'],
  validVisitStatuses: ['Baru', 'Terkonfirmasi', 'Screening TTV', 'Selesai', 'Batal'],
  validCashTypes: ['Pemasukan', 'Pengeluaran'],
  validStockTypes: ['masuk', 'keluar'],
  sheets: {
    pengguna: {
      name: 'Pengguna',
      headers: ['id', 'nama', 'peran', 'pin_hash', 'salt', 'aktif', 'dibuat'],
    },
    pasien: {
      name: 'Pasien',
      headers: [
        'id', 'nama_bayi', 'tgl_lahir', 'jenis_kelamin', 'nama_ortu', 'hubungan',
        'no_hp', 'alamat', 'alergi', 'catatan', 'dibuat',
      ],
    },
    layanan: {
      name: 'Layanan',
      headers: ['id', 'nama', 'kategori', 'durasi_menit', 'harga_normal', 'harga', 'keterangan', 'aktif'],
    },
    kunjungan: {
      name: 'Kunjungan',
      headers: [
        'id', 'pasien_id', 'tanggal', 'jam', 'durasi_menit', 'layanan_id', 'terapis',
        'status', 'keluhan', 'subjektif', 'bb', 'tb', 'lk', 'suhu', 'objektif',
        'assessment', 'plan', 'catatan_treatment', 'harga', 'diskon', 'total',
        'status_bayar', 'metode_bayar', 'dibayar_pada', 'dibuat', 'diubah',
        'kontrol_berikut', 'consent', 'consent_oleh', 'consent_pada', 'icd10',
      ],
    },
    stok: {
      name: 'Stok',
      headers: ['id', 'nama', 'kategori', 'satuan', 'jumlah', 'minimum', 'harga_beli', 'aktif'],
    },
    mutasi: {
      name: 'MutasiStok',
      headers: ['id', 'tanggal', 'stok_id', 'tipe', 'jumlah', 'keterangan', 'kunjungan_id', 'oleh', 'dibuat'],
    },
    keuangan: {
      name: 'Keuangan',
      headers: ['id', 'tanggal', 'tipe', 'kategori', 'keterangan', 'metode', 'jumlah', 'referensi_id', 'oleh', 'dibuat'],
    },
    profil: {
      name: 'Profil',
      headers: ['kunci', 'nilai'],
    },
  },
};

var PROFIL_DEFAULTS_ = {
  businessName: 'Nakes Up Klinik',
  alamat: 'Jl. Contoh No. 1, Denpasar',
  adminWa: '6287768836616',
  jamOperasional: 'Buka setiap hari 09.00-17.00',
  loyaltyTarget: '5',
  timeSlots: '09:00,10:30,12:00,13:30,15:00,16:30',
  catatanNota: 'Terima kasih atas kunjungan Bunda & Si Kecil!',
};

// Cache objek Spreadsheet per satu siklus eksekusi GAS untuk menghindari openById berulang
var SS_CACHE_ = null;

// =========================================================================
// ENTRY POINT WEB APP & TEMPLATE HELPER
// =========================================================================

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action) {
    var payload = {};
    if (p.payload) {
      try { payload = JSON.parse(p.payload); } catch (err) { payload = {}; }
    }
    return jsonOut_(rpc(p.action, payload), p.callback);
  }
  var tpl;
  try {
    tpl = HtmlService.createTemplateFromFile('Index');
  } catch (err) {
    tpl = HtmlService.createTemplateFromFile('index');
  }
  return tpl.evaluate()
    .setTitle(APP.businessName + ': Reservasi Online & Portal Staf')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// Endpoint JSON untuk frontend yang dihosting di luar GAS (mis. Cloudflare Pages).
// Body dikirim sebagai text/plain agar tak memicu preflight OPTIONS yang tak didukung GAS.
function doPost(e) {
  var body;
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return jsonOut_({ ok: false, error: 'Body bukan JSON valid.', code: 'BAD_REQUEST' });
  }
  return jsonOut_(rpc(body.action, body.payload));
}

function jsonOut_(res, callback) {
  var json = JSON.stringify(res);
  if (callback && /^[A-Za-z_$][\w$]*$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// =========================================================================
// SINGLE RPC DISPATCHER
// =========================================================================

function rpc(action, payload) {
  try {
    payload = payload && typeof payload === 'object' ? payload : {};
    var act = String(action || '').trim();

    // 1. Route Publik (tanpa token sesi)
    if (act === 'public.bootstrap') return ok_(handlePublicBootstrap_());
    if (act === 'public.slots') return ok_(handlePublicSlots_(payload));
    if (act === 'public.book') return ok_(withLock_(function() { return handlePublicBook_(payload); }));
    if (act === 'auth.login') return ok_(handleLogin_(payload));

    // 2. Validasi Token Sesi Terpusat (termasuk cek revokasi akun)
    var session = requireSession_(payload.token);
    if (!session) {
      return fail_('Sesi tidak valid atau sudah kedaluwarsa. Silakan login kembali.', 'UNAUTHORIZED');
    }

    if (act === 'auth.logout') return ok_(handleLogout_(payload.token));
    if (act === 'ops.bootstrap') return ok_(handleOpsBootstrap_(session));

    // 3. Route Operasional (Admin & Petugas) — dibungkus script lock untuk mencegah race condition
    if (act === 'pasien.save') return ok_(withLock_(function() { return handlePasienSave_(payload); }));
    if (act === 'kunjungan.save') return ok_(withLock_(function() { return handleKunjunganSave_(payload, session); }));
    if (act === 'stok.save') return ok_(withLock_(function() { return handleStokSave_(payload); }));
    if (act === 'stok.mutate') return ok_(withLock_(function() { return handleStokMutate_(payload, session); }));

    // 4. Route Khusus Admin
    if (!isAdminRole_(session.peran)) {
      return fail_('Aksi ini hanya dapat diakses oleh Admin.', 'FORBIDDEN');
    }

    if (act === 'kunjungan.pay') return ok_(withLock_(function() { return handleKunjunganPay_(payload); }));
    if (act === 'layanan.save') return ok_(withLock_(function() { return handleLayananSave_(payload); }));
    if (act === 'layanan.toggle') return ok_(withLock_(function() { return handleLayananToggle_(payload); }));
    if (act === 'keuangan.save') return ok_(withLock_(function() { return handleKeuanganSave_(payload, session); }));
    if (act === 'keuangan.delete') return ok_(withLock_(function() { return handleKeuanganDelete_(payload); }));
    if (act === 'pasien.delete') return ok_(withLock_(function() { return handlePasienDelete_(payload); }));
    if (act === 'pengguna.save') return ok_(withLock_(function() { return handlePenggunaSave_(payload, session); }));
    if (act === 'profil.save') return ok_(withLock_(function() { return handleProfilSave_(payload); }));

    return fail_('Aksi RPC tidak dikenali: ' + act, 'NOT_FOUND');
  } catch (err) {
    return fail_(err && err.message ? err.message : String(err), err && err.code ? err.code : 'INTERNAL_ERROR');
  }
}

function ok_(data) {
  return { ok: true, data: data };
}

function fail_(message, code) {
  return { ok: false, error: String(message || 'Terjadi kesalahan'), code: code || 'ERROR' };
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    throw createError_('Server sedang sibuk memproses permintaan lain. Silakan coba beberapa detik lagi.', 'BUSY');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function createError_(message, code) {
  var err = new Error(message);
  err.code = code || 'BAD_REQUEST';
  return err;
}

// =========================================================================
// DATABASE & SHEET HELPERS
// =========================================================================

function getSs_() {
  if (SS_CACHE_) return SS_CACHE_;
  var propsId = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  var id = String(propsId || APP.spreadsheetId || '').trim();
  if (!id || id === 'GANTI_DENGAN_SPREADSHEET_ID_ANDA') {
    throw createError_('SPREADSHEET_ID belum dikonfigurasi pada Code.gs atau Script Properties.', 'CONFIG_ERROR');
  }
  SS_CACHE_ = SpreadsheetApp.openById(id);
  return SS_CACHE_;
}

function getSheet_(key) {
  var def = APP.sheets[key];
  if (!def) throw createError_('Definisi sheet tidak ditemukan: ' + key, 'INTERNAL_ERROR');
  var ss = getSs_();
  var sheet = ss.getSheetByName(def.name);
  if (!sheet) {
    sheet = ss.insertSheet(def.name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(def.headers);
    sheet.getRange(1, 1, 1, def.headers.length).setFontWeight('bold').setBackground('#e0f2fe');
    sheet.setFrozenRows(1);
    seedInitialSheet_(key, sheet);
  }
  syncHeaders_(key, sheet);
  return sheet;
}

/** Menambahkan nama kolom baru ke baris 1 sheet lama tanpa menimpa yang sudah ada. */
function syncHeaders_(key, sheet) {
  var def = APP.sheets[key];
  if (sheet.getLastRow() === 0) return;
  var width = Math.max(sheet.getLastColumn(), 1);
  var current = sheet.getRange(1, 1, 1, width).getValues()[0];
  for (var c = 0; c < def.headers.length; c++) {
    if (String(current[c] || '').trim()) continue;
    sheet.getRange(1, c + 1).setValue(def.headers[c]).setFontWeight('bold').setBackground('#e0f2fe');
  }
}

function seedInitialSheet_(key, sheet) {
  var now = nowIso_();
  if (key === 'pengguna') {
    var adminSalt = generateSalt_();
    var petugasSalt = generateSalt_();
    sheet.appendRow(['USR-001', 'Admin Nakes Up', 'admin', hashPin_('1234', adminSalt), adminSalt, true, "'" + now]);
    sheet.appendRow(['USR-002', 'Ns. Ni Luh Putu Ayu Prasiska', 'petugas', hashPin_('5678', petugasSalt), petugasSalt, true, "'" + now]);
  } else if (key === 'layanan') {
    var katalog = [
      // Paket Treatment SPA BABY (Promo)
      ['LAY-001', 'Paket 1: Baby Spa', 'Paket Spa Baby', 45, 100000, 75000, 'Berenang + Massage Baby', true],
      ['LAY-002', 'Paket 2: Baby Spa Premium', 'Paket Spa Baby', 60, 125000, 100000, 'Berenang + Massage Baby + Brain Gym', true],
      ['LAY-003', 'Paket 3: Baby Spa Premium Komplit', 'Paket Spa Baby', 60, 150000, 125000, 'Berenang + Massage Baby + Brain Gym + Baby Gym', true],
      // Usia 0 - 12 Bulan
      ['LAY-004', 'Baby Massage + Baby Gym (0–12 Bln)', 'Usia 0–12 Bln', 45, 0, 60000, 'Massage seluruh badan bayi + baby gym durasi 35–45 menit', true],
      ['LAY-005', 'Massage Terapi Sakit (0–12 Bln)', 'Usia 0–12 Bln', 20, 0, 20000, 'Pijatan di titik tertentu sesuai keluhan (batuk/pilek/sembelit/kolik)', true],
      ['LAY-006', 'Terapi Treatment Batuk Pilek (0–12 Bln)', 'Usia 0–12 Bln', 45, 0, 120000, 'Massage seluruh badan bayi, terapi bapil, nebulizer, sinar infrared', true],
      // Usia 12 - 24 Bulan
      ['LAY-007', 'Toddler Massage (12–24 Bln)', 'Usia 12–24 Bln', 45, 0, 65000, 'Massage seluruh badan bayi durasi 35–45 menit', true],
      ['LAY-008', 'Massage Terapi Sakit (12–24 Bln)', 'Usia 12–24 Bln', 20, 0, 20000, 'Pijatan di titik tertentu sesuai keluhan (batuk/pilek/sembelit/kolik)', true],
      ['LAY-009', 'Terapi Treatment Batuk Pilek (12–24 Bln)', 'Usia 12–24 Bln', 45, 0, 120000, 'Massage seluruh badan bayi, terapi bapil, nebulizer, sinar infrared', true],
      // Usia > 24 Bulan
      ['LAY-010', 'Kids Massage (> 24 Bln)', 'Usia > 24 Bln', 60, 0, 75000, 'Massage seluruh badan anak durasi 60 menit', true],
      ['LAY-011', 'Massage Terapi Sakit (> 24 Bln)', 'Usia > 24 Bln', 20, 0, 20000, 'Pijatan di titik tertentu sesuai keluhan (batuk/pilek/sembelit/kolik)', true],
      ['LAY-012', 'Terapi Treatment Batuk Pilek (> 24 Bln)', 'Usia > 24 Bln', 60, 0, 125000, 'Massage seluruh badan anak, terapi bapil, nebulizer, sinar infrared', true],
      // Layanan Babycare Lainnya
      ['LAY-013', 'Massage GTM (Stimulasi Nafsu Makan)', 'Babycare Lainnya', 30, 0, 55000, 'Pijat stimulasi nafsu makan untuk si kecil yang sedang GTM', true],
      ['LAY-014', 'Massage Baby Brain', 'Babycare Lainnya', 30, 0, 60000, 'Pijat stimulasi perkembangan otak bayi', true],
      ['LAY-015', 'Massage Baby Gym Ball', 'Babycare Lainnya', 30, 0, 60000, 'Pijat & latihan motorik menggunakan gym ball', true],
      ['LAY-016', 'Massage Baby Gym', 'Babycare Lainnya', 30, 0, 50000, 'Pijat lembut & stimulasi baby gym', true],
      ['LAY-017', 'Massage Batuk Pilek', 'Babycare Lainnya', 30, 0, 55000, 'Pijat khusus area dada, punggung & sinus untuk meredakan bapil', true],
      ['LAY-018', 'Massage Baby Kolik', 'Babycare Lainnya', 30, 0, 55000, 'Pijat lembut area perut untuk membantu meredakan kolik & kembung', true],
      ['LAY-019', 'Cukur Gundul Bayi', 'Babycare Lainnya', 30, 0, 30000, 'Perawatan cukur rambut bayi dengan alat steril & lembut', true],
      ['LAY-020', 'Nebulizer', 'Babycare Lainnya', 20, 0, 25000, 'Terapi uap untuk membantu melegakan saluran pernapasan', true],
      ['LAY-021', 'Cuci Hidung', 'Babycare Lainnya', 15, 0, 25000, 'Pembersihan rongga hidung bayi agar bernapas lebih lega', true],
      ['LAY-022', 'Tindik Bayi (Stapler Modern)', 'Babycare Lainnya', 15, 0, 50000, 'Tindik bayi higienis, cepat, dan minim nyeri dengan stapler modern', true],
      ['LAY-023', 'Terapi Sinar Infrared (Baby)', 'Babycare Lainnya', 15, 0, 25000, 'Terapi penghangatan sinar infrared untuk relaksasi & bapil', true],
      // Layanan Mom Care
      ['LAY-024', 'Paket Massage Ibu Nifas', 'Mom Care', 60, 0, 75000, 'Perawatan pijat pemulihan untuk ibu pasca melahirkan', true],
      ['LAY-025', 'Pijat Oksitosin (Melancarkan ASI)', 'Mom Care', 30, 0, 50000, 'Pijat punggung lembut untuk membantu melancarkan produksi ASI', true],
      ['LAY-026', 'Massage Mom Non Bumil + Totok Wajah', 'Mom Care', 60, 0, 75000, 'Pijat relaksasi ibu (non-hamil) dilengkapi totok wajah', true],
      ['LAY-027', 'Terapi Sinar Infrared (Mom Care)', 'Mom Care', 20, 0, 25000, 'Terapi penghangatan sinar infrared untuk relaksasi otot ibu', true],
    ];
    sheet.getRange(2, 1, katalog.length, katalog[0].length).setValues(katalog);
  } else if (key === 'profil') {
    Object.keys(PROFIL_DEFAULTS_).forEach(function(k) {
      sheet.appendRow([k, PROFIL_DEFAULTS_[k]]);
    });
  } else if (key === 'stok') {
    sheet.appendRow(['STK-001', 'Organic Lavender Baby Oil (100ml)', 'Minyak Pijat', 'botol', 14, 5, 45000, true]);
    sheet.appendRow(['STK-002', 'Swim Diaper / Popok Renang M', 'Perlengkapan', 'pcs', 28, 10, 6500, true]);
    sheet.appendRow(['STK-003', 'Cairan NaCl / Nebulizer Kit', 'Terapi', 'pcs', 12, 5, 15000, true]);
    sheet.appendRow(['STK-004', 'Stapler Tindik Bayi Steril', 'Perlengkapan', 'pasang', 8, 4, 25000, true]);
  }
}

/**
 * Jalankan fungsi ini sekali secara manual dari GAS Editor untuk membuat semua tab sheet.
 */
function setupDatabase() {
  return withLock_(function() {
    Object.keys(APP.sheets).forEach(function(key) {
      getSheet_(key);
    });
    return 'Semua sheet Baby Spa Ledger (' + APP.businessName + ') berhasil diinisialisasi.';
  });
}

function readTable_(key) {
  var def = APP.sheets[key];
  var sheet = getSheet_(key);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var values = sheet.getRange(2, 1, lastRow - 1, def.headers.length).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0]) continue;
    var obj = { _row: i + 2 };
    for (var c = 0; c < def.headers.length; c++) {
      obj[def.headers[c]] = normalizeCell_(def.headers[c], row[c]);
    }
    out.push(obj);
  }
  return out;
}

function appendObject_(key, obj) {
  var def = APP.sheets[key];
  var sheet = getSheet_(key);
  var row = def.headers.map(function(h) {
    return serializeCell_(h, obj[h]);
  });
  sheet.appendRow(row);
  return obj;
}

function updateRowById_(key, id, patchObj) {
  var def = APP.sheets[key];
  var sheet = getSheet_(key);
  var rows = readTable_(key);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id)) {
      var merged = {};
      def.headers.forEach(function(h) {
        merged[h] = Object.prototype.hasOwnProperty.call(patchObj, h) ? patchObj[h] : rows[i][h];
      });
      var rowValues = def.headers.map(function(h) {
        return serializeCell_(h, merged[h]);
      });
      sheet.getRange(rows[i]._row, 1, 1, def.headers.length).setValues([rowValues]);
      return merged;
    }
  }
  throw createError_('Data dengan ID ' + id + ' tidak ditemukan pada sheet ' + def.name + '.', 'NOT_FOUND');
}

function deleteRowById_(key, id) {
  var sheet = getSheet_(key);
  var rows = readTable_(key);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id)) {
      sheet.deleteRow(rows[i]._row);
      return true;
    }
  }
  return false;
}

function stripMeta_(list) {
  return list.map(function(item) {
    var copy = {};
    Object.keys(item).forEach(function(k) {
      if (k !== '_row') copy[k] = item[k];
    });
    return copy;
  });
}

// =========================================================================
// VALIDATOR, FORMATTER, SANITASI & SECURITY HELPERS
// =========================================================================

function nowIso_() {
  return Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH:mm:ss');
}

function todayIso_() {
  return Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd');
}

function isValidDateIso_(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(str || '').trim());
}

function parseNonNegativeNumber_(val, label) {
  var num = Number(val);
  if (!isFinite(num) || num < 0) {
    throw createError_(label + ' harus berupa angka valid minimal 0.', 'BAD_REQUEST');
  }
  return num;
}

function parsePositiveNumber_(val, label) {
  var num = Number(val);
  if (!isFinite(num) || num <= 0) {
    throw createError_(label + ' harus berupa angka lebih dari 0.', 'BAD_REQUEST');
  }
  return num;
}

function normalizeCell_(header, val) {
  if (val instanceof Date) {
    if (header === 'tanggal' || header === 'tgl_lahir' || header === 'kontrol_berikut') {
      return Utilities.formatDate(val, APP.tz, 'yyyy-MM-dd');
    }
    return Utilities.formatDate(val, APP.tz, 'yyyy-MM-dd HH:mm:ss');
  }
  if (header === 'aktif') {
    if (val === true || val === 1) return true;
    if (val === false || val === 0 || val === null || val === undefined || val === '') return false;
    var flag = String(val).trim().toLowerCase();
    return flag === 'true' || flag === '1' || flag === 'ya' || flag === 'aktif';
  }
  var numericCols = ['durasi_menit', 'harga_normal', 'harga', 'diskon', 'total', 'jumlah', 'minimum', 'harga_beli'];
  if (numericCols.indexOf(header) !== -1) {
    var n = Number(val);
    return isFinite(n) ? n : 0;
  }
  return val === null || val === undefined ? '' : String(val).replace(/^'/, '');
}

/**
 * Mencegah Formula Injection pada Google Sheets (awalan =, +, -, @, tab, cr)
 * serta menjaga kolom tanggal/jam/HP tetap tersimpan sebagai teks murni.
 */
function serializeCell_(header, val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return isFinite(val) ? val : 0;

  var str = String(val);
  var textPrefixCols = ['tanggal', 'tgl_lahir', 'jam', 'no_hp', 'dibuat', 'diubah', 'dibayar_pada', 'kontrol_berikut', 'consent_pada'];
  if (textPrefixCols.indexOf(header) !== -1 && str !== '') {
    return "'" + str;
  }
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function normalizePhone_(phone) {
  var d = String(phone || '').replace(/\D/g, '');
  if (d.indexOf('0') === 0) d = '62' + d.slice(1);
  else if (d.indexOf('8') === 0) d = '62' + d;
  return d;
}

/**
 * Menghasilkan ID berurutan berbasis nilai terbesar agar aman dari duplikasi saat baris dihapus.
 */
function nextSeqId_(prefix, rows) {
  var maxNum = 0;
  var head = prefix + '-';
  for (var i = 0; i < rows.length; i++) {
    var id = String(rows[i].id || '');
    if (id.indexOf(head) === 0) {
      var tail = parseInt(id.slice(head.length), 10);
      if (isFinite(tail) && tail > maxNum) maxNum = tail;
    }
  }
  return head + String(maxNum + 1).padStart(3, '0');
}

function generateId_(prefix) {
  var ts = Utilities.formatDate(new Date(), APP.tz, 'yyMMddHHmmss');
  var rnd = Math.floor(100 + Math.random() * 900);
  return prefix + '-' + ts + '-' + rnd;
}

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

function hashPin_(pin, salt) {
  var raw = String(salt) + ':' + String(pin).trim();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return digest.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function constantTimeEquals_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  var diff = sa.length ^ sb.length;
  var len = Math.max(sa.length, sb.length);
  for (var i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function createSession_(user) {
  var token = Utilities.getUuid() + '-' + generateSalt_();
  var payload = {
    id: user.id,
    nama: user.nama,
    peran: user.peran,
    issuedAt: Date.now(),
  };
  CacheService.getScriptCache().put('sess_' + token, JSON.stringify(payload), APP.sessionSeconds);
  return {
    token: token,
    user: { id: user.id, nama: user.nama, peran: user.peran },
    expiresIn: APP.sessionSeconds,
  };
}

function revokeUserSessions_(userId) {
  CacheService.getScriptCache().put('revoked_' + String(userId), String(Date.now()), APP.sessionSeconds);
}

function requireSession_(token) {
  if (!token) return null;
  var cache = CacheService.getScriptCache();
  var raw = cache.get('sess_' + String(token));
  if (!raw) return null;
  try {
    var session = JSON.parse(raw);
    var revokedAt = Number(cache.get('revoked_' + String(session.id)) || 0);
    if (revokedAt && Number(session.issuedAt || 0) < revokedAt) {
      cache.remove('sess_' + String(token));
      return null;
    }
    return session;
  } catch (e) {
    return null;
  }
}

function isAdminRole_(peran) {
  var r = String(peran || '').toLowerCase();
  return r === 'admin' || r === 'owner';
}

// =========================================================================
// HANDLERS: PUBLIK & AUTH
// =========================================================================

function readProfil_() {
  var rows = readTable_('profil');
  var map = {};
  Object.keys(PROFIL_DEFAULTS_).forEach(function(k) { map[k] = PROFIL_DEFAULTS_[k]; });
  rows.forEach(function(r) {
    var k = String(r.kunci || '').trim();
    if (k && Object.prototype.hasOwnProperty.call(PROFIL_DEFAULTS_, k)) {
      map[k] = String(r.nilai === null || r.nilai === undefined ? '' : r.nilai);
    }
  });
  return {
    businessName: map.businessName || PROFIL_DEFAULTS_.businessName,
    alamat: map.alamat || '',
    adminWa: map.adminWa || '',
    jamOperasional: map.jamOperasional || '',
    loyaltyTarget: Number(map.loyaltyTarget || 5) || 5,
    timeSlots: String(map.timeSlots || PROFIL_DEFAULTS_.timeSlots).split(',').map(function(t) { return t.trim(); }).filter(Boolean),
    catatanNota: map.catatanNota || '',
  };
}

function handleProfilSave_(payload) {
  var item = payload.data || {};
  var clean = {};
  Object.keys(PROFIL_DEFAULTS_).forEach(function(k) {
    if (item[k] !== undefined) clean[k] = String(item[k]).trim();
  });
  if (!clean.businessName) throw createError_('Nama klinik wajib diisi.', 'BAD_REQUEST');
  var slots = [];
  if (clean.timeSlots !== undefined) {
    slots = clean.timeSlots.split(',').map(function(t) { return t.trim(); }).filter(function(t) { return /^\d{2}:\d{2}$/.test(t); });
    if (!slots.length) throw createError_('Slot jam minimal satu, format HH:MM dipisah koma.', 'BAD_REQUEST');
    clean.timeSlots = slots.join(',');
  }
  if (clean.loyaltyTarget !== undefined) {
    var lt = Number(clean.loyaltyTarget);
    if (!isFinite(lt) || lt < 1) throw createError_('Target loyalty minimal 1.', 'BAD_REQUEST');
    clean.loyaltyTarget = String(Math.floor(lt));
  }
  var sheet = getSheet_('profil');
  var rows = readTable_('profil');
  Object.keys(clean).forEach(function(k) {
    var found = rows.filter(function(r) { return String(r.kunci) === k; })[0];
    if (found) sheet.getRange(found._row, 2).setValue(clean[k]);
    else sheet.appendRow([k, clean[k]]);
  });
  return { config: readProfil_() };
}

function handlePublicBootstrap_() {
  var layanan = stripMeta_(readTable_('layanan')).filter(function(l) {
    return l.aktif;
  });
  var profil = readProfil_();
  return {
    config: {
      version: APP.version,
      businessName: profil.businessName,
      alamat: profil.alamat,
      adminWa: profil.adminWa,
      jamOperasional: profil.jamOperasional,
      loyaltyTarget: profil.loyaltyTarget,
      timeSlots: profil.timeSlots,
      catatanNota: profil.catatanNota,
    },
    layanan: layanan,
  };
}

function handlePublicSlots_(payload) {
  var dateStr = String(payload.tanggal || '').trim();
  if (!isValidDateIso_(dateStr)) return { bookedSlots: [] };
  var rows = readTable_('kunjungan');
  var booked = [];
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].tanggal === dateStr && rows[i].status !== 'Batal') {
      booked.push(rows[i].jam);
    }
  }
  return { bookedSlots: booked };
}

function handlePublicBook_(payload) {
  var tanggal = String(payload.tanggal || '').trim();
  var jam = String(payload.jam || '').trim();
  var layananId = String(payload.layanan_id || '').trim();
  var namaBayi = String(payload.nama_bayi || '').trim();
  var namaOrtu = String(payload.nama_ortu || '').trim();
  var noHp = normalizePhone_(payload.no_hp);

  if (!isValidDateIso_(tanggal)) {
    throw createError_('Format tanggal kunjungan tidak valid (gunakan YYYY-MM-DD).', 'BAD_REQUEST');
  }
  if (APP.timeSlots.indexOf(jam) === -1) {
    throw createError_('Slot jam yang dipilih tidak tersedia dalam jam operasional.', 'BAD_REQUEST');
  }
  if (!layananId || !namaBayi || !namaOrtu || noHp.length < 9) {
    throw createError_('Lengkapi nama bayi, nama orang tua, layanan, dan nomor WhatsApp aktif (min. 9 digit).', 'BAD_REQUEST');
  }

  var tglLahir = String(payload.tgl_lahir || '').trim();
  if (tglLahir && !isValidDateIso_(tglLahir)) {
    throw createError_('Format tanggal lahir bayi tidak valid.', 'BAD_REQUEST');
  }

  // Cek ketersediaan slot di dalam lock
  var visits = readTable_('kunjungan');
  for (var i = 0; i < visits.length; i++) {
    if (visits[i].tanggal === tanggal && visits[i].jam === jam && visits[i].status !== 'Batal') {
      throw createError_('Slot jam ' + jam + ' pada ' + tanggal + ' baru saja terisi. Silakan pilih jam lain.', 'CONFLICT');
    }
  }

  // Pastikan layanan ada dan aktif
  var layananList = readTable_('layanan');
  var layanan = null;
  for (var j = 0; j < layananList.length; j++) {
    if (layananList[j].id === layananId && layananList[j].aktif) {
      layanan = layananList[j];
      break;
    }
  }
  if (!layanan) throw createError_('Paket layanan tidak ditemukan atau sedang nonaktif.', 'NOT_FOUND');

  // Cari atau buat master Pasien
  var pasienList = readTable_('pasien');
  var pasien = null;
  for (var k = 0; k < pasienList.length; k++) {
    if (normalizePhone_(pasienList[k].no_hp) === noHp &&
        pasienList[k].nama_bayi.toLowerCase() === namaBayi.toLowerCase()) {
      pasien = pasienList[k];
      break;
    }
  }

  var now = nowIso_();
  var dateCompact = tanggal.replace(/-/g, '');
  if (!pasien) {
    pasien = {
      id: nextSeqId_('PSN-' + dateCompact, pasienList),
      nama_bayi: namaBayi,
      tgl_lahir: tglLahir,
      jenis_kelamin: String(payload.jenis_kelamin || '-').trim(),
      nama_ortu: namaOrtu,
      hubungan: String(payload.hubungan || 'Ibu').trim(),
      no_hp: noHp,
      alamat: String(payload.alamat || '-').trim() || '-',
      alergi: String(payload.alergi || '-').trim() || '-',
      catatan: String(payload.catatan || '').trim(),
      dibuat: now,
    };
    appendObject_('pasien', pasien);
  }

  var kunjungan = {
    id: nextSeqId_('KNJ-' + dateCompact, visits),
    pasien_id: pasien.id,
    tanggal: tanggal,
    jam: jam,
    durasi_menit: Number(layanan.durasi_menit || 30),
    layanan_id: layanan.id,
    terapis: '',
    status: 'Baru',
    keluhan: String(payload.keluhan || '').trim(),
    subjektif: String(payload.keluhan || '').trim(),
    bb: '',
    tb: '',
    lk: '',
    suhu: '',
    objektif: '',
    assessment: '',
    plan: '',
    catatan_treatment: '',
    kontrol_berikut: '',
    consent: '',
    consent_oleh: '',
    consent_pada: '',
    icd10: '',
    harga: Number(layanan.harga || 0),
    diskon: 0,
    total: Number(layanan.harga || 0),
    status_bayar: 'Belum Bayar',
    metode_bayar: '-',
    dibayar_pada: '',
    dibuat: now,
    diubah: now,
  };
  appendObject_('kunjungan', kunjungan);

  return {
    kunjungan: kunjungan,
    pasien: pasien,
    layanan: layanan,
    adminWa: APP.adminWa,
  };
}

function handleLogin_(payload) {
  var cache = CacheService.getScriptCache();
  var failKey = 'login_fail_count';
  var failCount = Number(cache.get(failKey) || 0);
  if (failCount >= APP.maxLoginFailures) {
    throw createError_('Terlalu banyak percobaan PIN gagal. Silakan tunggu 5 menit sebelum mencoba lagi.', 'RATE_LIMITED');
  }

  var pin = String(payload.pin || '').trim();
  if (!pin) throw createError_('PIN wajib diisi.', 'BAD_REQUEST');

  var users = readTable_('pengguna');
  for (var i = 0; i < users.length; i++) {
    var u = users[i];
    if (!u.aktif) continue;
    if (constantTimeEquals_(hashPin_(pin, u.salt), u.pin_hash)) {
      cache.remove(failKey);
      return createSession_(u);
    }
  }

  cache.put(failKey, String(failCount + 1), APP.loginLockSeconds);
  throw createError_('PIN tidak valid atau akun nonaktif.', 'UNAUTHORIZED');
}

function handleLogout_(token) {
  CacheService.getScriptCache().remove('sess_' + String(token));
  return { loggedOut: true };
}

// =========================================================================
// HANDLERS: OPERASIONAL (ADMIN & PETUGAS — TERPROTEKSI TOKEN)
// =========================================================================

function handleOpsBootstrap_(session) {
  var res = {
    user: { id: session.id, nama: session.nama, peran: session.peran },
    pasien: stripMeta_(readTable_('pasien')).reverse(),
    layanan: stripMeta_(readTable_('layanan')),
    kunjungan: stripMeta_(readTable_('kunjungan')).reverse(),
    stok: stripMeta_(readTable_('stok')),
    mutasi: stripMeta_(readTable_('mutasi')).reverse().slice(0, 60),
    keuangan: [],
    pengguna: [],
    config: readProfil_(),
  };
  if (isAdminRole_(session.peran)) {
    res.keuangan = stripMeta_(readTable_('keuangan')).reverse();
    res.pengguna = stripMeta_(readTable_('pengguna')).map(function(u) {
      return { id: u.id, nama: u.nama, peran: u.peran, aktif: u.aktif, dibuat: u.dibuat };
    });
  }
  return res;
}

function handlePasienSave_(payload) {
  var item = payload.data || {};
  var namaBayi = String(item.nama_bayi || '').trim();
  var namaOrtu = String(item.nama_ortu || '').trim();
  var noHp = normalizePhone_(item.no_hp);
  var tglLahir = String(item.tgl_lahir || '').trim();

  if (!namaBayi || !namaOrtu) {
    throw createError_('Nama bayi dan nama orang tua wajib diisi.', 'BAD_REQUEST');
  }
  if (noHp && noHp.length < 9) {
    throw createError_('Nomor HP / WhatsApp minimal 9 digit.', 'BAD_REQUEST');
  }
  if (tglLahir && !isValidDateIso_(tglLahir)) {
    throw createError_('Format tanggal lahir tidak valid.', 'BAD_REQUEST');
  }

  var cleanFields = {
    nama_bayi: namaBayi,
    tgl_lahir: tglLahir,
    jenis_kelamin: String(item.jenis_kelamin || '-').trim(),
    nama_ortu: namaOrtu,
    hubungan: String(item.hubungan || 'Ibu').trim(),
    no_hp: noHp,
    alamat: String(item.alamat || '-').trim() || '-',
    alergi: String(item.alergi || '-').trim() || '-',
    catatan: String(item.catatan || '').trim(),
  };

  if (item.id) {
    return updateRowById_('pasien', item.id, cleanFields);
  }

  var list = readTable_('pasien');
  var newObj = Object.assign({}, cleanFields, {
    id: nextSeqId_('PSN-' + todayIso_().replace(/-/g, ''), list),
    dibuat: nowIso_(),
  });
  return appendObject_('pasien', newObj);
}

/* Hapus pasien + (opsional) seluruh riwayat kunjungan & nota terkait.
   payload.konfirmasi harus sama dengan ID pasien supaya klien tidak salah hapus. */
function handlePasienDelete_(payload) {
  var id = String(payload.id || '').trim();
  if (!id) throw createError_('ID pasien wajib diisi.', 'BAD_REQUEST');
  if (String(payload.konfirmasi || '').trim() !== id) {
    throw createError_('Konfirmasi hapus tidak cocok. Kirim ulang ID pasien pada kolom konfirmasi.', 'BAD_REQUEST');
  }
  if (!readTable_('pasien').some(function(p) { return String(p.id) === id; })) {
    throw createError_('Pasien tidak ditemukan.', 'NOT_FOUND');
  }

  var visits = readTable_('kunjungan').filter(function(k) { return String(k.pasien_id) === id; });
  if (visits.length && !payload.hapus_kunjungan) {
    throw createError_('Pasien masih punya ' + visits.length + ' kunjungan. Setujui hapus riwayat untuk melanjutkan.', 'CONFLICT');
  }

  var visitIds = visits.map(function(k) { return String(k.id); });
  var nota = readTable_('keuangan').filter(function(t) {
    return visitIds.indexOf(String(t.referensi_id)) !== -1;
  });
  nota.forEach(function(t) { deleteRowById_('keuangan', t.id); });
  visits.forEach(function(k) { deleteRowById_('kunjungan', k.id); });
  deleteRowById_('pasien', id);

  return { deleted: true, kunjungan: visits.length, nota: nota.length };
}

function handleKunjunganSave_(payload, session) {
  var item = payload.data || {};
  var now = nowIso_();

  if (item.id) {
    var statusVal = String(item.status || 'Screening TTV').trim();
    if (APP.validVisitStatuses.indexOf(statusVal) === -1) {
      throw createError_('Status kunjungan tidak valid.', 'BAD_REQUEST');
    }
    return updateRowById_('kunjungan', item.id, {
      terapis: String(item.terapis || session.nama).trim(),
      status: statusVal,
      keluhan: String(item.keluhan || '').trim(),
      subjektif: String(item.subjektif || '').trim(),
      bb: String(item.bb || '').trim(),
      tb: String(item.tb || '').trim(),
      lk: String(item.lk || '').trim(),
      suhu: String(item.suhu || '').trim(),
      objektif: String(item.objektif || '').trim(),
      assessment: String(item.assessment || '').trim(),
      plan: String(item.plan || '').trim(),
      catatan_treatment: String(item.catatan_treatment || '').trim(),
      kontrol_berikut: String(item.kontrol_berikut || '').trim(),
      consent: String(item.consent || '').trim(),
      consent_oleh: String(item.consent_oleh || '').trim(),
      consent_pada: String(item.consent_pada || '').trim(),
      icd10: String(item.icd10 || '').trim(),
      diubah: now,
    });
  }

  // Pendaftaran walk-in dari dashboard staf
  var pasienId = String(item.pasien_id || '').trim();
  var pasienList = readTable_('pasien');
  var pasienExists = pasienList.some(function(p) { return p.id === pasienId; });
  if (!pasienExists) throw createError_('Pasien tidak ditemukan. Tambahkan data pasien terlebih dahulu.', 'NOT_FOUND');

  var layananList = readTable_('layanan');
  var layanan = layananList.filter(function(l) { return l.id === item.layanan_id && l.aktif; })[0];
  if (!layanan) throw createError_('Layanan tidak valid atau sedang nonaktif.', 'NOT_FOUND');

  var tanggal = String(item.tanggal || todayIso_()).trim();
  var jam = String(item.jam || '09:00').trim();
  if (!isValidDateIso_(tanggal)) throw createError_('Format tanggal kunjungan tidak valid.', 'BAD_REQUEST');

  var visits = readTable_('kunjungan');
  for (var i = 0; i < visits.length; i++) {
    if (visits[i].tanggal === tanggal && visits[i].jam === jam && visits[i].status !== 'Batal') {
      throw createError_('Slot ' + tanggal + ' jam ' + jam + ' sudah terisi kunjungan lain.', 'CONFLICT');
    }
  }

  var newVisit = {
    id: nextSeqId_('KNJ-' + tanggal.replace(/-/g, ''), visits),
    pasien_id: pasienId,
    tanggal: tanggal,
    jam: jam,
    durasi_menit: Number(layanan.durasi_menit || 30),
    layanan_id: layanan.id,
    terapis: String(item.terapis || session.nama).trim(),
    status: 'Terkonfirmasi',
    keluhan: String(item.keluhan || '').trim(),
    subjektif: '',
    bb: '',
    tb: '',
    lk: '',
    suhu: '',
    objektif: '',
    assessment: '',
    plan: '',
    catatan_treatment: '',
    kontrol_berikut: '',
    consent: '',
    consent_oleh: '',
    consent_pada: '',
    icd10: '',
    harga: Number(layanan.harga || 0),
    diskon: 0,
    total: Number(layanan.harga || 0),
    status_bayar: 'Belum Bayar',
    metode_bayar: '-',
    dibayar_pada: '',
    dibuat: now,
    diubah: now,
  };
  return appendObject_('kunjungan', newVisit);
}

function handleKunjunganPay_(payload) {
  var item = payload.data || {};
  var visitId = String(item.id || '').trim();
  var visits = readTable_('kunjungan');
  var existing = visits.filter(function(v) { return v.id === visitId; })[0];
  if (!existing) throw createError_('Data kunjungan tidak ditemukan.', 'NOT_FOUND');
  if (existing.status === 'Batal') {
    throw createError_('Kunjungan berstatus Batal tidak dapat ditandai Lunas.', 'BAD_REQUEST');
  }

  var harga = parseNonNegativeNumber_(item.harga, 'Harga layanan');
  var diskon = parseNonNegativeNumber_(item.diskon || 0, 'Diskon');
  if (diskon > harga) {
    throw createError_('Diskon tidak boleh melebihi harga layanan.', 'BAD_REQUEST');
  }

  var total = harga - diskon;
  var now = nowIso_();
  return updateRowById_('kunjungan', visitId, {
    harga: harga,
    diskon: diskon,
    total: total,
    status_bayar: 'Lunas',
    metode_bayar: String(item.metode_bayar || 'QRIS').trim(),
    dibayar_pada: now,
    status: 'Selesai',
    diubah: now,
  });
}

function handleStokSave_(payload) {
  var item = payload.data || {};
  var nama = String(item.nama || '').trim();
  if (!nama) throw createError_('Nama barang wajib diisi.', 'BAD_REQUEST');

  var minimum = parseNonNegativeNumber_(item.minimum !== undefined ? item.minimum : 5, 'Minimum stok');
  var hargaBeli = parseNonNegativeNumber_(item.harga_beli || 0, 'Harga beli');

  if (item.id) {
    return updateRowById_('stok', item.id, {
      nama: nama,
      kategori: String(item.kategori || 'Perlengkapan').trim(),
      satuan: String(item.satuan || 'pcs').trim(),
      minimum: minimum,
      harga_beli: hargaBeli,
      aktif: item.aktif !== false,
    });
  }

  var jumlah = parseNonNegativeNumber_(item.jumlah || 0, 'Stok awal');
  var list = readTable_('stok');
  var newObj = {
    id: nextSeqId_('STK', list),
    nama: nama,
    kategori: String(item.kategori || 'Perlengkapan').trim(),
    satuan: String(item.satuan || 'pcs').trim(),
    jumlah: jumlah,
    minimum: minimum,
    harga_beli: hargaBeli,
    aktif: true,
  };
  return appendObject_('stok', newObj);
}

function handleStokMutate_(payload, session) {
  var item = payload.data || {};
  var rows = readTable_('stok');
  var target = null;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].id === item.stok_id) {
      target = rows[i];
      break;
    }
  }
  if (!target) throw createError_('Item stok tidak ditemukan.', 'NOT_FOUND');

  var tipe = String(item.tipe || '').toLowerCase().trim();
  if (APP.validStockTypes.indexOf(tipe) === -1) {
    throw createError_('Tipe mutasi stok harus "masuk" atau "keluar".', 'BAD_REQUEST');
  }

  var qty = parsePositiveNumber_(item.jumlah, 'Jumlah mutasi');
  var newQty = tipe === 'masuk' ? target.jumlah + qty : target.jumlah - qty;
  if (newQty < 0) {
    throw createError_('Stok tidak mencukupi (tersisa ' + target.jumlah + ' ' + target.satuan + ').', 'BAD_REQUEST');
  }

  var biayaBelanja = parseNonNegativeNumber_(item.biaya_belanja || 0, 'Biaya belanja');
  var updatedStok = updateRowById_('stok', target.id, { jumlah: newQty });
  var now = nowIso_();
  var mutasiObj = {
    id: generateId_('MUT'),
    tanggal: todayIso_(),
    stok_id: target.id,
    tipe: tipe,
    jumlah: qty,
    keterangan: String(item.keterangan || '').trim(),
    kunjungan_id: String(item.kunjungan_id || '').trim(),
    oleh: session.nama,
    dibuat: now,
  };
  appendObject_('mutasi', mutasiObj);

  // Opsional: catat biaya belanja restok ke sheet Keuangan (khusus Admin)
  if (tipe === 'masuk' && biayaBelanja > 0 && isAdminRole_(session.peran)) {
    appendObject_('keuangan', {
      id: generateId_('TRX'),
      tanggal: todayIso_(),
      tipe: 'Pengeluaran',
      kategori: 'Belanja Stok',
      keterangan: 'Restok ' + qty + ' ' + target.satuan + ' ' + target.nama + (mutasiObj.keterangan ? ' (' + mutasiObj.keterangan + ')' : ''),
      metode: String(item.metode_bayar || 'Tunai').trim(),
      jumlah: biayaBelanja,
      referensi_id: mutasiObj.id,
      oleh: session.nama,
      dibuat: now,
    });
  }

  return { stok: updatedStok, mutasi: mutasiObj };
}

function handleLayananSave_(payload) {
  var item = payload.data || {};
  var nama = String(item.nama || '').trim();
  if (!nama) throw createError_('Nama layanan wajib diisi.', 'BAD_REQUEST');
  var kategori = String(item.kategori || 'Babycare Lainnya').trim();
  var durasi = parsePositiveNumber_(item.durasi_menit || 30, 'Durasi menit');
  var hargaNormal = parseNonNegativeNumber_(item.harga_normal || 0, 'Harga normal');
  var harga = parseNonNegativeNumber_(item.harga || 0, 'Harga layanan');
  var keterangan = String(item.keterangan || '').trim();

  if (item.id) {
    return updateRowById_('layanan', item.id, {
      nama: nama,
      kategori: kategori,
      durasi_menit: durasi,
      harga_normal: hargaNormal,
      harga: harga,
      keterangan: keterangan,
      aktif: item.aktif !== false,
    });
  }

  var list = readTable_('layanan');
  var newObj = {
    id: nextSeqId_('LAY', list),
    nama: nama,
    kategori: kategori,
    durasi_menit: durasi,
    harga_normal: hargaNormal,
    harga: harga,
    keterangan: keterangan,
    aktif: true,
  };
  return appendObject_('layanan', newObj);
}

function handleLayananToggle_(payload) {
  if (!payload.id) throw createError_('ID layanan wajib diisi.', 'BAD_REQUEST');
  return updateRowById_('layanan', payload.id, { aktif: Boolean(payload.aktif) });
}

function handleKeuanganSave_(payload, session) {
  var item = payload.data || {};
  var tanggal = String(item.tanggal || todayIso_()).trim();
  var tipe = String(item.tipe || 'Pengeluaran').trim();
  var keterangan = String(item.keterangan || '').trim();

  if (!isValidDateIso_(tanggal)) throw createError_('Format tanggal transaksi tidak valid.', 'BAD_REQUEST');
  if (APP.validCashTypes.indexOf(tipe) === -1) {
    throw createError_('Tipe transaksi harus Pemasukan atau Pengeluaran.', 'BAD_REQUEST');
  }
  if (!keterangan) throw createError_('Keterangan transaksi wajib diisi.', 'BAD_REQUEST');

  var jumlah = parsePositiveNumber_(item.jumlah, 'Nominal transaksi');
  var newTrx = {
    id: generateId_('TRX'),
    tanggal: tanggal,
    tipe: tipe,
    kategori: String(item.kategori || 'Operasional').trim(),
    keterangan: keterangan,
    metode: String(item.metode || 'Tunai').trim(),
    jumlah: jumlah,
    referensi_id: String(item.referensi_id || '').trim(),
    oleh: session.nama,
    dibuat: nowIso_(),
  };
  return appendObject_('keuangan', newTrx);
}

function handleKeuanganDelete_(payload) {
  var deleted = deleteRowById_('keuangan', payload.id);
  if (!deleted) throw createError_('Transaksi tidak ditemukan.', 'NOT_FOUND');
  return { deleted: true };
}

function handlePenggunaSave_(payload, session) {
  var item = payload.data || {};
  var nama = String(item.nama || '').trim();
  var peran = isAdminRole_(item.peran) ? 'admin' : 'petugas';
  var pin = String(item.pin || '').trim();
  var aktif = item.aktif !== false;
  var now = nowIso_();

  if (!nama) throw createError_('Nama staf wajib diisi.', 'BAD_REQUEST');
  if (pin && pin.length < 4) throw createError_('PIN minimal 4 karakter.', 'BAD_REQUEST');

  var users = readTable_('pengguna');

  // Cegah PIN ganda antar akun aktif agar login selalu deterministik
  if (pin) {
    for (var i = 0; i < users.length; i++) {
      if (users[i].aktif && String(users[i].id) !== String(item.id || '')) {
        if (constantTimeEquals_(hashPin_(pin, users[i].salt), users[i].pin_hash)) {
          throw createError_('PIN tersebut sudah digunakan oleh akun aktif lain. Pilih PIN berbeda.', 'CONFLICT');
        }
      }
    }
  }

  if (item.id) {
    var existing = users.filter(function(u) { return String(u.id) === String(item.id); })[0];
    if (!existing) throw createError_('Akun pengguna tidak ditemukan.', 'NOT_FOUND');

    // Cegah lockout: tidak boleh menonaktifkan atau menurunkan peran Admin terakhir yang aktif
    var wasActiveAdmin = existing.aktif && isAdminRole_(existing.peran);
    var willBeActiveAdmin = aktif && isAdminRole_(peran);
    if (wasActiveAdmin && !willBeActiveAdmin) {
      var otherAdmins = users.filter(function(u) {
        return u.aktif && isAdminRole_(u.peran) && String(u.id) !== String(existing.id);
      });
      if (otherAdmins.length === 0) {
        throw createError_('Tidak dapat menonaktifkan atau mengubah peran Admin terakhir yang aktif.', 'BAD_REQUEST');
      }
    }

    var patch = { nama: nama, peran: peran, aktif: aktif };
    if (pin) {
      var newSalt = generateSalt_();
      patch.salt = newSalt;
      patch.pin_hash = hashPin_(pin, newSalt);
    }
    var updated = updateRowById_('pengguna', item.id, patch);

    // Hanguskan sesi lama akun jika PIN berubah, status nonaktif, atau peran berubah
    if (pin || !aktif || existing.peran !== peran) {
      if (String(item.id) !== String(session.id) || !aktif) {
        revokeUserSessions_(item.id);
      }
    }
    return { id: updated.id, nama: updated.nama, peran: updated.peran, aktif: updated.aktif, dibuat: updated.dibuat };
  }

  if (pin.length < 4) throw createError_('PIN login (min. 4 digit) wajib diisi untuk akun baru.', 'BAD_REQUEST');
  var salt = generateSalt_();
  var newUser = {
    id: nextSeqId_('USR', users),
    nama: nama,
    peran: peran,
    pin_hash: hashPin_(pin, salt),
    salt: salt,
    aktif: true,
    dibuat: now,
  };
  appendObject_('pengguna', newUser);
  return { id: newUser.id, nama: newUser.nama, peran: newUser.peran, aktif: newUser.aktif, dibuat: newUser.dibuat };
}