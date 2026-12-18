const { test } = require('node:test'); const assert = require('node:assert/strict');
const { makeWindow, load, sleep, installFirestore } = require('./_helpers');
const THIS = new Date().getFullYear();

function setup(extra = ''){
  const w = makeWindow('<body><div id="secInv"></div><div><div id="invModelFilterWrap"></div></div><div id="stkCategoryWrap"></div><input id="sMakeYear"><input id="chalanMfdDate"></body>', `
    var toasts = [], rendered = []; var currentUserRole = 'owner', currentUserName = 'Ram';
    var invData = [{ id: 'a', makeYear: ${THIS}, status: 'Available', model: 'M', chassis: 'C1' }, { id: 'b', makeYear: ${THIS + 1}, status: 'Available' }, { id: 'c', makeYear: ${THIS - 1}, status: 'Booked' }, { id: 'd', status: 'Sold' }];
    var hhInvData = [], chalanData = [];
    function escapeHtml(v){ return String(v == null ? '' : v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
    function toast(m, t){ toasts.push(m + (t ? '[' + t + ']' : '')); } function friendlyError(e){ return String(e); } function logActivity(){}
    function renderInvTable(){ rendered.push('inv'); } function getFilteredInv(){ return []; } function renderHHInvTable(){} function renderAllInventoryTable(){}
    ${extra}`);
  const f = installFirestore(w); load(w, 'js/chalan/chalan-data.js', ['chalanData']);
  load(w, 'js/inventory/make-year.js', ['MY_FILTER']);
  return { w, f };
}
test('a make year can be any earlier year but never a future one', () => {
  const { w } = setup(); const n = w.normalizeMakeYear;
  assert.equal(n(THIS), THIS); assert.equal(n(String(THIS - 5)), THIS - 5); assert.equal(n(2000), 2000);
  for(const bad of [THIS + 1, '2099', 1999, '', null, 'abc']) assert.equal(n(bad), null, String(bad));
  assert.match(w.makeYearHint(), new RegExp('2000 to ' + THIS));
});
test('the form boxes carry min/max, so the browser refuses a future year too', () => {
  const { w } = setup(); const el = w.document.getElementById('sMakeYear');
  assert.equal(el.max, String(THIS)); assert.equal(el.min, '2000'); assert.equal(el.value, String(THIS));
  assert.equal(w.document.getElementById('chalanMfdDate').max, String(THIS));
});
test('row display: valid year as text, future year flagged "Invalid", blank as "Not set"', () => {
  const { w } = setup();
  assert.match(w.makeYearChipHTML({ makeYear: THIS - 1 }), new RegExp('>' + (THIS - 1) + '<'));
  assert.match(w.makeYearChipHTML({ makeYear: THIS + 1 }), /Invalid/); assert.match(w.makeYearChipHTML({}), /Not set/);
  assert.ok(!/onclick/.test(w.makeYearChipHTML({ makeYear: THIS })), 'editing lives in the 3-dot menu now');
});
test('the Master banner counts missing AND future years; the pop-up refuses a future year but accepts an older one', async () => {
  const { w, f } = setup(); w.refreshMyBanner();
  assert.match(w.document.querySelector('#secInv .my-banner span').textContent, /^2 unit/);        // b (future) + d (blank)
  f.__store.set('inventory/c', { model: 'old' });
  w.openMakeYearEdit('inventory', 'c'); const inp = w.document.getElementById('myYearInput'); assert.equal(inp.max, String(THIS));
  inp.value = String(THIS + 1); w.document.querySelector('.my-btn.pri').click(); await sleep(20);
  assert.match(w.eval('toasts').slice(-1)[0], /future year is not allowed\.\[warn\]/); assert.equal(f.__store.get('inventory/c').makeYear, undefined);
  inp.value = String(THIS - 3); w.document.querySelector('.my-btn.pri').click(); await sleep(20);
  assert.equal(f.__store.get('inventory/c').makeYear, THIS - 3);
});
test('year filter is the same pill + menu as the other filters, and filters by year / "not set"', () => {
  const { w } = setup(); w.syncYearFilters();
  const wrap = w.document.getElementById('myYearWrap_inv'), menu = wrap.querySelector('.model-filter-menu');
  assert.ok(wrap.querySelector('button.model-filter-btn')); assert.equal(menu.querySelectorAll('.model-filter-option').length >= 3, true);
  wrap.querySelector('button').click(); assert.ok(!menu.classList.contains('hidden'));
  menu.querySelector(`[data-v="${THIS - 1}"]`).click();
  assert.equal(w.MY_FILTER.inv, String(THIS - 1)); assert.ok(menu.classList.contains('hidden')); assert.deepEqual(Array.from(w.eval('rendered')), ['inv']);
  assert.deepEqual(Array.from(w.eval("invData.filter(u => myYearMatch('inv', u)).map(u => u.id)")), ['c']);
});
test('stock report year card counts only units in stock', () => {
  const { w } = setup(); w.syncStockYearCards(); const t = w.document.getElementById('myStkYears').textContent.replace(/\s+/g, ' ');
  assert.match(t, new RegExp(`MY ${THIS}1`)); assert.match(t, new RegExp(`MY ${THIS - 1}1`)); assert.match(t, /Year not set1/);   // b: invalid -> "not set"; d is Sold -> excluded
});
