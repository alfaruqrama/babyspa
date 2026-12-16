#!/usr/bin/env node
/* Self-check: formatTanggalSingkat + deltaCell_ (riwayat tumbuh kembang).
   Fungsi diekstrak langsung dari App.html agar yang diuji adalah kode produksi. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const src = fs.readFileSync(path.join(__dirname, '..', 'App.html'), 'utf8');

function extract(startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker, a);
  assert(a !== -1 && b !== -1, 'marker tidak ditemukan: ' + startMarker);
  return src.slice(a, b);
}

eval(extract('function formatTanggalSingkat(iso) {', 'function normalizePhone(phone) {'));

assert.strictEqual(formatTanggalSingkat('2026-12-23'), '23 Des 2026');
assert.strictEqual(formatTanggalSingkat('2026-01-05'), '5 Jan 2026');
assert.strictEqual(formatTanggalSingkat(''), '', 'kosong aman');
assert.strictEqual(formatTanggalSingkat('bukan-tanggal'), 'bukan-tanggal', 'format lain dibiarkan');
console.log('OK: formatTanggalSingkat');

eval(extract('function deltaCell_(cur, prev) {', 'window.printRiwayatTumbuh'));

assert.strictEqual(deltaCell_('', ''), '<span class="text-slate-400">-</span>');
assert.strictEqual(deltaCell_('7.8', ''), '7.8');
assert.ok(deltaCell_('7.8', '7.4').includes('+0.4'), 'kenaikan diberi tanda +');
assert.ok(deltaCell_('7.8', '7.4').includes('text-emerald-600'), 'naik = hijau');
assert.ok(deltaCell_('7.0', '7.4').includes('-0.4'), 'penurunan negatif');
assert.ok(deltaCell_('7.0', '7.4').includes('text-rose-600'), 'turun = merah');
assert.strictEqual(deltaCell_('7.4', '7.4'), '7.4', 'sama persis tanpa delta');
console.log('OK: deltaCell_');

eval(extract('function monthsBetween_(lahirIso, iso) {', 'function growthChart_'));

assert.strictEqual(monthsBetween_('2025-01-10', '2025-03-09'), 1, 'belum genap 2 bulan');
assert.strictEqual(monthsBetween_('2025-01-10', '2025-03-10'), 2);
assert.strictEqual(monthsBetween_('2024-12-31', '2025-01-01'), 0);
assert.strictEqual(monthsBetween_('2025-03-01', '2025-01-01'), null, 'tanggal sebelum lahir');
assert.strictEqual(monthsBetween_('', '2025-01-01'), null, 'input kosong');
console.log('OK: monthsBetween_');

eval(extract('function whoLms_(ind, sex, bulan) {', 'var WHO_LABEL'));
eval(extract('function whoStatus_(ind, z) {', 'function whoBadge_'));

// Median WHO: BB laki-laki 0 bln 3.35 kg, 12 bln 9.65 kg, 24 bln 12.15 kg.
assert.ok(Math.abs(whoLms_('wfa', 'L', 0)[1] - 3.3464) < 0.001);
assert.ok(Math.abs(whoLms_('wfa', 'L', 12)[1] - 9.6535) < 0.001);
assert.ok(Math.abs(whoLms_('wfa', 'L', 24)[1] - 12.1548) < 0.001);
// Interpolasi setengah bulan di antara dua baris.
const mid = whoLms_('wfa', 'L', 12.5)[1];
assert.ok(mid > 9.6535 && mid < 9.8772, 'interpolasi bulanan');
assert.ok(Math.abs(whoLms_('hcfa', 'P', 0)[1] - 33.8787) < 0.001, 'LK perempuan');
assert.strictEqual(whoLms_('wfa', 'L', 99)[1], whoLms_('wfa', 'L', 24)[1], 'di atas 24 bln dipotong');

assert.ok(Math.abs(whoZScore_('wfa', 'L', 12, 9.6535)) < 0.01, 'median = z 0');
assert.ok(whoZScore_('wfa', 'L', 12, 7.7) < -2, 'BB rendah di bawah -2SD');
assert.ok(whoZScore_('wfa', 'L', 12, 12.5) > 2, 'BB tinggi di atas +2SD');
assert.strictEqual(whoZScore_('wfa', 'L', 12, ''), null, 'nilai kosong');
assert.strictEqual(whoZScore_('wfa', 'L', 12, 0), null, 'nilai nol');
assert.ok(Math.abs(whoZValue_('wfa', 'L', 12, 0) - 9.6535) < 0.001, 'nilai pada z 0 = median');
assert.strictEqual(whoStatus_('wfa', 0).tone, 'ok');
assert.strictEqual(whoStatus_('wfa', -2.5).tone, 'warn');
assert.strictEqual(whoStatus_('wfa', -3.2).tone, 'bad');
assert.strictEqual(whoStatus_('lhfa', -2.2).teks, 'Pendek');
assert.strictEqual(whoStatus_('hcfa', 2.5).teks, 'Besar');
console.log('OK: z-score WHO');

eval(extract('function growthChart_(label, unit, rows, lahir, key, ind, sex) {', 'window.printRiwayatTumbuh'));
const rows = [
  { tanggal: '2025-02-10', bb: '4.5', tb: '54', lk: '37' },
  { tanggal: '2025-04-10', bb: '5.8', tb: '59', lk: '39' },
  { tanggal: '2025-06-10', bb: '6.9', tb: '', lk: '41' },
];
const chart = growthChart_('BB', 'kg', rows, '2025-01-10', 'bb', 'wfa', 'L');
assert.ok(chart.includes('<svg'), 'chart menghasilkan SVG');
assert.ok(chart.includes('polyline'), 'ada garis');
assert.strictEqual((chart.match(/<circle/g) || []).length, 3, 'tiga titik data BB');
assert.strictEqual((chart.match(/stroke-dasharray/g) || []).length, 3, 'median + -2SD + +2SD');
assert.strictEqual((growthChart_('BB', 'kg', rows, '2025-01-10', 'bb').match(/stroke-dasharray/g) || []).length, 0, 'tanpa indikator tanpa garis rujukan');
assert.strictEqual(growthChart_('XX', 'cm', rows, '2025-01-10', 'tidak_ada'), '', 'tanpa data tidak digambar');
assert.strictEqual(growthChart_('BB', 'kg', rows, '', 'bb'), '', 'tanpa tgl lahir tidak digambar');
console.log('OK: growthChart_');

console.log('SEMUA LOLOS');