/**
 * Baby Spa Ledger
 * Backend Google Apps Script. Google Sheets is the database.
 *
 * The client talks to a single dispatcher, rpc(action, payload).
 * Every response is JSON: { ok: true, data } or { ok: false, error, code }.
 */

var APP = {
  version: '1.0.0',
  tz: 'Asia/Jakarta',
  sessionSeconds: 21600,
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
      headers: ['id', 'nama', 'durasi_menit', 'harga', 'aktif'],
    },
    kunjungan: {
      name: 'Kunjungan',
      headers: [
        'id', 'pasien_id', 'tanggal', 'jam', 'durasi_menit', 'layanan_id', 'terapis',
        'status', 'keluhan', 'subjektif', 'bb', 'tb', 'lk', 'suhu', 'objektif',
        'assessment', 'plan', 'catatan_treatment', 'harga', 'diskon', 'total',
        'status_bayar', 'metode_bayar', 'dibayar_pada', 'dibuat', 'diubah',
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
    pemakaian: {
      name: 'Pemakaian',
      headers: ['id', 'kunjungan_id', 'stok_id', 'jumlah'],
    },
    pengaturan: {
      name: 'Pengaturan',
      headers: ['kunci', 'nilai'],
    },
  },
};

var DEFAULT_SERVICES = [
  ['Baby Spa', 60, 100000],
  ['Baby Massage', 30, 75000],
  ['Bunda Pre Natal Massage', 60, 150000],
  ['Bunda Post Natal Massage', 60, 150000],
  ['Pijat Bayi Plus Spa', 75, 135000],
];

/* ------------------------------------------------------------------ */
/* Entry points                                                        */
/* ------------------------------------------------------------------ */

