/* ==========================================================================
   js/inventory/unit-ids.js — the chassis number IS the unit's document id
   • A unit's document id = its normalised chassis number (e.g. MD2B35301TAC02897), so
       – the same chassis can't be added twice in one list (even by two people at once),
       – the id no longer changes when you transfer Inventory <-> HH, so chalan links stay valid,
       – the Make-Year / chalan / trash links all point at something stable.
   • New units use it automatically. Old units keep their random ids until a Master runs the
     one-time conversion (banner on Inventory / HH Inventory; asks for a backup first).
   • Editing a chassis number moves the document (renameUnitDoc) and re-links its chalans.
   ========================================================================== */
'use strict';
const UNIT_COLS = ['inventory', 'hh_inventory'];
const isUnitCol = col => UNIT_COLS.includes(col);
const unitColLabel = col => col === 'hh_inventory' ? 'HH Inventory' : 'Inventory';

// Chassis -> a legal Firestore document id (or null when there is nothing usable).
function unitDocId(chassis){
  let k = String(chassis == null ? '' : chassis).trim().toUpperCase().replace(/[\s/\\]+/g, '-');
  if(!k || k === '.' || k === '..' || /^__.*__$/.test(k) || k.length > 200) return null;
  return k;
}
function offlineError(e){
  if(e && (e.code === 'unavailable' || e.code === 'failed-precondition' || /offline|network|unavailable/i.test(e.message || ''))){
    const o = new Error('No internet connection — nothing was saved. Reconnect and try again.'); o.code = 'offline'; return o;
  }
  return e;
}
function duplicateChassisError(chassis, col){
  const e = new Error('Chassis ' + String(chassis).trim() + ' already exists in ' + unitColLabel(col) + '.');
  e.code = 'duplicate-chassis'; return e;
}

// Create a unit; throws `duplicate-chassis` if that chassis already has a document in this list.
async function createUnitDoc(col, payload){
  const id = unitDocId(payload.chassis);
  const data = { ...payload, ...unitStamp(true) };
  if(!id) return addDoc(collection(db, col), data);                // no chassis typed -> old behaviour (random id)
  const ref = doc(db, col, id);
  try{
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      if(snap.exists()) throw duplicateChassisError(payload.chassis, col);
      tx.set(ref, data);
    });
  }catch(e){ throw offlineError(e); }
  return ref;
}

// The chassis was edited on a chassis-keyed unit: move the document to the new id and re-link its chalans.
async function renameUnitDoc(col, oldId, changes, oldChassis){
  const newId = unitDocId(changes.chassis);
  if(!newId || newId === oldId){ await updateDoc(doc(db, col, oldId), changes); return doc(db, col, oldId); }
  const oldRef = doc(db, col, oldId), newRef = doc(db, col, newId);
  try{
    await runTransaction(db, async tx => {
      const [o, n] = [await tx.get(oldRef), await tx.get(newRef)];
      if(!o.exists()) throw new Error('That unit no longer exists.');
      if(n.exists()) throw duplicateChassisError(changes.chassis, col);
      tx.set(newRef, { ...o.data(), ...changes, ...unitStamp(false) });
      tx.delete(oldRef);
    });
  }catch(e){ throw offlineError(e); }
  await relinkChalansToUnit(oldId, oldChassis, newId);
  return newRef;
}

