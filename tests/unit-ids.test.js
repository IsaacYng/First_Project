const { test } = require('node:test'); const assert = require('node:assert/strict');
const { makeWindow, load, installFirestore } = require('./_helpers');

function setup(){
  const w = makeWindow('<body></body>', `
    var invData = [], hhInvData = [], currentUserRole = 'owner', currentUserName = 'Ram';
    function toast(){} function friendlyError(e){ return (e && e.code === 'duplicate-chassis') ? e.message : String(e); } function logActivity(){}
    function escapeHtml(v){ return String(v); } function myModal(){ return { querySelector(){ return { addEventListener(){} }; } }; }`);
  const f = installFirestore(w);
  load(w, 'js/chalan/chalan-data.js', ['chalanData']);   // chalansForUnit / relinkChalansToUnit (array is mutated in place by the tests)
  load(w, 'js/core/safety-net.js', ['BK']);          // unitStamp
  load(w, 'js/inventory/unit-ids.js', ['UNIT_COLS', 'isUnitCol']);
  return { w, f };
}

test('unitDocId normalises and rejects unusable chassis', () => {
  const { w } = setup();
  assert.equal(w.unitDocId(' md2b35301tac02897 '), 'MD2B35301TAC02897');
  assert.equal(w.unitDocId('AB 12/34'), 'AB-12-34');
  for(const bad of ['', '   ', null, undefined, '.', '..', '__x__']) assert.equal(w.unitDocId(bad), null, String(bad));
});

test('createUnitDoc uses the chassis as id and blocks a second one (even in the same instant)', async () => {
  const { w, f } = setup();
  await w.createUnitDoc('inventory', { chassis: 'md2a1', model: 'Pulsar' });
  assert.ok(f.__store.has('inventory/MD2A1'));
  assert.equal(f.__store.get('inventory/MD2A1').createdBy, 'Ram');
  await assert.rejects(() => w.createUnitDoc('inventory', { chassis: 'MD2A1 ', model: 'again' }), e => e.code === 'duplicate-chassis' && /already exists in Inventory/.test(e.message));
  assert.equal([...f.__store.keys()].filter(k => k.startsWith('inventory/')).length, 1);
  await w.createUnitDoc('hh_inventory', { chassis: 'MD2A1' });           // other list = fine
  assert.ok(f.__store.has('hh_inventory/MD2A1'));
  const r = await w.createUnitDoc('inventory', { model: 'no chassis typed' });   // falls back to a random id
  assert.match(r.path, /^inventory\/auto/);
});

test('renameUnitDoc moves the document and re-links the chalans', async () => {
  const { w, f } = setup();
  await w.createUnitDoc('inventory', { chassis: 'OLD1', model: 'X', status: 'Sold' });
  f.__store.set('chalans/c1', { unitId: 'OLD1', chassis: 'OLD1' });
  w.chalanData.push({ id: 'c1', unitId: 'OLD1', chassis: 'OLD1' });
  await w.renameUnitDoc('inventory', 'OLD1', { chassis: 'new-2', model: 'X' }, 'OLD1');
  assert.ok(!f.__store.has('inventory/OLD1')); assert.equal(f.__store.get('inventory/NEW-2').status, 'Sold');   // old fields kept
  assert.equal(f.__store.get('chalans/c1').unitId, 'NEW-2');
  await w.createUnitDoc('inventory', { chassis: 'TAKEN' });
  await assert.rejects(() => w.renameUnitDoc('inventory', 'NEW-2', { chassis: 'taken' }, 'NEW-2'), e => e.code === 'duplicate-chassis');
  assert.ok(f.__store.has('inventory/NEW-2'), 'a refused rename leaves the unit where it was');
});

test('one-time conversion: plans, skips conflicts, moves units and keeps chalans linked', async () => {
  const { w, f } = setup();
  f.__store.set('inventory/rand1', { chassis: 'ch-1', model: 'A', sn: 1 });
  f.__store.set('inventory/rand2', { chassis: 'CH-2', model: 'B', sn: 2 });
  f.__store.set('inventory/CH-3', { chassis: 'CH-3', model: 'already', sn: 3 });
  f.__store.set('inventory/rand4', { chassis: 'ch-3', model: 'dup of CH-3', sn: 4 });      // conflict -> skipped
  f.__store.set('hh_inventory/rand5', { chassis: '', model: 'no chassis' });                // skipped
  f.__store.set('hh_inventory/rand6', { chassis: 'ch-1', model: 'A in HH' });               // same chassis, other list -> fine
  f.__store.set('chalans/k1', { unitId: 'rand1', chassis: 'CH-1' });
  w.chalanData.push({ id: 'k1', unitId: 'rand1', chassis: 'CH-1' });
  const p = await w.planUnitIdConversion();
  assert.deepEqual(Array.from(p.plan, x => x.col + ':' + x.key).sort(), ['hh_inventory:CH-1', 'inventory:CH-1', 'inventory:CH-2']);
  assert.equal(p.already, 1); assert.deepEqual(Array.from(p.skipped, s => s.reason).sort(), ['another unit already uses this chassis', 'no chassis number']);
  await w.runUnitIdConversion(p.plan);
  assert.ok(f.__store.has('inventory/CH-1') && f.__store.has('inventory/CH-2') && !f.__store.has('inventory/rand1'));
  assert.equal(f.__store.get('inventory/CH-1').sn, 1); assert.ok(f.__store.has('inventory/rand4'), 'conflicting unit untouched');
  assert.equal(f.__store.get('chalans/k1').unitId, 'CH-1');
  assert.equal(f.__store.get('inventory/CH-1').updatedBy, undefined, 'a housekeeping move is not an "edit"');
});
