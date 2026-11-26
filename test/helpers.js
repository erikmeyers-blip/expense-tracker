'use strict';
// Made-up records only (generic providers, round amounts).
let n = 0;
function exp(date, person, amount, extra = {}) {
  return { id: `e${++n}`, date, person, provider: 'Clinic', amount, account: 'HSA', category: '', reference: false, exclude27: false, notes: '', ...extra };
}
function reimb(date, amount, account = 'HSA') {
  return { id: `r${++n}`, date, account, amount, notes: '' };
}
function pay(date, deductedAmount, scheduledAmount = 600) {
  return { id: `p${++n}`, date, scheduledAmount, deductedAmount, actualAmount: Math.max(0, scheduledAmount - deductedAmount), notes: '' };
}
function near(actual, expected, msg) {
  if (typeof actual !== 'number' || Math.abs(actual - expected) > 1e-9) {
    throw new Error(`${msg || 'value'}: expected ${expected}, got ${actual}`);
  }
}
const sum = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
module.exports = { exp, reimb, pay, near, sum };
