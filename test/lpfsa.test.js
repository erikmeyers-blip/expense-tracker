'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeApp } = require('./load');
const { exp, reimb } = require('./helpers');

const fsa = (date, person, amount, extra = {}) => exp(date, person, amount, { account: 'LPFSA', category: 'Dental', provider: 'Dentist', ...extra });

test('lpfsaElection is null when the setting is missing', () => {
  assert.equal(makeApp().lpfsaElection('2027'), null);
});

test('lpfsaElection is null when the setting is blank', () => {
  const app = makeApp({ data: { settings: { 'LPFSA election 2027': '' } } });
  assert.equal(app.lpfsaElection('2027'), null);
});

test('lpfsaElection parses numbers and numeric strings', () => {
  assert.equal(makeApp({ data: { settings: { 'LPFSA election 2027': 1500 } } }).lpfsaElection('2027'), 1500);
  assert.equal(makeApp({ data: { settings: { 'LPFSA election 2027': '1000' } } }).lpfsaElection('2027'), 1000);
});

test('lpfsaPlanYears defaults to 2027 with no election rows', () => {
  assert.deepEqual(makeApp().lpfsaPlanYears(), ['2027']);
});

test('lpfsaPlanYears lists election years sorted and ignores other settings', () => {
  const app = makeApp({ data: { settings: {
    'LPFSA election 2028': 500, 'LPFSA election 2027': 1000, 'Co-parent share': 0.27, 'LPFSA election 27': 1,
  } } });
  assert.deepEqual(app.lpfsaPlanYears(), ['2027', '2028']);
});

test('lpfsaPlanYearOf keeps a date inside a plan year in that year', () => {
  assert.equal(makeApp().lpfsaPlanYearOf('2027-06-30'), '2027');
});

test('lpfsaPlanYearOf assigns early next-year run-out to the prior plan year', () => {
  assert.equal(makeApp().lpfsaPlanYearOf('2028-02-15'), '2027');
});

test('lpfsaPlanYearOf picks the latest plan year before the date', () => {
  const app = makeApp({ data: { settings: { 'LPFSA election 2027': 1000, 'LPFSA election 2028': 1000 } } });
  assert.equal(app.lpfsaPlanYearOf('2029-01-20'), '2028');
  assert.equal(app.lpfsaPlanYearOf('2028-01-20'), '2028');
});

test('lpfsaCurrentYear picks the next plan year when today is before it', () => {
  const app = makeApp({ now: new Date(2026, 10, 25), data: { settings: { 'LPFSA election 2027': 1000 } } });
  assert.equal(app.lpfsaCurrentYear(), '2027');
});

test('lpfsaCurrentYear picks this year when it is a plan year', () => {
  const app = makeApp({ now: new Date(2028, 5, 1), data: { settings: { 'LPFSA election 2027': 1, 'LPFSA election 2028': 1 } } });
  assert.equal(app.lpfsaCurrentYear(), '2028');
});

test('lpfsaCurrentYear falls back to the last plan year after all have passed', () => {
  const app = makeApp({ now: new Date(2030, 0, 10), data: { settings: { 'LPFSA election 2027': 1 } } });
  assert.equal(app.lpfsaCurrentYear(), '2027');
});

test('isLPFSAEligibleCategory allows Dental, Vision and blank only', () => {
  const app = makeApp();
  assert.equal(app.isLPFSAEligibleCategory('Dental'), true);
  assert.equal(app.isLPFSAEligibleCategory('Vision'), true);
  assert.equal(app.isLPFSAEligibleCategory(''), true);
  assert.equal(app.isLPFSAEligibleCategory(undefined), true);
  assert.equal(app.isLPFSAEligibleCategory('Medical'), false);
  assert.equal(app.isLPFSAEligibleCategory('Prescription'), false);
});

