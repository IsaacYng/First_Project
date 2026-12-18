const { test } = require('node:test'); const assert = require('node:assert/strict');
const { makeWindow, load } = require('./_helpers');
const emi = (P, a, n) => { const r = a / 1200, f = Math.pow(1 + r, n); return P * r * f / (f - 1); };
const fmt = n => 'Rs ' + Math.round(n).toLocaleString('en-IN');

function open(){
  const w = makeWindow('<body><div id="peRoot"></div></body>', 'function toast(){}');
  load(w, 'js/tools/personal-emi.js'); const d = w.document;
  const $ = id => d.getElementById(id), tx = id => $(id).textContent.replace(/\s+/g, ' ').trim();
  const type = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event('input', { bubbles: true })); };
  const click = sel => d.querySelector(sel).click();
  return { w, d, $, tx, type, click };
}
test('opens with a worked example (3,00,000 · 50 % DP · 9.99 % · 60 months) and says so', () => {
  const { $, tx } = open();
  assert.equal(tx('peBig'), fmt(emi(150000, 9.99, 60)));            // Rs 3,186
  assert.notEqual($('peEx').style.display, 'none');
  assert.deepEqual([$('pe_amt').value, $('pe_dp').value, $('pe_rate').value, $('pe_tenure').value], ['3,00,000', '50', '9.99', '60']);
});
test('typing, sliders and chips make it the user’s own calculation; Reset brings the example back', () => {
  const { $, tx, type, click } = open();
  type('pe_amt', '400000'); assert.equal($('peEx').style.display, 'none');
  assert.equal(tx('peBig'), fmt(emi(200000, 9.99, 60)));
  click('#peDpChips [data-dp="20"]'); assert.equal(tx('peBig'), fmt(emi(320000, 9.99, 60)));
  click('#peReset'); assert.equal(tx('peBig'), fmt(emi(150000, 9.99, 60))); assert.notEqual($('peEx').style.display, 'none');
});
test('flat rate, years, loan-only and the affordability mode do the maths right', () => {
  const { $, tx, type, click } = open();
  click('#peRType [data-v=flat]'); assert.equal(tx('peBig'), fmt((150000 + 150000 * 0.0999 * 5) / 60));
  click('#peTUnit [data-v=y]'); assert.equal($('pe_tenure').value, '5'); assert.equal(tx('peCtr'), '5 yr');
  click('#peRType [data-v=reducing]'); click('#peBasis [data-v=loan]'); type('pe_amt', '100000');
  assert.equal(tx('peBig'), fmt(emi(100000, 9.99, 60)));
  click('#peModes [data-mode=afford]'); type('pe_amt', '8000');
  const r = 9.99 / 1200, f = Math.pow(1 + r, 60); assert.equal(tx('peBig'), fmt(8000 * (f - 1) / (r * f)));
});
test('schedule: yearly by default (5 rows), monthly 60 rows, balance ends at 0, totals = loan + interest', () => {
  const { d, $, tx, click } = open(); click('#peTabs [data-tab=sched]');
  assert.equal(d.querySelectorAll('#peSchedBody tr').length, 5); assert.equal(tx('peSchedTh'), 'Year');
  const total = 60 * emi(150000, 9.99, 60);
  assert.match(tx('peSchedFoot'), new RegExp(fmt(total).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  click('#peSchedMode [data-v=m]'); const rows = [...d.querySelectorAll('#peSchedBody tr')];
  assert.equal(rows.length, 60); assert.equal(rows[59].lastElementChild.textContent, 'Rs 0');
});
test('an empty / invalid form shows a dash instead of garbage', () => {
  const { $, tx, type } = open(); type('pe_amt', ''); assert.equal(tx('peBig'), '—'); type('pe_amt', '100000'); type('pe_tenure', '9999');
  assert.match($('peWarn').textContent, /between 1 and 480/);
});