function doGet() {
  ensureSheets_();
  var setupNeeded = readTable_('pengguna').length === 0;
  var template = HtmlService.createTemplateFromFile('Index');
  template.setupNeeded = setupNeeded;
  template.clinicName = getSetting_('nama_klinik') || 'Baby Spa';
  return template
    .evaluate()
    .setTitle('Baby Spa Ledger')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

function rpc(action, payload) {
  payload = payload || {};
  try {
    var data;
    switch (action) {
      case 'setup':
        data = setup_(payload);
        break;
      case 'login':
        data = login_(payload);
        break;
      case 'logout':
        logout_(payload);
        data = { ok: true };
        break;
      case 'snapshot':
        data = snapshot_(requireUser_(payload.token), payload);
        break;
      case 'savePatient':
        data = savePatient_(requireUser_(payload.token), payload.patient);
        break;
      case 'saveBooking':
        data = saveBooking_(requireUser_(payload.token), payload.booking);
        break;
      case 'setBookingStatus':
        data = setBookingStatus_(requireUser_(payload.token), payload);
        break;
      case 'saveSoap':
        data = saveSoap_(requireUser_(payload.token), payload);
        break;
      case 'recordPayment':
        data = recordPayment_(requireUser_(payload.token), payload);
        break;
      case 'saveService':
        data = saveService_(requireUser_(payload.token), payload.service);
        break;
      case 'saveStockItem':
        data = saveStockItem_(requireUser_(payload.token), payload.item);
        break;
      case 'adjustStock':
        data = adjustStock_(requireUser_(payload.token), payload);
        break;
      case 'saveStaff':
        data = saveStaff_(requireUser_(payload.token), payload.staff);
        break;
      case 'changePin':
        data = changePin_(requireUser_(payload.token), payload);
        break;
      case 'saveClinic':
        data = saveClinic_(requireUser_(payload.token), payload.clinic);
        break;
      default:
        throw new ApiError('Aksi tidak dikenal.', 404);
    }
    return json_({ ok: true, data: data });
  } catch (err) {
    return json_({
      ok: false,
      error: err instanceof ApiError ? err.message : 'Terjadi kesalahan di server.',
      code: err instanceof ApiError ? err.code : 500,
    });
  }
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

function setup_(payload) {
  withLock_(function () {
    if (readTable_('pengguna').length > 0) {
      throw new ApiError('Aplikasi sudah disiapkan. Masuk dengan PIN Anda.', 409);
    }
    var clinic = str_(payload.clinic, 80) || 'Baby Spa';
    var ownerName = str_(payload.ownerName, 60);
    var ownerPin = pin_(payload.ownerPin);
    var adminPin = pin_(payload.adminPin);
    if (!ownerName) throw new ApiError('Nama pemilik wajib diisi.');
    if (ownerPin === adminPin) throw new ApiError('PIN pemilik dan PIN admin harus berbeda.');
    var ownerSalt = salt_();
    appendObject_('pengguna', {
      id: id_(),
      nama: ownerName,
      peran: 'owner',
      pin_hash: hashPin_(ownerPin, ownerSalt),
      salt: ownerSalt,
      aktif: '1',
      dibuat: now_(),
    });
    var adminSalt = salt_();
    appendObject_('pengguna', {
      id: id_(),
      nama: 'Admin',
      peran: 'admin',
      pin_hash: hashPin_(adminPin, adminSalt),
      salt: adminSalt,
      aktif: '1',
      dibuat: now_(),
    });
    DEFAULT_SERVICES.forEach(function (s) {
      appendObject_('layanan', {
        id: id_(),
        nama: s[0],
        durasi_menit: String(s[1]),
        harga: String(s[2]),
        aktif: '1',
      });
    });
    setSetting_('nama_klinik', clinic);
    setSetting_('alamat', str_(payload.address, 160));
    setSetting_('telepon', str_(payload.phone, 30));
    setSetting_('jam_buka', '08:00');
    setSetting_('jam_tutup', '18:00');
  });
  return login_({ pin: payload.ownerPin });
}

function login_(payload) {
  var pin = pin_(payload.pin);
  guardLogin_();
  var users = readTable_('pengguna').filter(function (u) {
    return String(u.aktif) === '1';
  });
  var match = null;
  for (var i = 0; i < users.length; i++) {
    if (hashPin_(pin, users[i].salt) === String(users[i].pin_hash)) {
      match = users[i];
      break;
    }
  }
  if (!match) {
    noteLoginFailure_();
    throw new ApiError('PIN tidak cocok. Coba lagi.', 401);
  }
  resetLoginFailures_();
  var token = createSession_(match);
  return {
    token: token,
    user: { id: match.id, nama: match.nama, peran: match.peran },
  };
}

function logout_(payload) {
  if (payload && payload.token) {
    CacheService.getScriptCache().remove('s:' + payload.token);
  }
}

function createSession_(user) {
  var token = Utilities.getUuid().replace(/-/g, '');
  var session = {
    id: user.id,
    nama: user.nama,
    peran: user.peran,
    exp: Date.now() + APP.sessionSeconds * 1000,
  };
  CacheService.getScriptCache().put('s:' + token, JSON.stringify(session), APP.sessionSeconds);
  return token;
}

function requireUser_(token) {
  if (!token) throw new ApiError('Sesi tidak ditemukan. Masuk lagi.', 401);
  var raw = CacheService.getScriptCache().get('s:' + String(token));
  if (!raw) throw new ApiError('Sesi berakhir. Masuk lagi.', 401);
  var session = JSON.parse(raw);
  if (!session.exp || session.exp < Date.now()) {
    CacheService.getScriptCache().remove('s:' + String(token));
    throw new ApiError('Sesi berakhir. Masuk lagi.', 401);
  }
  return session;
}

function requireOwner_(user) {
  if (user.peran !== 'owner') throw new ApiError('Hanya pemilik yang dapat melakukan ini.', 403);
}

function guardLogin_() {
  var cache = CacheService.getScriptCache();
  var raw = cache.get('login_fail');
  if (raw) {
    var state = JSON.parse(raw);
    if (state.count >= 8 && Date.now() < state.until) {
      var minutes = Math.ceil((state.until - Date.now()) / 60000);
      throw new ApiError('Terlalu banyak percobaan. Coba lagi dalam ' + minutes + ' menit.', 429);
    }
  }
}

function noteLoginFailure_() {
  var cache = CacheService.getScriptCache();
  var raw = cache.get('login_fail');
  var state = raw ? JSON.parse(raw) : { count: 0, until: 0 };
  if (Date.now() > state.until) state.count = 0;
  state.count += 1;
  state.until = Date.now() + 5 * 60000;
  cache.put('login_fail', JSON.stringify(state), 600);
}

function resetLoginFailures_() {
  CacheService.getScriptCache().remove('login_fail');
}

/* ------------------------------------------------------------------ */
/* Data reads                                                          */
/* ------------------------------------------------------------------ */

function snapshot_(user, payload) {
  var from = date_(payload.from) || today_();
  var to = date_(payload.to) || from;
  var patients = readTable_('pasien');
  var services = readTable_('layanan');
  var stock = readTable_('stok');
  var visits = readTable_('kunjungan').filter(function (v) {
    return String(v.tanggal) >= from && String(v.tanggal) <= to;
  });
  var usage = readTable_('pemakaian');
  var data = {
    today: today_(),
    clinic: clinic_(),
    patients: patients.map(mapPatient_),
    services: services.map(mapService_),
    stock: stock.map(mapStock_),
    visits: visits.map(function (v) {
      return mapVisit_(v, usage);
    }),
    stats: stats_(from, to, visits, stock),
    user: { id: user.id, nama: user.nama, peran: user.peran },
  };
  if (user.peran === 'owner') {
    data.staff = readTable_('pengguna').map(function (u) {
      return { id: u.id, nama: u.nama, peran: u.peran, aktif: String(u.aktif) === '1' };
    });
    data.stockValue = stock.reduce(function (sum, s) {
      return sum + Number(s.jumlah || 0) * Number(s.harga_beli || 0);
    }, 0);
  }
  return data;
}

function mapPatient_(p) {
  return {
    id: p.id,
    nama: p.nama_bayi,
    lahir: p.tgl_lahir,
    jk: p.jenis_kelamin,
    ortu: p.nama_ortu,
    hubungan: p.hubungan,
    hp: p.no_hp,
    alamat: p.alamat,
    alergi: p.alergi,
    catatan: p.catatan,
  };
}

function mapService_(s) {
  return {
    id: s.id,
    nama: s.nama,
    durasi: Number(s.durasi_menit || 0),
    harga: Number(s.harga || 0),
    aktif: String(s.aktif) === '1',
  };
}

function mapStock_(s) {
  return {
    id: s.id,
    nama: s.nama,
    kategori: s.kategori,
    satuan: s.satuan,
    jumlah: Number(s.jumlah || 0),
    minimum: Number(s.minimum || 0),
    hargaBeli: Number(s.harga_beli || 0),
    aktif: String(s.aktif) === '1',
  };
}

function mapVisit_(v, usage) {
  var lines = usage
    .filter(function (u) {
      return String(u.kunjungan_id) === String(v.id);
    })
    .map(function (u) {
      return { stokId: u.stok_id, jumlah: Number(u.jumlah || 0) };
    });
  return {
    id: v.id,
    pasienId: v.pasien_id,
    tanggal: v.tanggal,
    jam: v.jam,
    durasi: Number(v.durasi_menit || 0),
    layananId: v.layanan_id,
    terapis: v.terapis,
    status: v.status || 'booking',
    keluhan: v.keluhan || '',
    subjektif: v.subjektif || '',
    bb: v.bb === '' ? null : Number(v.bb),
    tb: v.tb === '' ? null : Number(v.tb),
    lk: v.lk === '' ? null : Number(v.lk),
    suhu: v.suhu === '' ? null : Number(v.suhu),
    objektif: v.objektif || '',
    assessment: v.assessment || '',
    plan: v.plan || '',
    treatment: v.catatan_treatment || '',
    harga: Number(v.harga || 0),
    diskon: Number(v.diskon || 0),
    total: Number(v.total || 0),
    bayar: v.status_bayar || 'belum',
    metode: v.metode_bayar || '',
    dibayar: v.dibayar_pada || '',
    pemakaian: lines,
    dibuat: v.dibuat,
  };
}

function stats_(from, to, visits, stock) {
  var done = visits.filter(function (v) {
    return v.status === 'selesai';
  });
  var paid = done.filter(function (v) {
    return v.status_bayar === 'lunas';
  });
  var revenue = paid.reduce(function (s, v) {
    return s + Number(v.total || 0);
  }, 0);
  var outstanding = done
    .filter(function (v) {
      return v.status_bayar !== 'lunas';
    })
    .reduce(function (s, v) {
      return s + Number(v.total || 0);
    }, 0);
  var low = stock.filter(function (s) {
    var min = Number(s.minimum || 0);
    return min > 0 && Number(s.jumlah || 0) <= min;
  });
  return {
    visits: visits.length,
    done: done.length,
    paid: paid.length,
    revenue: revenue,
    outstanding: outstanding,
    lowStock: low.map(function (s) {
      return { id: s.id, nama: s.nama, jumlah: Number(s.jumlah || 0), satuan: s.satuan };
    }),
    from: from,
    to: to,
  };
}

/* ------------------------------------------------------------------ */
/* Patients                                                            */
/* ------------------------------------------------------------------ */

function savePatient_(user, patient) {
  if (!patient) throw new ApiError('Data pasien kosong.');
  var nama = str_(patient.nama, 80);
  var lahir = date_(patient.lahir);
  var ortu = str_(patient.ortu, 80);
  if (!nama) throw new ApiError('Nama bayi wajib diisi.');
  if (!lahir) throw new ApiError('Tanggal lahir wajib diisi dengan format YYYY-MM-DD.');
  if (!ortu) throw new ApiError('Nama orang tua wajib diisi.');
  var hp = digits_(patient.hp, 20);
  var fields = {
    nama_bayi: nama,
    tgl_lahir: lahir,
    jenis_kelamin: patient.jk === 'L' ? 'L' : 'P',
    nama_ortu: ortu,
    hubungan: str_(patient.hubungan, 30) || 'Ibu',
    no_hp: hp,
    alamat: str_(patient.alamat, 200),
    alergi: str_(patient.alergi, 200),
    catatan: str_(patient.catatan, 400),
  };
  var id = patient.id ? String(patient.id) : '';
  withLock_(function () {
    if (id) {
      if (!findById_('pasien', id)) throw new ApiError('Pasien tidak ditemukan.', 404);
      updateObject_('pasien', id, fields);
    } else {
      id = id_();
      fields.id = id;
      fields.dibuat = now_();
      appendObject_('pasien', fields);
    }
  });
  return { id: id };
}

/* ------------------------------------------------------------------ */
/* Bookings and visits                                                 */
/* ------------------------------------------------------------------ */

function saveBooking_(user, booking) {
  if (!booking) throw new ApiError('Data booking kosong.');
  var tanggal = date_(booking.tanggal);
  var jam = time_(booking.jam);
  var pasienId = String(booking.pasienId || '');
  var layananId = String(booking.layananId || '');
  if (!tanggal) throw new ApiError('Tanggal booking wajib diisi.');
  if (!jam) throw new ApiError('Jam booking wajib diisi.');
  if (!findById_('pasien', pasienId)) throw new ApiError('Pilih pasien lebih dulu.');
  var service = findById_('layanan', layananId);
  if (!service) throw new ApiError('Pilih layanan lebih dulu.');
  var durasi = Number(booking.durasi || service.durasi_menit || 60);
  if (!isFinite(durasi) || durasi < 15 || durasi > 240) {
    throw new ApiError('Durasi harus antara 15 dan 240 menit.');
  }
  var terapis = str_(booking.terapis, 60) || 'Bidan';
  var harga = Math.max(0, int_(booking.harga, Number(service.harga || 0)));
  var id = booking.id ? String(booking.id) : '';
  if (id) {
    var existing = findById_('kunjungan', id);
    if (!existing) throw new ApiError('Booking tidak ditemukan.', 404);
    if (existing.status === 'selesai') {
      throw new ApiError('Kunjungan yang sudah selesai tidak dapat diubah jadwalnya.');
    }
  }
  assertNoOverlap_(tanggal, jam, durasi, terapis, id);
  var fields = {
    pasien_id: pasienId,
    tanggal: tanggal,
    jam: jam,
    durasi_menit: String(durasi),
    layanan_id: layananId,
    terapis: terapis,
    keluhan: str_(booking.keluhan, 400),
    harga: String(harga),
    diskon: String(int_(booking.diskon, 0)),
    total: String(harga - int_(booking.diskon, 0)),
    diubah: now_(),
  };
  withLock_(function () {
    if (id) {
      updateObject_('kunjungan', id, fields);
    } else {
      id = id_();
      fields.id = id;
      fields.status = 'booking';
      fields.status_bayar = 'belum';
      fields.dibuat = now_();
      appendObject_('kunjungan', fields);
    }
  });
  return { id: id };
}

function assertNoOverlap_(tanggal, jam, durasi, terapis, exceptId) {
  var start = toMinutes_(jam);
  var end = start + Number(durasi || 0);
  var clash = readTable_('kunjungan').filter(function (v) {
    if (String(v.id) === String(exceptId)) return false;
    if (String(v.tanggal) !== tanggal) return false;
    if (String(v.status) === 'batal') return false;
    if (String(v.terapis) !== terapis) return false;
    var s2 = toMinutes_(v.jam);
    var e2 = s2 + Number(v.durasi_menit || 0);
    return start < e2 && s2 < end;
  });
  if (clash.length) {
    throw new ApiError('Jadwal bertabrakan dengan ' + clash[0].jam + ' (' + terapis + ').');
  }
}

function setBookingStatus_(user, payload) {
  var id = String(payload.id || '');
  var status = String(payload.status || '');
  if (['booking', 'hadir', 'selesai', 'batal'].indexOf(status) < 0) {
    throw new ApiError('Status tidak dikenal.');
  }
  var visit = findById_('kunjungan', id);
  if (!visit) throw new ApiError('Kunjungan tidak ditemukan.', 404);
  if (status === 'selesai' && String(visit.status_bayar) !== 'lunas') {
    throw new ApiError('Catat pembayaran sebelum menandai selesai.');
  }
  withLock_(function () {
    updateObject_('kunjungan', id, { status: status, diubah: now_() });
  });
  return { id: id, status: status };
}

function saveSoap_(user, payload) {
  var id = String(payload.id || '');
  var visit = findById_('kunjungan', id);
  if (!visit) throw new ApiError('Kunjungan tidak ditemukan.', 404);
  if (visit.status === 'batal') throw new ApiError('Kunjungan dibatalkan, catatan tidak dapat diubah.');
  var soap = payload.soap || {};
  var fields = {
    keluhan: soap.keluhan === undefined ? str_(visit.keluhan, 400) : str_(soap.keluhan, 400),
    subjektif: str_(soap.subjektif, 1200),
    bb: numOrEmpty_(soap.bb, 0, 30),
    tb: numOrEmpty_(soap.tb, 0, 150),
    lk: numOrEmpty_(soap.lk, 0, 100),
    suhu: numOrEmpty_(soap.suhu, 30, 45),
    objektif: str_(soap.objektif, 1200),
    assessment: str_(soap.assessment, 1200),
    plan: str_(soap.plan, 1200),
    treatment: str_(soap.treatment, 1200),
    diubah: now_(),
  };
  if (visit.status === 'booking') fields.status = 'hadir';
  var usage = Array.isArray(soap.pemakaian) ? soap.pemakaian : [];
  usage.forEach(function (line) {
    var item = findById_('stok', String(line.stokId || ''));
    if (!item) throw new ApiError('Bahan tidak ditemukan.');
    var qty = int_(line.jumlah, 0);
    if (qty < 0) throw new ApiError('Jumlah bahan tidak boleh negatif.');
  });
  withLock_(function () {
    updateObject_('kunjungan', id, fields);
    reconcileUsage_(id, usage, user);
  });
  return { id: id };
}

function reconcileUsage_(visitId, nextLines, user) {
  var current = readTable_('pemakaian').filter(function (u) {
    return String(u.kunjungan_id) === String(visitId);
  });
  var currentMap = {};
  current.forEach(function (u) {
    currentMap[String(u.stok_id)] = Number(u.jumlah || 0);
  });
  var nextMap = {};
  nextLines.forEach(function (line) {
    var key = String(line.stokId);
    nextMap[key] = (nextMap[key] || 0) + int_(line.jumlah, 0);
  });
  var keys = {};
  Object.keys(currentMap).forEach(function (k) {
    keys[k] = true;
  });
  Object.keys(nextMap).forEach(function (k) {
    keys[k] = true;
  });
  Object.keys(keys).forEach(function (key) {
    var before = currentMap[key] || 0;
    var after = nextMap[key] || 0;
    var delta = after - before;
    if (delta === 0) return;
    var item = findById_('stok', key);
    if (!item) throw new ApiError('Bahan tidak ditemukan.');
    var stockNow = Number(item.jumlah || 0);
    if (delta > 0 && stockNow < delta) {
      throw new ApiError('Stok ' + item.nama + ' tidak cukup. Sisa ' + stockNow + ' ' + item.satuan + '.');
    }
    updateObject_('stok', key, { jumlah: String(stockNow - delta) });
    appendObject_('mutasi', {
      id: id_(),
      tanggal: today_(),
      stok_id: key,
      tipe: delta > 0 ? 'keluar' : 'masuk',
      jumlah: String(Math.abs(delta)),
      keterangan: delta > 0 ? 'Pemakaian treatment' : 'Koreksi pemakaian treatment',
      kunjungan_id: String(visitId),
      oleh: user.nama,
      dibuat: now_(),
    });
  });
  current.forEach(function (u) {
    removeObject_('pemakaian', u.id);
  });
  nextLines.forEach(function (line) {
    var qty = int_(line.jumlah, 0);
    if (qty <= 0) return;
    appendObject_('pemakaian', {
      id: id_(),
      kunjungan_id: String(visitId),
      stok_id: String(line.stokId),
      jumlah: String(qty),
    });
  });
}

function recordPayment_(user, payload) {
  var id = String(payload.id || '');
  var visit = findById_('kunjungan', id);
  if (!visit) throw new ApiError('Kunjungan tidak ditemukan.', 404);
  if (visit.status === 'batal') throw new ApiError('Kunjungan dibatalkan.');
  var diskon = int_(payload.diskon, Number(visit.diskon || 0));
  var harga = Number(visit.harga || 0);
  if (diskon < 0 || diskon > harga) throw new ApiError('Diskon harus antara 0 dan harga layanan.');
  var metode = str_(payload.metode, 30);
  if (!metode) throw new ApiError('Pilih metode pembayaran.');
  withLock_(function () {
    updateObject_('kunjungan', id, {
      diskon: String(diskon),
      total: String(harga - diskon),
      status_bayar: 'lunas',
      metode_bayar: metode,
      dibayar_pada: now_(),
      diubah: now_(),
    });
  });
  return { id: id, total: harga - diskon };
}

/* ------------------------------------------------------------------ */
/* Services and stock                                                  */
/* ------------------------------------------------------------------ */

function saveService_(user, service) {
  requireOwner_(user);
  if (!service) throw new ApiError('Data layanan kosong.');
  var nama = str_(service.nama, 80);
  if (!nama) throw new ApiError('Nama layanan wajib diisi.');
  var fields = {
    nama: nama,
    durasi_menit: String(Math.min(240, Math.max(15, int_(service.durasi, 60)))),
    harga: String(Math.max(0, int_(service.harga, 0))),
    aktif: service.aktif === false ? '0' : '1',
  };
  var id = service.id ? String(service.id) : '';
  withLock_(function () {
    if (id) {
      if (!findById_('layanan', id)) throw new ApiError('Layanan tidak ditemukan.', 404);
      updateObject_('layanan', id, fields);
    } else {
      id = id_();
      fields.id = id;
      appendObject_('layanan', fields);
    }
  });
  return { id: id };
}

function saveStockItem_(user, item) {
  requireOwner_(user);
  if (!item) throw new ApiError('Data bahan kosong.');
  var nama = str_(item.nama, 80);
  if (!nama) throw new ApiError('Nama bahan wajib diisi.');
  var fields = {
    nama: nama,
    kategori: str_(item.kategori, 40) || 'Bahan',
    satuan: str_(item.satuan, 20) || 'pcs',
    jumlah: String(Math.max(0, int_(item.jumlah, 0))),
    minimum: String(Math.max(0, int_(item.minimum, 0))),
    harga_beli: String(Math.max(0, int_(item.hargaBeli, 0))),
    aktif: '1',
  };
  withLock_(function () {
    if (item.id) {
      if (!findById_('stok', String(item.id))) throw new ApiError('Bahan tidak ditemukan.', 404);
      updateObject_('stok', String(item.id), fields);
    } else {
      item.id = id_();
      fields.id = item.id;
      appendObject_('stok', fields);
    }
  });
  return { id: item.id };
}

function adjustStock_(user, payload) {
  var id = String(payload.id || '');
  var item = findById_('stok', id);
  if (!item) throw new ApiError('Bahan tidak ditemukan.', 404);
  var delta = int_(payload.delta, 0);
  if (delta === 0) throw new ApiError('Jumlah penyesuaian tidak boleh nol.');
  var note = str_(payload.note, 200);
  if (!note) throw new ApiError('Tulis alasan penyesuaian.');
  var now = Number(item.jumlah || 0);
  if (now + delta < 0) throw new ApiError('Stok tidak boleh negatif.');
  withLock_(function () {
    updateObject_('stok', id, { jumlah: String(now + delta) });
    appendObject_('mutasi', {
      id: id_(),
      tanggal: today_(),
      stok_id: id,
      tipe: delta > 0 ? 'masuk' : 'keluar',
      jumlah: String(Math.abs(delta)),
      keterangan: note,
      kunjungan_id: '',
      oleh: user.nama,
      dibuat: now_(),
    });
  });
  return { id: id, jumlah: now + delta };
}

/* ------------------------------------------------------------------ */
/* Staff                                                               */
/* ------------------------------------------------------------------ */

function saveStaff_(user, staff) {
  requireOwner_(user);
  if (!staff) throw new ApiError('Data staf kosong.');
  var nama = str_(staff.nama, 60);
  if (!nama) throw new ApiError('Nama staf wajib diisi.');
  var peran = staff.peran === 'owner' ? 'owner' : 'admin';
  var id = staff.id ? String(staff.id) : '';
  if (!id) {
    var pin = pin_(staff.pin);
    var salt = salt_();
    id = id_();
    withLock_(function () {
      appendObject_('pengguna', {
        id: id,
        nama: nama,
        peran: peran,
        pin_hash: hashPin_(pin, salt),
        salt: salt,
        aktif: '1',
        dibuat: now_(),
      });
    });
    return { id: id };
  }
  withLock_(function () {
    var existing = findById_('pengguna', id);
    if (!existing) throw new ApiError('Staf tidak ditemukan.', 404);
    var fields = { nama: nama, peran: peran, aktif: staff.aktif === false ? '0' : '1' };
    if (staff.pin) {
      var newSalt = salt_();
      fields.salt = newSalt;
      fields.pin_hash = hashPin_(pin_(staff.pin), newSalt);
    }
    updateObject_('pengguna', id, fields);
  });
  return { id: id };
}

function saveClinic_(user, clinic) {
  requireOwner_(user);
  if (!clinic) throw new ApiError('Data klinik kosong.');
  var nama = str_(clinic.nama, 80);
  if (!nama) throw new ApiError('Nama klinik wajib diisi.');
  withLock_(function () {
    setSetting_('nama_klinik', nama);
    setSetting_('alamat', str_(clinic.alamat, 160));
    setSetting_('telepon', str_(clinic.telepon, 30));
  });
  return clinic_();
}

/**
 * Pemulihan darurat. Jalankan manual dari editor Apps Script bila pemilik
 * lupa PIN. Tidak dapat dipanggil dari web app.
 */
function resetOwnerPin(newPin) {
  var row = readTable_('pengguna').filter(function (u) {
    return u.peran === 'owner';
  })[0];
  if (!row) throw new Error('Belum ada akun pemilik. Jalankan setup lewat web app.');
  var salt = salt_();
  withLock_(function () {
    updateObject_('pengguna', row.id, {
      salt: salt,
      pin_hash: hashPin_(pin_(newPin), salt),
    });
  });
  return 'PIN pemilik sudah diatur ulang.';
}

function changePin_(user, payload) {
  var current = pin_(payload.current);
  var next = pin_(payload.next);
  var row = findById_('pengguna', String(user.id));
  if (!row) throw new ApiError('Akun tidak ditemukan.', 404);
  if (hashPin_(current, row.salt) !== String(row.pin_hash)) {
    throw new ApiError('PIN lama tidak cocok.');
  }
  var newSalt = salt_();
  withLock_(function () {
    updateObject_('pengguna', String(user.id), {
      salt: newSalt,
      pin_hash: hashPin_(next, newSalt),
    });
  });
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Sheet helpers                                                       */
/* ------------------------------------------------------------------ */

function ApiError(message, code) {
  this.name = 'ApiError';
  this.message = message;
  this.code = code || 400;
}
ApiError.prototype = Object.create(Error.prototype);

function ensureSheets_() {
  Object.keys(APP.sheets).forEach(function (key) {
    var def = APP.sheets[key];
    var ss = spreadsheet_();
    var sh = ss.getSheetByName(def.name);
    if (!sh) {
      sh = ss.insertSheet(def.name);
      sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, sh.getMaxRows(), def.headers.length).setNumberFormat('@');
      return;
    }
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
      sh.setFrozenRows(1);
    }
    var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    if (head.length < def.headers.length) {
      sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers]);
    }
  });
}

function spreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('SPREADSHEET_ID', active.getId());
    return active;
  }
  var created = SpreadsheetApp.create('Baby Spa Ledger');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function sheet_(key) {
  var def = APP.sheets[key];
  var sh = spreadsheet_().getSheetByName(def.name);
  if (!sh) {
    ensureSheets_();
    sh = spreadsheet_().getSheetByName(def.name);
  }
  return sh;
}

function readTable_(key) {
  var sh = sheet_(key);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(1, 1, last, sh.getLastColumn()).getValues();
  var head = values[0].map(String);
  var out = [];
  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === '') continue;
    var obj = {};
    for (var c = 0; c < head.length; c++) {
      obj[head[c]] = values[i][c] instanceof Date ? formatCell_(head[c], values[i][c]) : String(values[i][c]);
    }
    out.push(obj);
  }
  return out;
}

function formatCell_(header, date) {
  if (header === 'jam') return Utilities.formatDate(date, APP.tz, 'HH:mm');
  if (header.indexOf('tanggal') >= 0 || header === 'tgl_lahir') {
    return Utilities.formatDate(date, APP.tz, 'yyyy-MM-dd');
  }
  return Utilities.formatDate(date, APP.tz, 'yyyy-MM-dd HH:mm:ss');
}

function appendObject_(key, obj) {
  var def = APP.sheets[key];
  var sh = sheet_(key);
  var row = def.headers.map(function (h) {
    return obj[h] === undefined || obj[h] === null ? '' : String(obj[h]);
  });
  var target = sh.getRange(sh.getLastRow() + 1, 1, 1, def.headers.length);
  target.setNumberFormat('@');
  target.setValues([row]);
}

