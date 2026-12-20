// One test per real bug found in the post-publish review — each fails on the old code.
const { test } = require('node:test'); const assert = require('node:assert/strict');
const { makeWindow, load, sleep, installFirestore, read } = require('./_helpers');

function setup(extraDom = ''){
  const w = makeWindow('<body>' + extraDom + '</body>', `
    var invData = [], hhInvData = [], currentUserRole = 'owner', currentUserName = 'Ram';
    var auth = { currentUser: { uid: 'u1', email: 'ram@x.np' } }; var toasts = [];
    function toast(m, t){ toasts.push(m); } function friendlyError(e){ return (e && (e.code === 'duplicate-chassis' || e.code === 'offline')) ? e.message : String(e); }
    function logActivity(){} function escapeHtml(v){ return String(v); } function downloadFullBackup(){}`);
  const f = installFirestore(w);
  load(w, 'js/chalan/chalan-data.js', ['chalanData']); load(w, 'js/core/safety-net.js', ['BK']);
  load(w, 'js/inventory/make-year.js', []); load(w, 'js/inventory/unit-ids.js', ['UNIT_COLS', 'isUnitCol']);
  return { w, f };
}

test('BUG: the real <input type="date"> stayed visible beside the styled date picker', () => {
  const css = read('css/theme/drive-style.css');
  assert.match(css, /\.dp-wrap\s*>\s*input\[type="date"\]\s*\{[^}]*opacity:\s*0[^}]*pointer-events:\s*none/);
});

test('BUG: renumbering S.N (writes { sn } only) was stamped as "Last edit" on every shifted unit', async () => {
  const { w, f } = setup();
  f.__store.set('inventory/A', { sn: 7, model: 'M' });
  await w.updateDoc(w.doc(w.db, 'inventory', 'A'), { sn: 6 });
  assert.equal(f.__store.get('inventory/A').updatedBy, undefined, 'sn-only update is housekeeping');
  const b = w.writeBatch(); b.update(w.doc(w.db, 'inventory', 'A'), { sn: 5 }); await b.commit();
  assert.equal(f.__store.get('inventory/A').updatedBy, undefined);
  await w.updateDoc(w.doc(w.db, 'inventory', 'A'), { sn: 4, status: 'Sold' });               // a real edit that also touches sn
  assert.equal(f.__store.get('inventory/A').updatedBy, 'Ram');
});

test('BUG: filling Make Year on 200 old units stamped all of them as just edited by the Master', async () => {
  const { w, f } = setup('<div id="secInv"></div>');
  f.__store.set('inventory/A', { chassis: 'A', model: 'x' }); f.__store.set('hh_inventory/B', { chassis: 'B', model: 'y' });
  await w.fillMakeYearForOldUnits();                                          // opens the confirm pop-up
  w.document.querySelector('.my-btn.pri').click(); await sleep(30);
  assert.equal(f.__store.get('inventory/A').makeYear, new Date().getFullYear());
  assert.equal(f.__store.get('inventory/A').updatedBy, undefined); assert.equal(f.__store.get('hh_inventory/B').updatedBy, undefined);
  assert.ok(!w.__noStamp, 'the switch is turned off again afterwards');
});

test('BUG: the id conversion could exceed Firestore\'s 500-operations-per-batch limit', async () => {
  const { w, f } = setup();
  // 3 units; two of them have 300 chalans each: chunking by unit count (100 per batch) would send ~606 operations in ONE batch
  for(let i = 1; i <= 3; i++) f.__store.set('inventory/r' + i, { chassis: 'CH' + i, model: 'M' });
  for(const [u, ch] of [['r1', 'CH1'], ['r2', 'CH2']]) for(let c = 0; c < 300; c++){ const rec = { id: u + 'k' + c, unitId: u, chassis: ch }; w.chalanData.push(rec); f.__store.set('chalans/' + rec.id, { ...rec }); }
  const p = await w.planUnitIdConversion();
  const chunks = w.chunkPlanByOps(p.plan, 400);
  assert.ok(chunks.length >= 2, 'split into several batches'); assert.ok(chunks.every(c => c.length > 0));
  let maxOps = 0; const realBatch = w.writeBatch;
  w.writeBatch = () => { const b = realBatch(); let n = 0; for(const k of ['set', 'update', 'delete']){ const o = b[k]; b[k] = (...a) => { n++; maxOps = Math.max(maxOps, n); return o(...a); }; } return b; };
  await w.runUnitIdConversion(p.plan);
  assert.ok(maxOps <= 450, 'largest batch had ' + maxOps + ' operations');
  assert.ok(f.__store.has('inventory/CH1') && f.__store.has('inventory/CH3') && f.__store.get('chalans/r1k299').unitId === 'CH1' && f.__store.get('chalans/r2k0').unitId === 'CH2');
});

test('BUG: adding a unit while offline gave a cryptic error (transactions need a connection)', async () => {
  const { w } = setup();
  w.runTransaction = async () => { throw Object.assign(new Error('Failed to get document because the client is offline.'), { code: 'unavailable' }); };
  await assert.rejects(() => w.createUnitDoc('inventory', { chassis: 'OFF1' }), e => e.code === 'offline' && /No internet connection/.test(w.friendlyError(e)));
  await assert.rejects(() => w.renameUnitDoc('inventory', 'A', { chassis: 'B' }, 'A'), e => e.code === 'offline');
});
