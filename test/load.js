// Loads the real calculation functions out of ../index.html into a sandbox.
// No DOM, no network: each call to makeApp() builds a fresh copy with its own
// DATA / RATE / SCHEDULED_PMT and (optionally) a fixed "now" for new Date().
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

const NAMES = [
  'numOr', 'money', 'isoDate', 'bool', 'isBlankRow', 'str', 'cell', 'isKid',
  'isHSAEligible', 'calcHSA', 'lpfsaElection', 'lpfsaPlanYears', 'lpfsaPlanYearOf',
  'lpfsaCurrentYear', 'isLPFSAEligibleCategory', 'calcLPFSA', 'calcChildren',
  'nextCheckAmount', 'nextPaymentDate', 'outstandingShares', 'convertImport',
  'signed$', 'fmt$', 'isoLocal', 'fmtDate', 'safeText', 'lpfsaWarning',
  'applyOp', 'inverseOp',
];

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function extract(name) {
  const m = new RegExp(`^function ${escapeRe(name)}\\(`, 'm').exec(HTML);
  if (!m) throw new Error(`function ${name} not found in index.html`);
  const start = m.index;
  const lineEnd = HTML.indexOf('\n', start);
  const firstLine = HTML.slice(start, lineEnd === -1 ? undefined : lineEnd).replace(/\r$/, '');
  if (firstLine.trimEnd().endsWith('}')) return firstLine;
  const close = HTML.indexOf('\n}', start);
  if (close === -1) throw new Error(`end of function ${name} not found`);
  return HTML.slice(start, close + 2);
}

const SOURCE = NAMES.map(extract).join('\n\n');

function fixedDateClass(nowMs) {
  return class FixedDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(nowMs); }
    static now() { return nowMs; }
  };
}

/**
 * makeApp({ data, rate, scheduled, now }) → object of the app's functions.
 * `now` is a Date (or ms) used whenever the code calls new Date() with no args.
 */
function makeApp(opts = {}) {
  const data = Object.assign({ expenses: [], reimbursements: [], childPayments: [], settings: {} }, opts.data || {});
  const DateCls = opts.now === undefined ? Date : fixedDateClass(+opts.now);
  const factory = new Function('DATA', 'RATE', 'SCHEDULED_PMT', 'LPFSA_FIRST_YEAR', 'Date',
    `${SOURCE}\n\nreturn { ${NAMES.map(n => `'${n}': ${n}`).join(', ')} };`);
  const api = factory(data, opts.rate ?? 0.27, opts.scheduled ?? 600, '2027', DateCls);
  api.DATA = data;
  return api;
}

module.exports = { makeApp, extract, NAMES };