/* ───────── one-time conversion of old (random-id) units ───────── */
async function planUnitIdConversion(){
  const plan = [], skipped = []; let already = 0;
  for(const col of UNIT_COLS){
    const snap = await getDocs(collection(db, col));
    const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    const taken = new Set(docs.map(d => d.id)), planned = new Set();
    docs.forEach(d => {
      const key = unitDocId(d.chassis);
      if(!key){ skipped.push({ col, id: d.id, model: d.model, reason: 'no chassis number' }); return; }
      if(d.id === key){ already++; return; }
      if(taken.has(key) || planned.has(key)){ skipped.push({ col, id: d.id, model: d.model, chassis: d.chassis, reason: 'another unit already uses this chassis' }); return; }
      planned.add(key); plan.push({ col, id: d.id, key, data: d });
    });
  }
  return { plan, skipped, already };
}
// A Firestore batch holds at most 500 operations; each unit costs 2 (set + delete) + 1 per chalan to re-link.
function chunkPlanByOps(plan, maxOps = 400){
  const chunks = []; let cur = [], ops = 0;
  plan.forEach(p => {
    const cost = 2 + chalansForUnit({ id: p.id, chassis: p.data.chassis }).length;
    if(cur.length && ops + cost > maxOps){ chunks.push(cur); cur = []; ops = 0; }
    cur.push(p); ops += cost;
  });
  if(cur.length) chunks.push(cur);
  return chunks;
}
async function runUnitIdConversion(plan, onProgress){
  window.__noStamp = true;                                         // a housekeeping move is not somebody's "edit"
  let done = 0;
  try{
    for(const chunk of chunkPlanByOps(plan)){
      const batch = writeBatch(db);
      chunk.forEach(p => {
        const { id, ...rest } = p.data;
        batch.set(doc(db, p.col, p.key), rest);
        chalansForUnit({ id: p.id, chassis: p.data.chassis }).forEach(c => batch.update(doc(db, 'chalans', c.id), { unitId: p.key }));
        batch.delete(doc(db, p.col, p.id));
      });
      await batch.commit();
      done += chunk.length; if(onProgress) onProgress(done, plan.length);
    }
  }finally{ window.__noStamp = false; }
}
window.convertUnitIds = async function(){
  if(typeof currentUserRole === 'undefined' || currentUserRole !== 'owner') return toast('Only a Master ID can do this.', 'err');
  let p; try{ p = await planUnitIdConversion(); }catch(e){ return toast('Could not read the units: ' + friendlyError(e), 'err'); }
  if(!p.plan.length) return toast(p.skipped.length ? 'Nothing can be converted — see the skipped list in the console.' : 'All units already use chassis ids.');
  if(p.skipped.length) console.warn('Unit id conversion — skipped:', p.skipped);
  const skippedHtml = p.skipped.length ? `<div class="my-sub" style="margin-top:8px"><b>${p.skipped.length}</b> unit(s) are skipped (no chassis number or a duplicate chassis) — fix those by hand.</div>` : '';
  myModal({
    title: 'Use chassis numbers as unit ids',
    bodyHTML: `<div class="my-sub"><b>${p.plan.length}</b> unit(s) will move to their chassis id (${p.already} already done). Chalans stay linked automatically.</div>${skippedHtml}
      <button type="button" class="my-btn" id="uidBackupBtn" style="margin-top:12px">Download a backup first</button>
      <label class="my-check"><input type="checkbox" id="uidBackupOk"> I have downloaded a fresh backup</label>`,
    okText: 'Convert ' + p.plan.length + ' unit(s)',
    onOk: async o => {
      if(!o.querySelector('#uidBackupOk').checked){ toast('Tick the box once your backup is downloaded.', 'warn'); return false; }
      await runUnitIdConversion(p.plan, (n, t) => toast('Converted ' + n + ' / ' + t + '…'));
      logActivity('Unit ids converted', 'inventory', { model: p.plan.length + ' unit(s) now use chassis ids' });
      toast(p.plan.length + ' unit(s) converted.');
    }
  }).querySelector('#uidBackupBtn').addEventListener('click', () => window.downloadFullBackup());
};
function refreshIdBanner(){
  const need = (typeof invData !== 'undefined' ? invData : []).concat(typeof hhInvData !== 'undefined' ? hhInvData : [])
    .filter(u => { const k = unitDocId(u.chassis); return k && u.id !== k; }).length;
  const owner = typeof currentUserRole !== 'undefined' && currentUserRole === 'owner';
  ['secInv', 'secHHInv'].forEach(secId => {
    const sec = document.getElementById(secId); if(!sec) return;
    let b = sec.querySelector('.uid-banner');
    if(!(need > 0 && owner)){ if(b) b.remove(); return; }
    if(!b){
      b = document.createElement('div'); b.className = 'my-banner uid-banner';
      b.innerHTML = '<i class="fas fa-fingerprint"></i><span></span><button type="button" onclick="convertUnitIds()">Convert</button>';
      sec.insertBefore(b, sec.firstChild);
    }
    b.querySelector('span').textContent = need + ' unit(s) still use old random ids. Convert them to chassis ids to block duplicate chassis numbers.';
  });
}
setInterval(() => { if(!document.hidden) refreshIdBanner(); }, 4000);