function updateObject_(key, id, patch) {
  var def = APP.sheets[key];
  var sh = sheet_(key);
  var last = sh.getLastRow();
  if (last < 2) throw new ApiError('Data tidak ditemukan.', 404);
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  var rowIndex = -1;
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      rowIndex = i + 2;
      break;
    }
  }
  if (rowIndex < 0) throw new ApiError('Data tidak ditemukan.', 404);
  var current = sh.getRange(rowIndex, 1, 1, def.headers.length).getValues()[0];
  var next = def.headers.map(function (h, c) {
    if (patch[h] === undefined) return current[c];
    return patch[h] === null ? '' : String(patch[h]);
  });
  var target = sh.getRange(rowIndex, 1, 1, def.headers.length);
  target.setNumberFormat('@');
  target.setValues([next]);
}

function removeObject_(key, id) {
  var def = APP.sheets[key];
  var sh = sheet_(key);
  var last = sh.getLastRow();
  if (last < 2) return;
  var ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0]) === String(id)) {
      sh.deleteRow(i + 2);
      return;
    }
  }
}

function findById_(key, id) {
  if (!id) return null;
  var rows = readTable_(key);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].id) === String(id)) return rows[i];
  }
  return null;
}

function lastId_(key) {
  var rows = readTable_(key);
  return rows.length ? rows[rows.length - 1].id : '';
}

