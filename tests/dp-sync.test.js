const { test } = require('node:test'); const assert = require('node:assert/strict');
const { makeWindow, read } = require('./_helpers');
// DP Allocations: the make year in the form follows the loaded unit, unless the user typed one.
test('DP form follows a Make Year edited in Inventory, but never overwrites a hand-typed year', () => {
  const src = read('js/tools/dp-allocations.js');
  const fn = src.slice(src.indexOf('function syncDpMakeYearFromInventory'), src.indexOf('function applyChassisData'));
  const w = makeWindow('<body><input id="makeYearInput"><input id="manualChassis"></body>');
  w.eval(`var invList = [{ id: 'a', chassis: 'MD2B35301TAC02897', makeYear: 2026 }], hhInvList = [];
    function allInventoryRecords(){ return [...invList, ...hhInvList]; }
    function normalizeMakeYear(v){ const n = parseInt(String(v == null ? '' : v), 10); return (n >= 2000 && n <= 2026) ? n : null; }` + fn);
  const my = w.document.getElementById('makeYearInput'), ch = w.document.getElementById('manualChassis');
  ch.value = 'md2b35301tac02897'; my.value = '2025';
  w.eval('invList[0].makeYear = 2024; syncDpMakeYearFromInventory()'); assert.equal(my.value, '2024');
  my.dataset.touched = '1'; my.value = '2020'; w.eval('invList[0].makeYear = 2026; syncDpMakeYearFromInventory()'); assert.equal(my.value, '2020');
  my.dataset.touched = ''; ch.value = 'OTHER'; w.eval('syncDpMakeYearFromInventory()'); assert.equal(my.value, '2020');
});
