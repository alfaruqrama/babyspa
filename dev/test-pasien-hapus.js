#!/usr/bin/env node
/* Self-check: handlePasienDelete_ (hapus RM + riwayat kunjungan & nota).
   Sheet diganti stub di memori supaya logika produksi tetap yang diuji. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const src = fs.readFileSync(path.join(__dirname, '..', 'Code.gs'), 'utf8');

function extract(startMarker, endMarker) {
  const a = src.indexOf(startMarker);
  const b = src.indexOf(endMarker, a);
  assert(a !== -1 && b !== -1, 'marker tidak ditemukan: ' + startMarker);
  return src.slice(a, b);
}

let db, deleted;
function readTable_(key) { return JSON.parse(JSON.stringify(db[key] || [])); }
function deleteRowById_(key, id) {
  deleted.push(key + ':' + id);
  db[key] = (db[key] || []).filter((row) => String(row.id) !== String(id));
  return true;
}
function createError_(message, code) {
  const err = new Error(message);
  err.code = code || 'INTERNAL_ERROR';
  return err;
}

eval(extract('function handlePasienDelete_(payload) {', 'function handleKunjunganSave_('));

function seed() {
  db = {
    pasien: [{ id: 'PSN-1' }, { id: 'PSN-2' }, { id: 'PSN-3' }],
    kunjungan: [{ id: 'KJ-1', pasien_id: 'PSN-1' }, { id: 'KJ-2', pasien_id: 'PSN-1' }, { id: 'KJ-3', pasien_id: 'PSN-2' }],
    keuangan: [{ id: 'TRX-1', referensi_id: 'KJ-1' }, { id: 'TRX-2', referensi_id: 'KJ-3' }],
  };
  deleted = [];
}

function mustThrow(fn, code, label) {
  let err = null;
  try { fn(); } catch (e) { err = e; }
  assert.ok(err, label + ': harus error');
  assert.strictEqual(err.code, code, label + ': kode error');
}

seed();
mustThrow(() => handlePasienDelete_({}), 'BAD_REQUEST', 'tanpa id');
mustThrow(() => handlePasienDelete_({ id: 'PSN-1' }), 'BAD_REQUEST', 'tanpa konfirmasi');
mustThrow(() => handlePasienDelete_({ id: 'PSN-1', konfirmasi: 'PSN-2' }), 'BAD_REQUEST', 'konfirmasi beda');
assert.deepStrictEqual(deleted, [], 'tidak boleh ada yang terhapus saat validasi gagal');

mustThrow(() => handlePasienDelete_({ id: 'PSN-9', konfirmasi: 'PSN-9' }), 'NOT_FOUND', 'pasien tidak ada');
mustThrow(() => handlePasienDelete_({ id: 'PSN-1', konfirmasi: 'PSN-1' }), 'CONFLICT', 'masih punya kunjungan');
assert.deepStrictEqual(deleted, [], 'konflik tidak boleh menghapus apa pun');

const hasil = handlePasienDelete_({ id: 'PSN-1', konfirmasi: 'PSN-1', hapus_kunjungan: true });
assert.strictEqual(hasil.deleted, true);
assert.strictEqual(hasil.kunjungan, 2, 'dua kunjungan ikut terhapus');
assert.strictEqual(hasil.nota, 1, 'satu nota terkait ikut terhapus');
assert.deepStrictEqual(deleted.sort(), ['keuangan:TRX-1', 'kunjungan:KJ-1', 'kunjungan:KJ-2', 'pasien:PSN-1'], 'urutan: nota → kunjungan → pasien');
assert.deepStrictEqual(db.pasien.map((p) => p.id), ['PSN-2', 'PSN-3'], 'pasien lain utuh');
assert.deepStrictEqual(db.kunjungan.map((k) => k.id), ['KJ-3'], 'kunjungan pasien lain utuh');
assert.deepStrictEqual(db.keuangan.map((t) => t.id), ['TRX-2'], 'nota pasien lain utuh');

seed();
const tanpaRiwayat = handlePasienDelete_({ id: 'PSN-3', konfirmasi: 'PSN-3', hapus_kunjungan: false });
assert.strictEqual(tanpaRiwayat.deleted, true, 'pasien tanpa kunjungan bisa dihapus');
console.log('OK: handlePasienDelete_ 9 kasus');