function getSetting_(kunci) {
  var rows = readTable_('pengaturan');
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].kunci === kunci) return rows[i].nilai;
  }
  return '';
}

function setSetting_(kunci, nilai) {
  var sh = sheet_('pengaturan');
  var last = sh.getLastRow();
  var rows = last >= 2 ? sh.getRange(2, 1, last - 1, 2).getValues() : [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === kunci) {
      sh.getRange(i + 2, 2).setValue(String(nilai));
      return;
    }
  }
  sh.appendRow([kunci, String(nilai)]);
}

function clinic_() {
  return {
    nama: getSetting_('nama_klinik') || 'Baby Spa',
    alamat: getSetting_('alamat') || '',
    telepon: getSetting_('telepon') || '',
    buka: getSetting_('jam_buka') || '08:00',
    tutup: getSetting_('jam_tutup') || '18:00',
  };
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new ApiError('Server sedang sibuk. Coba lagi.', 503);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

function json_(obj) {
  return JSON.stringify(obj);
}

function id_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 12);
}

function salt_() {
  return Utilities.getUuid().replace(/-/g, '');
}

function hashPin_(pin, salt) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(salt) + ':' + String(pin),
    Utilities.Charset.UTF_8,
  );
  return bytes
    .map(function (b) {
      return ('0' + (b & 0xff).toString(16)).slice(-2);
    })
    .join('');
}

