'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeApp } = require('./load');
const { exp, pay, near, sum } = require('./helpers');

test('isKid is true only for David and Coraline', () => {
  const app = makeApp();
  assert.equal(app.isKid('David'), true);
  assert.equal(app.isKid('Coraline'), true);
  assert.equal(app.isKid('Erik'), false);
  assert.equal(app.isKid('Wendy'), false);
  assert.equal(app.isKid('david'), false);
});

test('calcChildren owes 27% of kid expenses only', () => {
  const app = makeApp({ data: { expenses: [
    exp('2026-01-10', 'David', 100),
    exp('2026-01-11', 'Coraline', 200),
    exp('2026-01-12', 'Erik', 1000),
  ] } });
  const c = app.calcChildren();
  assert.equal(c.total, 300);
  near(c.owed27, 81, 'owed27');
  near(c.balance, 81, 'balance');
});

test('calcChildren skips kid expenses flagged exclude27', () => {
  const app = makeApp({ data: { expenses: [
    exp('2026-01-10', 'David', 100),
    exp('2026-01-11', 'David', 500, { exclude27: true }),
  ] } });
  const c = app.calcChildren();
  near(c.owed27, 27);
  assert.equal(c.total, 100);
});

test('calcChildren counts kid expenses regardless of account', () => {
  const app = makeApp({ data: { expenses: [
    exp('2027-02-01', 'Coraline', 100, { account: 'LPFSA', category: 'Dental' }),
    exp('2026-02-01', 'David', 100, { account: 'None' }),
    exp('2026-02-02', 'David', 100, { account: 'HSA' }),
  ] } });
  near(app.calcChildren().owed27, 81);
});

test('calcChildren adds opening balance and subtracts opening paid plus deductions', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-10', 'David', 100)],
    childPayments: [pay('2026-01-15', 20), pay('2026-01-31', 10)],
    settings: { 'Children opening 27% owed': 500, 'Children opening paid': 400 },
  } });
  const c = app.calcChildren();
  near(c.owed27, 527, 'owed27');
  near(c.paid, 430, 'paid');
  near(c.balance, 97, 'balance');
  assert.equal(c.hasHistory, true);
  assert.deepEqual(c.ob, { total27pct: 500, paid: 400 });
});

test('calcChildren reads opening settings stored as strings', () => {
  const app = makeApp({ data: { settings: { 'Children opening 27% owed': '250.50', 'Children opening paid': '50' } } });
  near(app.calcChildren().balance, 200.5);
});

test('calcChildren treats missing or blank opening settings as zero', () => {
  const app = makeApp({ data: { settings: { 'Children opening 27% owed': '' } } });
  const c = app.calcChildren();
  assert.deepEqual(c.ob, { total27pct: 0, paid: 0 });
  assert.equal(c.hasHistory, false);
});

test('calcChildren uses the RATE global', () => {
  const app = makeApp({ rate: 0.5, data: { expenses: [exp('2026-01-10', 'David', 100)] } });
  near(app.calcChildren().owed27, 50);
});

// ── nextCheckAmount ─────────────────────────────────────────

test('nextCheckAmount deducts a small balance from the 600 check', () => {
  const app = makeApp({ data: { settings: { 'Children opening 27% owed': 150 } } });
  assert.deepEqual(app.nextCheckAmount(), { check: 450, balance: 150, deduct: 150 });
});

test('nextCheckAmount with zero balance pays the full 600', () => {
  assert.deepEqual(makeApp().nextCheckAmount(), { check: 600, balance: 0, deduct: 0 });
});

test('nextCheckAmount with balance exactly 600 is a zero check', () => {
  const app = makeApp({ data: { settings: { 'Children opening 27% owed': 600 } } });
  assert.deepEqual(app.nextCheckAmount(), { check: 0, balance: 600, deduct: 600 });
});

test('nextCheckAmount with balance over 600 is a zero check and deducts 600', () => {
  const app = makeApp({ data: { settings: { 'Children opening 27% owed': 900 } } });
  assert.deepEqual(app.nextCheckAmount(), { check: 0, balance: 900, deduct: 600 });
});

