#!/usr/bin/env node
/* Smoke test mobile: buka dev/preview.html di Chrome headless (viewport 390x844),
   login PIN, buka modal Riwayat & E-RM, lalu cek error JS + geser horizontal.
   Tanpa dependency (Node >= 22 punya WebSocket global). */
const { spawn } = require('child_process');
const path = require('path');
const assert = require('assert');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const URL = 'file://' + path.join(__dirname, 'preview.html');

const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--user-data-dir=/tmp/smoke-chrome-' + process.pid,
  '--remote-debugging-port=' + PORT, 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:' + PORT + '/json/list')).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch (_) { /* chrome belum siap */ }
    await sleep(150);
  }
  throw new Error('Chrome DevTools tidak merespons');
}

const METRIK = `(() => {
  const wide = Array.from(document.querySelectorAll('body *')).filter((el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= window.innerWidth + 1) return false;
    const cs = getComputedStyle(el);
    return cs.position !== 'fixed' && cs.overflowX === 'visible' && r.height > 0;
  }).slice(0, 8).map((el) => el.tagName + ' · ' + String(el.className || '').slice(0, 40) + ' · ' + Math.round(el.getBoundingClientRect().width) + 'px');
  const tbody = document.querySelector('#adminDashboard .stack-table tbody');
  return {
    winW: window.innerWidth,
    docW: document.documentElement.scrollWidth,
    stackAktif: tbody ? getComputedStyle(tbody).display : 'tidak ada tabel',
    wide,
  };
})()`;

