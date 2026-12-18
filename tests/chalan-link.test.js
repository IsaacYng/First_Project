const { test } = require('node:test'); const assert = require('node:assert/strict');
const { makeWindow, load, installFirestore } = require('./_helpers');
function setup(){
  const w = makeWindow('<body></body>', `var invData = [{ id: 'NEW1', chassis: 'md2b35301tac02897 ' }], hhInvData = [{ id: 'HH9', chassis: 'MD2HH0001' }];`);
  const f = installFirestore(w); load(w, 'js/chalan/chalan-data.js', ['chalanData']);
  w.chalanData.push({ id: 'c3', unitId: 'GONE', chassis: 'MD2B35301TAC02897', chalanNo: 'CH-3' }, { id: 'c2', unitId: 'HH9', chassis: 'MD2HH0001', chalanNo: 'CH-2' }, { id: 'c1', unitId: 'GONE', chassis: 'MD2B35301TAC02897', chalanNo: 'CH-1' });
  ['c1', 'c2', 'c3'].forEach(id => f.__store.set('chalans/' + id, { ...w.chalanData.find(c => c.id === id) }));
  return { w, f };
}
test('a unit finds its chalan by id OR chassis (transfers change the id, not the chassis)', () => {
  const { w } = setup();
  assert.equal(w.findChalanForUnit('NEW1', 'inventory').chalanNo, 'CH-3');       // stale unitId, matched by chassis, newest first
  assert.equal(w.findChalanForUnit('HH9', 'hh_inventory').chalanNo, 'CH-2');     // exact id
  assert.equal(w.findChalanForUnit('nope', 'inventory'), null);
});
test('after a transfer the chalans are re-pointed once and then left alone', async () => {
  const { w, f } = setup();
  await w.relinkChalansToUnit('GONE', 'MD2B35301TAC02897', 'NEW1');
  assert.equal(f.__store.get('chalans/c3').unitId, 'NEW1'); assert.equal(f.__store.get('chalans/c1').unitId, 'NEW1'); assert.equal(f.__store.get('chalans/c2').unitId, 'HH9');
});