test('nextCheckAmount uses the SCHEDULED_PMT global', () => {
  const app = makeApp({ scheduled: 400, data: { settings: { 'Children opening 27% owed': 100 } } });
  assert.deepEqual(app.nextCheckAmount(), { check: 300, balance: 100, deduct: 100 });
});

test('nextCheckAmount check plus deduct equals the scheduled payment when balance is between 0 and 600', () => {
  const app = makeApp({ data: { expenses: [exp('2026-01-10', 'David', 1234.56)] } });
  const { check, deduct } = app.nextCheckAmount();
  near(check + deduct, 600);
});

// ── outstandingShares ────────────────────────────────────────

test('outstandingShares lists unpaid kid shares oldest first', () => {
  const app = makeApp({ data: { expenses: [
    exp('2026-03-01', 'David', 100),
    exp('2026-01-01', 'Coraline', 200),
    exp('2026-02-01', 'Erik', 999),
  ] } });
  const out = app.outstandingShares();
  assert.deepEqual(out.map(it => it.date), ['2026-01-01', '2026-03-01']);
  near(out[0].share, 54);
  near(out[1].share, 27);
});

test('outstandingShares puts the opening balance first with e null', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-01', 'David', 100)],
    settings: { 'Children opening 27% owed': 50 },
  } });
  const out = app.outstandingShares();
  assert.equal(out.length, 2);
  assert.equal(out[0].e, null);
  assert.equal(out[0].date, '');
  assert.equal(out[0].left, 50);
});

test('outstandingShares pays off the opening balance before any row', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-01', 'David', 100)],
    childPayments: [pay('2026-01-15', 60)],
    settings: { 'Children opening 27% owed': 50 },
  } });
  const out = app.outstandingShares();
  assert.equal(out.length, 1);
  assert.equal(out[0].e.person, 'David');
  near(out[0].left, 17);   // 27 share minus the 10 credit left after the 50 opening
});

test('outstandingShares keeps the remainder on a partially paid item', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-01', 'David', 100), exp('2026-02-01', 'David', 100)],
    childPayments: [pay('2026-01-15', 30)],
  } });
  const out = app.outstandingShares();
  assert.equal(out.length, 1);
  assert.equal(out[0].date, '2026-02-01');
  near(out[0].left, 24);
  near(out[0].share, 27);
});

test('outstandingShares sum of left equals the balance', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-01', 'David', 100), exp('2026-02-01', 'Coraline', 300), exp('2026-03-01', 'David', 50)],
    childPayments: [pay('2026-02-15', 40)],
    settings: { 'Children opening 27% owed': 80, 'Children opening paid': 20 },
  } });
  near(sum(app.outstandingShares(), it => it.left), app.calcChildren().balance);
});

test('outstandingShares sum of inCheck equals the deduction when under 600', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-01', 'David', 100), exp('2026-02-01', 'Coraline', 300)],
  } });
  const out = app.outstandingShares();
  near(sum(out, it => it.inCheck), app.nextCheckAmount().deduct);
  out.forEach(it => near(it.inCheck, it.left));
});

test('outstandingShares caps inCheck at 600 and fills oldest first', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-01', 'David', 2000), exp('2026-02-01', 'Coraline', 2000)],   // 540 + 540
  } });
  const out = app.outstandingShares();
  near(sum(out, it => it.inCheck), 600, 'total inCheck');
  near(out[0].inCheck, 540, 'oldest fully in check');
  near(out[1].inCheck, 60, 'next partly in check');
  near(sum(out, it => it.left), 1080, 'total left');
});

test('outstandingShares is empty when everything is paid', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-01', 'David', 100)],
    childPayments: [pay('2026-01-15', 27)],
  } });
  assert.deepEqual(app.outstandingShares(), []);
});

test('outstandingShares is empty when overpaid', () => {
  const app = makeApp({ data: {
    expenses: [exp('2026-01-01', 'David', 100)],
    childPayments: [pay('2026-01-15', 50)],
  } });
  assert.deepEqual(app.outstandingShares(), []);
});

test('outstandingShares skips exclude27 and non-kid expenses', () => {
  const app = makeApp({ data: { expenses: [
    exp('2026-01-01', 'David', 100, { exclude27: true }),
    exp('2026-01-02', 'Wendy', 100),
  ] } });
  assert.deepEqual(app.outstandingShares(), []);
});
