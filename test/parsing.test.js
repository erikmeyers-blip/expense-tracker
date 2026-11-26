'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeApp } = require('./load');

const app = makeApp();

test('money accepts a plain number unchanged', () => {
  assert.equal(app.money(45.5), 45.5);
});

test('money accepts dollar signs, commas and spaces', () => {
  assert.equal(app.money('$1,234.50'), 1234.5);
  assert.equal(app.money(' 45 '), 45);
});

test('money accepts negatives and leading-dot decimals', () => {
  assert.equal(app.money('-20'), -20);
  assert.equal(app.money('.75'), 0.75);
  assert.equal(app.money('-.5'), -0.5);
});

test('money rejects text with trailing junk', () => {
  assert.ok(Number.isNaN(app.money('45ish')));
  assert.ok(Number.isNaN(app.money('abc')));
  assert.ok(Number.isNaN(app.money('1.2.3')));
});

test('money rejects blank and null', () => {
  assert.ok(Number.isNaN(app.money('')));
  assert.ok(Number.isNaN(app.money(null)));
  assert.ok(Number.isNaN(app.money(undefined)));
});

test('numOr returns the default for non-numbers', () => {
  assert.equal(app.numOr('12.5', 0), 12.5);
  assert.equal(app.numOr('', 7), 7);
  assert.equal(app.numOr(undefined, 0), 0);
});

test('isoDate keeps ISO strings', () => {
  assert.equal(app.isoDate('2026-03-04'), '2026-03-04');
});

test('isoDate converts US m/d/yy and m/d/yyyy', () => {
  assert.equal(app.isoDate('3/4/26'), '2026-03-04');
  assert.equal(app.isoDate('12/31/2026'), '2026-12-31');
});

test('isoDate converts a sheet serial number', () => {
  assert.equal(app.isoDate(45658), '2025-01-01');
});

test('isoDate returns blank for unparseable text', () => {
  assert.equal(app.isoDate('March 4'), '');
  assert.equal(app.isoDate(''), '');
  assert.equal(app.isoDate(null), '');
});

test('isoDate rejects impossible dates', () => {
  assert.equal(app.isoDate('13/45/2026'), '');
  assert.equal(app.isoDate('2/30/2026'), '');
  assert.equal(app.isoDate('0/10/2026'), '');
  assert.equal(app.isoDate('2026-13-01'), '');
  assert.equal(app.isoDate('2026-02-29'), '');
});

test('isoDate accepts a leap day', () => {
  assert.equal(app.isoDate('2/29/2028'), '2028-02-29');
  assert.equal(app.isoDate('2028-02-29'), '2028-02-29');
});

test('bool accepts true-ish values', () => {
  for (const v of [true, 'TRUE', 'yes', 'Y', 'x', '1', ' true ']) assert.equal(app.bool(v), true, String(v));
});

test('bool rejects false-ish values', () => {
  for (const v of [false, 'FALSE', 'no', '', null, undefined, '0', 'maybe']) assert.equal(app.bool(v), false, String(v));
});

test('isBlankRow treats false checkboxes and whitespace as blank', () => {
  assert.equal(app.isBlankRow(['', '  ', false, null, undefined]), true);
  assert.equal(app.isBlankRow([]), true);
  assert.equal(app.isBlankRow(undefined), true);
});

test('isBlankRow is false when any cell has a value', () => {
  assert.equal(app.isBlankRow(['', false, 'Clinic']), false);
  assert.equal(app.isBlankRow([0]), false);
  assert.equal(app.isBlankRow([true]), false);
});

test('cell and str normalise null and undefined to empty', () => {
  assert.equal(app.cell(null), '');
  assert.equal(app.cell(undefined), '');
  assert.equal(app.cell(0), 0);
  assert.equal(app.str('  a  '), 'a');
  assert.equal(app.str(null), '');
});

test('safeText prefixes values that a sheet would treat as formulas', () => {
  assert.equal(app.safeText('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(app.safeText('+1'), "'+1");
  assert.equal(app.safeText('-5'), "'-5");
  assert.equal(app.safeText('@me'), "'@me");
});

test('safeText leaves ordinary text alone and stringifies null', () => {
  assert.equal(app.safeText('Clinic visit'), 'Clinic visit');
  assert.equal(app.safeText('a=b'), 'a=b');
  assert.equal(app.safeText(null), '');
  assert.equal(app.safeText(undefined), '');
});