(async () => {
  const ws = new WebSocket(await target());
  let id = 0;
  const pending = new Map();
  const errors = [];

  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push(msg.params.entry.text);
    }
  });
  await new Promise((r) => ws.addEventListener('open', r));

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, (m) => (m.error ? reject(new Error(method + ': ' + m.error.message)) : resolve(m.result)));
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const evalJs = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
    return res.result.value;
  };

  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: URL });
  await sleep(2500);

  // 1. Halaman publik
  const publik = await evalJs(`({
    opsiLayanan: document.querySelectorAll('#serviceId option').length,
    kartuLayanan: document.querySelectorAll('#serviceList [onclick]').length
  })`);
  assert.ok(publik.opsiLayanan > 1, 'daftar layanan tidak ter-render (mock RPC gagal?)');
  assert.ok(publik.kartuLayanan > 0, 'kartu katalog tidak ter-render');
  let m = await evalJs(METRIK);
  assert.ok(m.docW <= m.winW + 1, 'geser horizontal di halaman publik: ' + JSON.stringify(m));
  console.log('OK: halaman publik', m.winW + 'px');

  // 2. Login PIN lalu dashboard
  await evalJs(`(() => {
    switchView('admin');
    document.getElementById('adminPinInput').value = '1234';
    document.getElementById('adminLoginBox').querySelector('form').requestSubmit();
    return true;
  })()`);
  await sleep(1800);
  const masuk = await evalJs(`({
    dashboardTampil: !document.getElementById('adminDashboard').classList.contains('hidden'),
    barisAntrean: document.querySelectorAll('#adminDashboard .stack-table tbody tr').length,
    tombolErm: Array.from(document.querySelectorAll('button')).filter((b) => b.textContent.includes('TTV')).length
  })`);
  assert.ok(masuk.dashboardTampil, 'login PIN gagal');
  assert.ok(masuk.tombolErm > 0, 'antrean tidak ter-render');
  m = await evalJs(METRIK);
  assert.strictEqual(m.stackAktif, 'block', 'tabel antrean belum jadi kartu di 390px');
  assert.ok(m.docW <= m.winW + 1, 'geser horizontal di dashboard: ' + JSON.stringify(m));
  console.log('OK: dashboard', masuk.barisAntrean + ' baris antrean');

  // 2a. Drawer sidebar di 390px: buka menu, pilih Dashboard, drawer tertutup lagi
  const sebelumBuka = await evalJs(`(() => {
    const sb = document.getElementById('adminSidebar');
    const tombolMenu = document.querySelector('button[aria-label="Buka menu"]');
    const rect = sb.getBoundingClientRect();
    tombolMenu.click();
    return { right: Math.round(rect.right), tombolMenuAda: !!tombolMenu };
  })()`);
  await sleep(350);
  const setelahBuka = await evalJs(`(() => {
    const sb = document.getElementById('adminSidebar');
    const ov = document.getElementById('adminSidebarOverlay');
    const rect = sb.getBoundingClientRect();
    const overlayTampil = !ov.classList.contains('hidden');
    const dashBtn = sb.querySelector('button[data-nav="dashboard"]');
    dashBtn.click();
    return {
      left: Math.round(rect.left),
      lebar: Math.round(rect.width),
      overlayTampil: overlayTampil,
      dashboardTampil: !document.getElementById('subtab-dashboard').classList.contains('hidden'),
      menuAktif: dashBtn.classList.contains('admin-nav-active'),
    };
  })()`);
  await sleep(350);
  const setelahTutup = await evalJs(`(() => {
    const sb = document.getElementById('adminSidebar');
    const ov = document.getElementById('adminSidebarOverlay');
    const rect = sb.getBoundingClientRect();
    return {
      right: Math.round(rect.right),
      overlaySembunyi: ov.classList.contains('hidden'),
      dashboardTampil: !document.getElementById('subtab-dashboard').classList.contains('hidden'),
    };
  })()`);
  assert.ok(sebelumBuka.tombolMenuAda, 'tombol menu mobile tidak ada');
  assert.ok(sebelumBuka.right <= 0, 'sidebar harus tersembunyi di mobile: right=' + sebelumBuka.right);
  assert.ok(Math.abs(setelahBuka.left) < 1, 'drawer tidak masuk layar: left=' + setelahBuka.left);
  assert.ok(setelahBuka.lebar >= 240 && setelahBuka.lebar <= 390, 'lebar drawer di luar harapan: ' + setelahBuka.lebar);
  assert.ok(setelahBuka.overlayTampil, 'overlay drawer tidak tampil');
  assert.ok(setelahBuka.menuAktif, 'menu sidebar tidak aktif setelah diklik');
  assert.ok(setelahTutup.dashboardTampil, 'klik menu Dashboard tidak menampilkan panel');
  assert.ok(setelahTutup.right <= 0, 'drawer tidak tertutup setelah memilih menu: right=' + setelahTutup.right);
  assert.ok(setelahTutup.overlaySembunyi, 'overlay tidak tertutup bersama drawer');
  m = await evalJs(METRIK);
  assert.ok(m.docW <= m.winW + 1, 'geser horizontal setelah drawer: ' + JSON.stringify(m));
  console.log('OK: drawer sidebar mobile lebar ' + setelahBuka.lebar + 'px');

  // 2b. Filter tanggal kosong = semua tanggal (pasien hari lain ikut tampil)
  const filter = await evalJs(`(() => {
    const el = document.getElementById('filterDate');
    const tanggal = Array.from(document.querySelectorAll('#adminDashboard .stack-table tbody tr td:first-child'))
      .map((td) => td.textContent.trim().split(' ')[0]);
    return { nilai: el.value, unik: Array.from(new Set(tanggal)).length, label: el.closest('div').querySelector('label').textContent.trim() };
  })()`);
  assert.strictEqual(filter.nilai, '', 'filter tanggal tidak boleh default ke hari ini');
  assert.ok(/semua/i.test(filter.label), 'label filter tidak menjelaskan kosong = semua: ' + filter.label);
  assert.ok(filter.unik > 1, 'antrean masih terbatas satu tanggal, ketemu ' + filter.unik + ' tanggal');
  console.log('OK: filter tanggal kosong → ' + filter.unik + ' tanggal tampil');

  // 3. Modal riwayat tumbuh kembang
  await evalJs(`(() => {
    const tombol = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Riwayat');
    tombol.click();
    return true;
  })()`);
  await sleep(600);
  const riwayat = await evalJs(`(() => {
    const modal = document.getElementById('riwayatModal');
    return {
      tampil: !modal.classList.contains('hidden'),
      stack: !!modal.querySelector('.stack-table'),
      badgeZ: modal.querySelectorAll('td span.rounded-md').length,
      grafik: modal.querySelectorAll('svg[role="img"]').length,
      cariGarisRujukan: modal.innerHTML.includes('stroke-dasharray')
    };
  })()`);
  assert.ok(riwayat.tampil, 'modal riwayat tidak terbuka');
  assert.ok(riwayat.badgeZ > 0, 'badge z-score tidak muncul di riwayat');
  m = await evalJs(METRIK);
  assert.ok(m.docW <= m.winW + 1, 'geser horizontal di modal riwayat: ' + JSON.stringify(m));
  console.log('OK: modal riwayat', riwayat.badgeZ + ' badge z, grafik ' + riwayat.grafik);

  // 4. Modal E-RM: status z live saat TTV diisi
  await evalJs(`(() => {
    document.querySelector('#riwayatModal button[onclick*="closeModal"], #riwayatModal [onclick*="closeModal"]').click();
    const ttv = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('TTV'));
    ttv.click();
    return true;
  })()`);
  await sleep(600);
  const erm = await evalJs(`(() => {
    const w = document.getElementById('ttvWeight');
    w.value = '9.1';
    w.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('ttvHeight').value = '78.2';
    document.getElementById('ttvHeight').dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('ttvHead').value = '46';
    document.getElementById('ttvHead').dispatchEvent(new Event('input', { bubbles: true }));
    const box = document.getElementById('ermZBox');
    return {
      tampil: !document.getElementById('ermModal').classList.contains('hidden'),
      z: box ? box.textContent.trim() : '',
      bungkus: box ? box.scrollWidth <= box.clientWidth + 1 : false,
    };
  })()`);
  assert.ok(erm.tampil, 'modal E-RM tidak terbuka');
  assert.ok(/BB\/U/.test(erm.z), 'status z BB/U tidak muncul: ' + erm.z);
  assert.ok(/TB\/U/.test(erm.z) && /LK\/U/.test(erm.z), 'status z TB/U & LK/U tidak lengkap: ' + erm.z);
  assert.ok(erm.bungkus, 'baris badge z meluber keluar kotak');
  m = await evalJs(METRIK);
  assert.ok(m.docW <= m.winW + 1, 'geser horizontal di modal E-RM: ' + JSON.stringify(m));
  console.log('OK: modal E-RM → ' + erm.z);

  // 4a-icd. Pilih ICD-10 di modal E-RM, simpan, lalu cek tabel referensi
  const icdPilih = await evalJs(`(() => {
    const sel = document.getElementById('ermIcd');
    sel.value = 'L22';
    document.getElementById('ttvTemp').value = '36.6';
    document.querySelector('#ermModal form').requestSubmit();
    return { opsi: sel.options.length, nilai: sel.value };
  })()`);
  await sleep(1500);
  const icdTabel = await evalJs(`(() => {
    switchErmSubTab('icd10');
    const rows = Array.from(document.querySelectorAll('#icdTableBody tr'));
    const l22 = rows.find((r) => r.textContent.includes('L22'));
    return {
      baris: rows.length,
      dipakai: l22 ? l22.textContent.trim() : '',
      modalTutup: document.getElementById('ermModal').classList.contains('hidden'),
    };
  })()`);
  assert.ok(icdPilih.opsi > 10, 'dropdown ICD-10 tidak terisi: ' + icdPilih.opsi);
  assert.ok(icdTabel.modalTutup, 'modal E-RM tidak tertutup setelah simpan ICD');
  assert.strictEqual(icdTabel.baris, 16, 'jumlah baris ICD-10 tidak 16: ' + icdTabel.baris);
  assert.ok(/1×/.test(icdTabel.dipakai), 'pemakaian L22 tidak tercatat: ' + icdTabel.dipakai);
  m = await evalJs(METRIK);
  assert.ok(m.docW <= m.winW + 1, 'geser horizontal di tabel ICD-10: ' + JSON.stringify(m));
  console.log('OK: ICD-10 ' + icdTabel.baris + ' kode, L22 terpakai');

  // 4b. Hapus pasien / RM (admin, konfirmasi eksplisit)
  await evalJs(`(() => {
    document.querySelector('#ermModal [onclick*="closeModal"]').click();
    switchErmSubTab('pasien');
    return true;
  })()`);
  await sleep(500);
  const hapus = await evalJs(`(() => {
    const kartu = Array.from(document.querySelectorAll('#patientDirectoryContainer > div'));
    const target = kartu[0];
    const id = (target.textContent.match(/PSN-[0-9]{8}-[0-9]{3}/) || [])[0];
    const tombol = Array.from(target.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Hapus');
    window.__pakaiConfirm = true;
    window.confirm = () => true;
    tombol.click();
    return { id: id, adaTombol: !!tombol };
  })()`);
  await sleep(1500);
  const setelahHapus = await evalJs(`(() => {
    return {
      sisa: document.querySelectorAll('#patientDirectoryContainer > div').length,
      masihAda: document.getElementById('patientDirectoryContainer').innerHTML.includes(${'`'}${hapus.id}${'`'}),
      toast: (document.querySelector('[id*="toast"]') || {}).textContent || ''
    };
  })()`);
  assert.ok(hapus.adaTombol, 'tombol Hapus tidak ada di kartu pasien');
  assert.ok(hapus.id, 'ID pasien tidak terbaca di kartu');
  assert.ok(!setelahHapus.masihAda, 'pasien ' + hapus.id + ' masih tampil setelah dihapus');
  assert.ok(setelahHapus.sisa < 3, 'jumlah kartu pasien tidak berkurang: ' + setelahHapus.sisa);
  console.log('OK: hapus RM ' + hapus.id + ' → sisa ' + setelahHapus.sisa + ' kartu');

  // 4c. Profil Klinik: ubah nama & alamat, simpan, cek persist ke brand publik
  await evalJs(`(() => {
    switchErmSubTab('profil');
    return true;
  })()`);
  await sleep(300);
  const profilIsi = await evalJs(`(() => {
    const set = (id, v) => { document.getElementById(id).value = v; };
    set('profilNama', 'Nakes Up Uji');
    set('profilAlamat', 'Jl. Uji No. 9');
    set('profilWa', '628111222333');
    document.getElementById('profilForm').requestSubmit();
    return true;
  })()`);
  await sleep(1800);
  const profilHasil = await evalJs(`(() => {
    switchErmSubTab('profil');
    return {
      nama: document.getElementById('profilNama').value,
      alamat: document.getElementById('profilAlamat').value,
      brand: document.getElementById('navBrandName').textContent,
      toast: (document.querySelector('[id*="toast"]') || {}).textContent || '',
    };
  })()`);
  assert.strictEqual(profilHasil.nama, 'Nakes Up Uji', 'nama klinik tidak tersimpan: ' + profilHasil.nama);
  assert.strictEqual(profilHasil.alamat, 'Jl. Uji No. 9', 'alamat tidak tersimpan: ' + profilHasil.alamat);
  assert.strictEqual(profilHasil.brand, 'Nakes Up Uji', 'brand header tidak ikut berubah: ' + profilHasil.brand);
  m = await evalJs(METRIK);
  assert.ok(m.docW <= m.winW + 1, 'geser horizontal di profil klinik: ' + JSON.stringify(m));
  console.log('OK: profil klinik tersimpan & brand sinkron');

  // 5. Kembali ke desktop: tabel harus tetap tabel, bukan kartu
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(400);
  const desktop = await evalJs(`(() => {
    const tbody = document.querySelector('#adminDashboard .stack-table tbody');
    return {
      winW: window.innerWidth,
      docW: document.documentElement.scrollWidth,
      tbodyDisplay: tbody ? getComputedStyle(tbody).display : '-',
    };
  })()`);
  assert.notStrictEqual(desktop.tbodyDisplay, 'block', 'di desktop tabel masih tampil sebagai kartu');
  assert.ok(desktop.docW <= desktop.winW + 1, 'geser horizontal di desktop: ' + JSON.stringify(desktop));
  console.log('OK: desktop ' + desktop.winW + 'px tetap tabel');

  assert.deepStrictEqual(errors, [], 'ada error JS di konsol');
  console.log('SEMUA LOLOS: smoke mobile 390px');
  ws.close();
  chrome.kill();
})().catch((err) => {
  console.error('GAGAL:', err.message);
  chrome.kill();
  process.exit(1);
});