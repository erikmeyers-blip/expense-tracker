'use strict';
// Undo: applying a change and then its inverse leaves the data as it was.
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeApp } = require('./load');
const { exp, reimb, pay } = require('./helpers');

const app = makeApp();
const clone = d => JSON.parse(JSON.stringify(d));
const SAMPLE = {
  expenses: [exp('2026-03-01', 'Erik', 100), exp('2026-04-01', 'David', 50)],
  reimbursements: [reimb('2026-05-01', 80)],
  childPayments: [pay('2026-06-15', 20)],
  settings: { 'Scheduled payment': 600, 'LPFSA election 2027': 1000 },
};
const fresh = () => clone(SAMPLE);   // same ids every time

function roundTrip(op) {
  const data = fresh(), before = clone(data);
  const inv = app.inverseOp(data, op);
  app.applyOp(data, op);
  assert.notDeepEqual(data, before, 'the change should do something');
  app.applyOp(data, inv);
  return { data, before, inv };
}
const byId = d => ({ ...d, expenses: [...d.expenses].sort((a, b) => a.id.localeCompare(b.id)) });

test('undo of a new expense removes it', () => {
  const { data, before, inv } = roundTrip({ kind: 'upsert', table: 'expenses', record: exp('2026-07-01', 'Wendy', 30) });
  assert.equal(inv.kind, 'delete');
  assert.deepEqual(data, before);
});

test('undo of an edit restores every field of the old record', () => {
  const d = fresh();
  const edited = { ...d.expenses[0], amount: 999, provider: 'Other', notes: 'changed' };
  const { data, before, inv } = roundTrip({ kind: 'upsert', table: 'expenses', record: edited });
  assert.equal(inv.kind, 'upsert');
  assert.equal(inv.record.amount, 100);
  assert.deepEqual(data, before);
});

test('undo of a delete puts the same record back (same id)', () => {
  const d = fresh();
  const id = d.expenses[0].id;
  const { data, before, inv } = roundTrip({ kind: 'delete', table: 'expenses', id });
  assert.equal(inv.record.id, id);
  // the restored row goes to the end of the list; content is identical
  assert.deepEqual(byId(data), byId(before));
});

test('undo works for reimbursements and child payments too', () => {
  const d = fresh();
  for (const op of [
    { kind: 'delete', table: 'reimbursements', id: d.reimbursements[0].id },
    { kind: 'delete', table: 'childPayments', id: d.childPayments[0].id },
    { kind: 'upsert', table: 'childPayments', record: pay('2026-07-15', 0) },
  ]) {
    const { data, before } = roundTrip(op);
    assert.deepEqual(data, before, op.kind + ' ' + op.table);
  }
});

test('undo of a setting restores the old value', () => {
  const { data, before, inv } = roundTrip({ kind: 'setting', key: 'LPFSA election 2027', value: 1500 });
  assert.equal(inv.value, 1000);
  assert.deepEqual(data, before);
});

test('undo of a setting that did not exist clears it', () => {
  const data = fresh();
  const op = { kind: 'setting', key: 'LPFSA election 2028', value: 500 };
  const inv = app.inverseOp(data, op);
  assert.deepEqual(inv, { kind: 'setting', key: 'LPFSA election 2028', value: '' });
});

test('the inverse is a copy, not a reference to live data', () => {
  const data = fresh();
  const inv = app.inverseOp(data, { kind: 'delete', table: 'expenses', id: data.expenses[0].id });
  data.expenses[0].amount = 1;
  assert.equal(inv.record.amount, 100);
});

test('deleting something already gone has nothing to undo', () => {
  assert.equal(app.inverseOp(fresh(), { kind: 'delete', table: 'expenses', id: 'nope' }), null);
});
