'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeApp } = require('./load');

const app = makeApp();
const MINUS = '−';

test('fmt$ adds thousands separators and two decimals', () => {
  assert.equal(app.fmt$(1234567.5), '$1,234,567.50');
  assert.equal(app.fmt$(0), '$0.00');
  assert.equal(app.fmt$(999.999), '$1,000.00');
});

test('fmt$ shows the absolute value of negatives', () => {
  assert.equal(app.fmt$(-45), '$45.00');
});

test('fmt$ shows a dash for null, undefined and NaN', () => {
  assert.equal(app.fmt$(null), '—');
  assert.equal(app.fmt$(undefined), '—');
  assert.equal(app.fmt$(NaN), '—');
});

test('signed$ shows a minus sign for negatives', () => {
  assert.equal(app.signed$(-1234.5), `${MINUS}$1,234.50`);
});

test('signed$ shows no sign for positives, zero and tiny negatives', () => {
  assert.equal(app.signed$(50), '$50.00');
  assert.equal(app.signed$(0), '$0.00');
  assert.equal(app.signed$(-0.001), '$0.00');
});

test('signed$ shows a dash for null', () => {
  assert.equal(app.signed$(null), '—');
});

test('isoLocal uses the local calendar date late in the evening', () => {
  assert.equal(app.isoLocal(new Date(2026, 10, 10, 23, 30)), '2026-11-10');
});

test('isoLocal pads month and day', () => {
  assert.equal(app.isoLocal(new Date(2027, 0, 5)), '2027-01-05');
});

test('isoLocal with no argument uses today', () => {
  const fixed = makeApp({ now: new Date(2026, 10, 25, 8, 0) });
  assert.equal(fixed.isoLocal(), '2026-11-25');
});

test('fmtDate shows m/d/yy without leading zeros', () => {
  assert.equal(app.fmtDate('2026-03-04'), '3/4/26');
  assert.equal(app.fmtDate('2027-12-31'), '12/31/27');
});

test('fmtDate shows a dash for blank', () => {
  assert.equal(app.fmtDate(''), '—');
  assert.equal(app.fmtDate(undefined), '—');
});

// ── nextPaymentDate (fixed "today") ─────────────────────────

const nextPay = (y, m, d) => app.isoLocal(makeApp({ now: new Date(y, m, d, 12, 0) }).nextPaymentDate());

test('nextPaymentDate before the 15th is the 15th', () => {
  assert.equal(nextPay(2026, 10, 1), '2026-11-15');
  assert.equal(nextPay(2026, 10, 14), '2026-11-15');
});

test('nextPaymentDate on the 15th is the last day of the month', () => {
  assert.equal(nextPay(2026, 10, 15), '2026-11-30');
});

test('nextPaymentDate the day before month end is the last day', () => {
  assert.equal(nextPay(2026, 9, 30), '2026-10-31');
});

test('nextPaymentDate on the last day is next month 15th', () => {
  assert.equal(nextPay(2026, 10, 30), '2026-12-15');
});

test('nextPaymentDate on December 31 rolls to January 15', () => {
  assert.equal(nextPay(2026, 11, 31), '2027-01-15');
});

test('nextPaymentDate handles February in a leap year', () => {
  assert.equal(nextPay(2028, 1, 20), '2028-02-29');
  assert.equal(nextPay(2028, 1, 29), '2028-03-15');
});