test('calcLPFSA balance is election minus reimbursed, remaining is election minus claimed', () => {
  const app = makeApp({ data: {
    expenses: [fsa('2027-02-01', 'Erik', 300), fsa('2027-05-01', 'David', 200, { category: 'Vision' })],
    reimbursements: [reimb('2027-02-20', 300, 'LPFSA')],
    settings: { 'LPFSA election 2027': 1000 },
  } });
  const l = app.calcLPFSA('2027');
  assert.equal(l.election, 1000);
  assert.equal(l.claimedYear, 500);
  assert.equal(l.reimbursedYear, 300);
  assert.equal(l.balance, 700);
  assert.equal(l.remaining, 500);
  assert.equal(l.pending, 200);
  assert.equal(l.expenseCount, 2);
  assert.equal(l.reimbursements.length, 1);
});

test('calcLPFSA with no election has null balance and remaining but still a pending amount', () => {
  const app = makeApp({ data: {
    expenses: [fsa('2027-02-01', 'Erik', 100)],
    settings: { 'LPFSA election 2027': '' },
  } });
  const l = app.calcLPFSA('2027');
  assert.equal(l.election, null);
  assert.equal(l.balance, null);
  assert.equal(l.remaining, null);
  assert.equal(l.pending, 100);
});

test('calcLPFSA counts a run-out reimbursement in early next year toward the prior plan year', () => {
  const app = makeApp({ data: {
    expenses: [fsa('2027-12-10', 'Erik', 150)],
    reimbursements: [reimb('2028-01-20', 150, 'LPFSA')],
    settings: { 'LPFSA election 2027': 1000 },
  } });
  const l = app.calcLPFSA('2027');
  assert.equal(l.reimbursedYear, 150);
  assert.equal(l.balance, 850);
  assert.equal(l.pending, 0);
});

test('calcLPFSA ignores LPFSA expenses dated outside the plan year', () => {
  const app = makeApp({ data: {
    expenses: [fsa('2026-12-31', 'Erik', 100), fsa('2028-01-02', 'Erik', 100), fsa('2027-01-01', 'Erik', 40)],
    settings: { 'LPFSA election 2027': 1000 },
  } });
  const l = app.calcLPFSA('2027');
  assert.equal(l.claimedYear, 40);
  assert.equal(l.expenseCount, 1);
});

test('calcLPFSA ignores HSA activity and reference-only rows', () => {
  const app = makeApp({ data: {
    expenses: [exp('2027-03-01', 'Erik', 500), fsa('2027-03-02', 'Erik', 70, { reference: true })],
    reimbursements: [reimb('2027-03-10', 500, 'HSA')],
    settings: { 'LPFSA election 2027': 1000 },
  } });
  const l = app.calcLPFSA('2027');
  assert.equal(l.claimedYear, 0);
  assert.equal(l.reimbursedYear, 0);
  assert.equal(l.balance, 1000);
});

test('calcLPFSA keeps a reimbursement in its own year when that year has an election', () => {
  const app = makeApp({ data: {
    reimbursements: [reimb('2028-01-20', 60, 'LPFSA')],
    settings: { 'LPFSA election 2027': 1000, 'LPFSA election 2028': 1000 },
  } });
  assert.equal(app.calcLPFSA('2027').reimbursedYear, 0);
  assert.equal(app.calcLPFSA('2028').reimbursedYear, 60);
});

test('lpfsaWarning is empty for non-LPFSA accounts', () => {
  assert.equal(makeApp().lpfsaWarning('HSA', 'Medical', '2026-01-01'), '');
});

test('lpfsaWarning flags an LPFSA expense dated outside the plan years', () => {
  const w = makeApp().lpfsaWarning('LPFSA', 'Dental', '2026-11-10');
  assert.match(w, /2027/);
  assert.match(w, /11\/10\/26/);
  assert.match(w, /HSA/);
});

test('lpfsaWarning flags a non dental or vision category', () => {
  assert.match(makeApp().lpfsaWarning('LPFSA', 'Medical', '2027-03-01'), /dental and vision/);
});

test('lpfsaWarning is empty for an in-year dental LPFSA expense', () => {
  assert.equal(makeApp().lpfsaWarning('LPFSA', 'Dental', '2027-03-01'), '');
});
