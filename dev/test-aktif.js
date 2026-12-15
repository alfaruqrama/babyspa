// Self-check normalizeCell_ untuk kolom 'aktif'. Jalankan: node dev/test-aktif.js
var assert = require('assert');
var fs = require('fs');
var src = fs.readFileSync(__dirname + '/../Code.gs', 'utf8');
var fn = src.match(/function normalizeCell_[\s\S]*?\n}/)[0];
var Utilities = { formatDate: function () {} };
eval(fn);

var truthy = [true, 1, 'TRUE', 'true', '1', 'ya', 'aktif', ' AKTIF ', 'Ya'];
var falsy = [false, 0, '', null, undefined, '0', 'tidak', 'false', 'FALSE'];

truthy.forEach(function (v) { assert.strictEqual(normalizeCell_('aktif', v), true, 'harus true: ' + JSON.stringify(v)); });
falsy.forEach(function (v) { assert.strictEqual(normalizeCell_('aktif', v), false, 'harus false: ' + JSON.stringify(v)); });

console.log('OK: normalizeCell_ aktif lolos', truthy.length + falsy.length, 'kasus');
