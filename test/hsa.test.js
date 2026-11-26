'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeApp } = require('./load');
const { exp, reimb } = require('./helpers');

test('calcHSA sums only HSA expenses', () => {
  const app = makeApp({ data: { expenses: [
    exp('2026-01-10', 'Erik', 100),
    exp('2026-02-10', 'Wendy', 50, { account: 'None' }),
    exp('2026-03-10', 'David', 40, { account: 'LPFSA', category: 'Dental' }),
  ] } });
  assert.deepEqual(app.calcHSA(), { total: 100, reimbursed: 0, balance: 100 });
});

test('calcHSA ignores reference-only HSA expenses', () => {
  const app = makeApp({ data: { expenses: [
    exp('2026-01-10', 'Erik', 100),
    exp('2026-01-11', 'Erik', 300, { reference: true }),
  ] } });
  assert.equal(app.calcHSA().total, 100);
});

test('calcHSA subtracts only HSA reimbursements', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-10', 'Erik', 200)],
    reimbursements: [reimb('2026-02-01', 50), reimb('2026-02-02', 70, 'LPFSA')],
  } });
  assert.deepEqual(app.calcHSA(), { total: 200, reimbursed: 50, balance: 150 });
});

test('calcHSA is unchanged by LPFSA activity', () => {
  const base = { expenses: [exp('2026-01-10', 'Erik', 200)], reimbursements: [reimb('2026-02-01', 50)], settings: {} };
  const before = makeApp({ data: structuredClone(base) }).calcHSA();
  const withFsa = structuredClone(base);
  withFsa.expenses.push(exp('2027-03-01', 'Erik', 80, { account: 'LPFSA', category: 'Dental' }));
  withFsa.reimbursements.push(reimb('2027-03-15', 80, 'LPFSA'));
  withFsa.settings['LPFSA election 2027'] = 1000;
  assert.deepEqual(makeApp({ data: withFsa }).calcHSA(), before);
});

test('calcHSA balance goes negative when over-reimbursed', () => {
  const app = makeApp({ data: { expenses: [exp('2026-01-10', 'Erik', 100)], reimbursements: [reimb('2026-02-01', 150)] } });
  assert.equal(app.calcHSA().balance, -50);
});

test('calcHSA on empty data is all zero', () => {
  assert.deepEqual(makeApp().calcHSA(), { total: 0, reimbursed: 0, balance: 0 });
});

test('isHSAEligible requires HSA account and not reference', () => {
  const app = makeApp();
  assert.equal(app.isHSAEligible({ account: 'HSA', reference: false }), true);
  assert.equal(app.isHSAEligible({ account: 'HSA', reference: true }), false);
  assert.equal(app.isHSAEligible({ account: 'LPFSA', reference: false }), false);
  assert.equal(app.isHSAEligible({ account: 'None', reference: false }), false);
});
