const { test } = require('node:test'); const assert = require('node:assert/strict');
const { makeWindow, load, sleep, installFirestore } = require('./_helpers');

function setup({ role = 'owner', html = '<body><div id="secDashboard"></div><div id="secStorage"></div></body>' } = {}){
  const w = makeWindow(html, `
    var currentUserRole = '${role}', currentUserName = 'Ram';
    var auth = { currentUser: { uid: 'u1', email: 'ram@x.np' } };
    function toast(){} function friendlyError(e){ return String(e); } function escapeHtml(v){ return String(v); } function downloadFullBackup(){}`);
  const f = installFirestore(w);
  w.eval('window.getDoc = window.getDoc;');
  load(w, 'js/core/safety-net.js', ['BK']);
  return { w, f };
}
const errors = f => [...f.__store.entries()].filter(([k]) => k.startsWith('client_errors/')).map(([, v]) => v);
const fire = (w, message, file = '/js/app.js', line = 7) => w.dispatchEvent(new w.ErrorEvent('error', { message, filename: w.location.origin + file, lineno: line, colno: 1 }));

test('error log: records an uncaught error with who / where / which build', async () => {
  const { w, f } = setup();
  w.document.body.insertAdjacentHTML('beforeend', '<div class="sec-panel active" id="secInv"></div>');
  fire(w, 'x is not a function'); await sleep(20);
  const [e] = errors(f);
  assert.equal(e.message, 'x is not a function'); assert.equal(e.user, 'Ram'); assert.equal(e.uid, 'u1');
  assert.equal(e.page, 'secInv'); assert.equal(e.source, '/js/app.js'); assert.equal(e.line, 7); assert.ok(e.at instanceof Date || e.at);
});
test('error log: ignores browser noise, de-duplicates, a burst is bounded and a session is capped at 20', async () => {
  const { w, f } = setup();
  fire(w, 'ResizeObserver loop limit exceeded'); fire(w, 'Script error.');
  fire(w, 'same bug'); fire(w, 'same bug');
  await sleep(30);
  let msgs = errors(f).map(e => e.message);
  assert.ok(!msgs.some(m => /ResizeObserver|Script error/.test(m)));
  assert.equal(msgs.filter(m => m === 'same bug').length, 1);
  for(let i = 0; i < 40; i++) fire(w, 'burst ' + i, '/js/a.js', i);          // one tight burst: only the newest few are kept
  await sleep(60);
  assert.ok(errors(f).length <= 12, 'burst bounded, got ' + errors(f).length);
  for(let round = 0; round < 3; round++){ for(let i = 0; i < 8; i++) fire(w, `late ${round}-${i}`, '/js/b.js', round * 10 + i); await sleep(40); }
  assert.equal(errors(f).length, 20, 'never more than 20 per session');
});
test('error log: a failed promise is logged too, and nothing is sent when signed out', async () => {
  const { w, f } = setup();
  const p = new w.Event('unhandledrejection'); p.reason = new Error('promise blew up'); w.dispatchEvent(p); await sleep(20);
  assert.equal(errors(f)[0].message, 'promise blew up'); assert.equal(errors(f)[0].kind, 'promise');
  const out = setup(); out.w.eval('auth = { currentUser: null }'); fire(out.w, 'while signed out'); await sleep(20);
  assert.equal(errors(out.f).length, 0);
});

test('edit stamps: unit writes get updatedBy/updatedAt, other collections are left alone', async () => {
  const { w, f } = setup();
  await w.setDoc(w.doc(w.db, 'inventory', 'A'), { status: 'Available' });
  await w.updateDoc(w.doc(w.db, 'inventory', 'A'), { status: 'Sold' });
  assert.equal(f.__store.get('inventory/A').updatedBy, 'Ram'); assert.ok(f.__store.get('inventory/A').updatedAt);
  await w.setDoc(w.doc(w.db, 'chalans', 'c'), { x: 1 }); assert.equal(f.__store.get('chalans/c').updatedBy, undefined);
  const r = await w.addDoc(w.collection(w.db, 'hh_inventory'), { model: 'M' }); assert.equal(f.__store.get(r.path).createdBy, 'Ram');
  const b = w.writeBatch(); b.update(w.doc(w.db, 'inventory', 'A'), { area: 'Showroom' }); b.set(w.doc(w.db, 'hh_inventory', 'B'), { m: 1 }); await b.commit();
  assert.equal(f.__store.get('hh_inventory/B').updatedBy, 'Ram'); assert.equal(f.__store.get('inventory/A').area, 'Showroom');
  w.__noStamp = true; await w.updateDoc(w.doc(w.db, 'inventory', 'A'), { area: 'Workshop', updatedAt: undefined });
  w.eval('delete window.__noStamp');
});
test('edit stamps: lastEditLabel / timeAgo wording', () => {
  const { w } = setup(); const ago = ms => new Date(Date.now() - ms);
  assert.equal(w.lastEditLabel({}), ''); assert.equal(w.lastEditLabel({ updatedBy: 'Ram' }), '');
  assert.equal(w.lastEditLabel({ updatedBy: 'Sita', updatedAt: ago(5 * 60e3) }), 'Last edit: Sita · 5 min ago');
  assert.equal(w.timeAgo(ago(3 * 3600e3)), '3 h ago'); assert.equal(w.timeAgo(ago(26 * 3600e3)), 'yesterday'); assert.equal(w.timeAgo(ago(9 * 86400e3)), '9 days ago');
});

test('backup reminder: banner for Master when the last backup is missing / 7+ days old; gone after a backup', async () => {
  const { w, f } = setup();
  w.BK.loaded = true; w.BK.info = {}; w.renderBackupReminder();
  let b = w.document.getElementById('backupReminder'); assert.ok(b && b.classList.contains('is-red')); assert.match(b.textContent, /No backup/);
  w.BK.info = { lastBackupAt: new Date(Date.now() - 3 * 86400e3) }; w.renderBackupReminder(); assert.equal(w.document.getElementById('backupReminder'), null, '3 days: quiet');
  w.BK.info = { lastBackupAt: new Date(Date.now() - 9 * 86400e3) }; w.renderBackupReminder(); b = w.document.getElementById('backupReminder');
  assert.ok(b && !b.classList.contains('is-red')); assert.match(b.textContent, /9 days ago/);
  w.BK.info = { lastBackupAt: new Date(Date.now() - 15 * 86400e3) }; w.renderBackupReminder(); assert.ok(w.document.getElementById('backupReminder').classList.contains('is-red'));
  await w.recordBackupDone();
  assert.equal(w.document.getElementById('backupReminder'), null); assert.ok(f.__store.get('settings/backup').lastBackupAt);
});
test('backup reminder: staff never see it', () => {
  const { w } = setup({ role: 'staff' }); w.BK.loaded = true; w.BK.info = {}; w.renderBackupReminder();
  assert.equal(w.document.getElementById('backupReminder'), null);
});