function now_() {
  return Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd HH:mm:ss');
}

function today_() {
  return Utilities.formatDate(new Date(), APP.tz, 'yyyy-MM-dd');
}

function formatDate_(d) {
  return Utilities.formatDate(d, APP.tz, 'yyyy-MM-dd');
}

function str_(v, max) {
  var s = v === undefined || v === null ? '' : String(v).trim();
  if (max && s.length > max) s = s.slice(0, max);
  return s;
}

function digits_(v, max) {
  var s = String(v || '').replace(/[^0-9+]/g, '');
  return max ? s.slice(0, max) : s;
}

function int_(v, fallback) {
  var n = Number(String(v === undefined || v === null ? '' : v).replace(/[^0-9-]/g, ''));
  if (!isFinite(n)) return fallback || 0;
  return Math.round(n);
}

function numOrEmpty_(v, min, max) {
  if (v === '' || v === null || v === undefined) return '';
  var n = Number(v);
  if (!isFinite(n) || n < min || n > max) return '';
  return String(Math.round(n * 10) / 10);
}

function date_(v) {
  var s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function time_(v) {
  var s = String(v || '').trim();
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '';
}

function pin_(v) {
  var s = String(v || '').replace(/\D/g, '');
  if (s.length < 6) throw new ApiError('PIN minimal 6 angka.');
  if (s.length > 12) throw new ApiError('PIN maksimal 12 angka.');
  return s;
}

function toMinutes_(hhmm) {
  var parts = String(hhmm || '00:00').split(':');
  return Number(parts[0] || 0) * 60 + Number(parts[1] || 0);
}
