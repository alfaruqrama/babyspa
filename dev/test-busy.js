#!/usr/bin/env node
/* Self-check: setBtnBusy, counter bootLoading, dan cell SpreadsheetML (.xls).
   Fungsi diekstrak langsung dari App.html agar yang diuji adalah kode produksi. */
/* Sengaja tanpa 'use strict': eval langsung butuh deklarasi fungsi bocor ke scope file ini. */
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

// --- setBtnBusy ---
const btn = {
  textContent: 'Simpan Layanan',
  disabled: false,
  attrs: {},
  setAttribute(k, v) { this.attrs[k] = v; },
  removeAttribute(k) { delete this.attrs[k]; },
};
eval(extract('function setBtnBusy(btn, label) {', '/* Indikator boot'));
const restore = setBtnBusy(btn, 'Menyimpan...');
assert.strictEqual(btn.disabled, true);
assert.strictEqual(btn.textContent, 'Menyimpan...');
assert.strictEqual(btn.attrs['aria-busy'], 'true');
restore();
assert.strictEqual(btn.disabled, false);
assert.strictEqual(btn.textContent, 'Simpan Layanan');
assert.strictEqual(btn.attrs['aria-busy'], undefined);
assert.strictEqual(typeof setBtnBusy(null), 'function', 'btn null harus aman');
setBtnBusy(null)();
console.log('OK: setBtnBusy disable/teks/restore');

// --- boot counter ---
const bootEl = {
  classes: new Set(['hidden']),
  classList: {
    add(c) { bootEl.classes.add(c); },
    remove(c) { bootEl.classes.delete(c); },
  },
};
const $ = (id) => (id === 'bootLoading' ? bootEl : null);
eval(extract('var bootPending = 0;', 'function getTodayISO() {'));
bootShow();
bootShow();
assert.strictEqual(bootEl.classes.has('hidden'), false, 'boot tampil setelah show');
bootHide();
assert.strictEqual(bootEl.classes.has('hidden'), false, 'satu hide tidak boleh menutup saat masih ada pending');
bootHide();
assert.strictEqual(bootEl.classes.has('hidden'), true, 'boot sembunyi setelah semua selesai');
console.log('OK: counter bootLoading');

// --- sel Excel (SpreadsheetML) ---
eval(extract('function escapeHtml(str) {', 'function showToast'));
eval(extract('function cell(value, colIndex) {', 'var xml ='));
assert.strictEqual(
  cell(75000, 11),
  '<Cell><Data ss:Type="Number">75000</Data></Cell>'
);
assert.strictEqual(
  cell('Harga', 11),
  '<Cell><Data ss:Type="String">Harga</Data></Cell>',
  'header string tidak boleh jadi Number'
);
assert.strictEqual(
  cell('Bunda <Test> & Co', 5),
  '<Cell><Data ss:Type="String">Bunda &lt;Test&gt; &amp; Co</Data></Cell>'
);
assert.strictEqual(
  xmlRow(['A', 100]),
  '<Row><Cell><Data ss:Type="String">A</Data></Cell><Cell><Data ss:Type="String">100</Data></Cell></Row>',
  'kolom <11 selalu String'
);
console.log('OK: cell SpreadsheetML');

console.log('SEMUA LOLOS');
