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

console.log('SEMUA LOLOS');