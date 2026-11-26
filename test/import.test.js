'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeApp } = require('./load');

const app = makeApp();

// Old GitHub-synced tracker export shape (made-up values)
const oldExport = () => ({
  expenses: [
    { id: 'x1', date: '2025-05-01', person: 'Erik', provider: 'Clinic', amount: '120.00' },
    { id: 'h_1', date: '2024-03-01', person: 'David', provider: 'Dentist', amount: 80 },
    { id: 'x2', date: '2025-06-01', person: 'Wendy', provider: 'Pharmacy', amount: 30, hsaHistorical: true },
    { id: 'x3', date: '2025-07-01', person: 'Coraline', provider: 'Clinic', amount: 50, skipChildren: true, notes: 'n', receiptName: 'r.pdf' },
  ],
  hsaPaybacks: [{ id: 'p1', date: '2025-08-01', amount: '100', notes: 'payback' }],
  childPayments: [{ id: 'c1', date: '2025-08-15', scheduledAmount: 600, deductedAmount: 40, actualAmount: 560 }],
  childrenOpeningBalance: { total27pct: 300, paid: 200 },
});

test('convertImport passes a v3 export straight through', () => {
  const src = {
    format: 'medical-tracker-v3',
    expenses: [{ id: 'a' }], reimbursements: [{ id: 'b' }], childPayments: [{ id: 'c' }], settings: { 'Scheduled payment': 600 },
  };
  assert.deepEqual(app.convertImport(src), {
    expenses: [{ id: 'a' }], reimbursements: [{ id: 'b' }], childPayments: [{ id: 'c' }], settings: { 'Scheduled payment': 600 },
  });
});

test('convertImport fills missing v3 tables with empties', () => {
  assert.deepEqual(app.convertImport({ format: 'medical-tracker-v3' }),
    { expenses: [], reimbursements: [], childPayments: [], settings: {} });
});

test('convertImport rejects a file without an expenses array', () => {
  assert.throws(() => app.convertImport({ foo: 1 }), /not a tracker export/);
});

test('convertImport maps old h_ rows to account None and others to HSA', () => {
  const out = app.convertImport(oldExport());
  assert.deepEqual(out.expenses.map(e => e.account), ['HSA', 'None', 'HSA', 'HSA']);
});

test('convertImport maps hsaHistorical to reference and skipChildren to exclude27', () => {
  const out = app.convertImport(oldExport());
  assert.deepEqual(out.expenses.map(e => e.reference), [false, false, true, false]);
  assert.deepEqual(out.expenses.map(e => e.exclude27), [false, false, false, true]);
});

test('convertImport turns amounts into numbers and fills blank text fields', () => {
  const e = app.convertImport(oldExport()).expenses;
  assert.equal(e[0].amount, 120);
  assert.equal(e[0].category, '');
  assert.equal(e[0].notes, '');
  assert.equal(e[0].receiptName, '');
  assert.equal(e[3].notes, 'n');
  assert.equal(e[3].receiptName, 'r.pdf');
});

test('convertImport maps hsaPaybacks to HSA reimbursements', () => {
  assert.deepEqual(app.convertImport(oldExport()).reimbursements,
    [{ id: 'p1', date: '2025-08-01', account: 'HSA', amount: 100, notes: 'payback' }]);
});

test('convertImport copies child payments', () => {
  const src = oldExport();
  const out = app.convertImport(src);
  assert.deepEqual(out.childPayments, src.childPayments);
  assert.notEqual(out.childPayments[0], src.childPayments[0]);
});

test('convertImport moves the children opening balance into settings', () => {
  const out = app.convertImport(oldExport());
  assert.deepEqual(out.settings, { 'Children opening 27% owed': 300, 'Children opening paid': 200 });
  assert.equal(out.missingOpening, false);
});

test('convertImport flags a missing opening balance', () => {
  const src = oldExport();
  delete src.childrenOpeningBalance;
  const out = app.convertImport(src);
  assert.deepEqual(out.settings, {});
  assert.equal(out.missingOpening, true);
  assert.deepEqual(out.reimbursements.length, 1);
});

test('convertImport old export with no paybacks or payments gives empty tables', () => {
  const out = app.convertImport({ expenses: [] });
  assert.deepEqual(out.reimbursements, []);
  assert.deepEqual(out.childPayments, []);
});

test('converted old export feeds calcChildren with the opening balance', () => {
  const data = app.convertImport(oldExport());
  const c = makeApp({ data }).calcChildren();
  // opening 300 + 27% of David's 80 (h_ row, account None) ; Coraline row excluded
  assert.ok(Math.abs(c.owed27 - (300 + 21.6)) < 1e-9);
  assert.equal(c.paid, 240);
});
