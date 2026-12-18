/* ==========================================================================
   js/chalan/chalan-data.js
   Chalan data state, loadChalans, retention purge
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══ DELIVERY CHALAN ═══ */
let currentChalanUnitId = null;

let chalanData = [];

let chalanUnsub = null;

/* ── Which chalan(s) belong to a unit? ─────────────────────────────────────
   A transfer between Inventory and HH Inventory creates a NEW document (new id), so a chalan's
   `unitId` goes stale. The chassis number never changes, so it is the second key. */
function chalanChassisKey(v){ return String(v == null ? '' : v).trim().toUpperCase(); }
function chalansForUnit(unit){
  if(!unit) return [];
  const ck = chalanChassisKey(unit.chassis);
  return chalanData.filter(c => (unit.id && c.unitId === unit.id) || (ck && chalanChassisKey(c.chassis) === ck));
}
// chalanData is newest-first, so the first match is the latest chalan; an exact id match wins over a chassis match.
function findChalanForUnit(unitId, col){
  const list = col === 'hh_inventory' ? hhInvData : invData;
  const unit = list.find(x => x.id === unitId);
  return chalanData.find(c => c.unitId === unitId) || chalansForUnit(unit)[0] || null;
}
// After a transfer: point the unit's chalan(s) at the new document.
async function relinkChalansToUnit(oldId, chassis, newId){
  try{
    const hits = chalansForUnit({ id: oldId, chassis }).filter(c => c.unitId !== newId);
    for(const c of hits) await updateDoc(doc(db, 'chalans', c.id), { unitId: newId });
  }catch(e){ console.warn('relinkChalansToUnit failed (the chassis match still finds the chalan)', e); }
}

const CHALAN_RETENTION_DAYS = 365;

function loadChalans(){
  if(chalanUnsub) chalanUnsub();
  chalanUnsub = onSnapshot(query(collection(db,"chalans"), orderBy('createdAt','desc')), snap=>{
    chalanData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markDashReady('chalans');
    markPageReady('pg_chalans');
    purgeExpiredChalans();
    renderChalanTable();
    updateStorageOverview();
    if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
    if(document.getElementById('secCustomers')?.classList.contains('active')) renderCustomersPage();
  }, err=>console.error('chalans listener failed', err));
}

// Same silent-cleanup pattern as Activity Log/Trash — a year of chalan
// history is plenty for day-to-day review, and this keeps the record from
// growing forever. Straight delete, not routed through Trash — a chalan by
// itself isn't something anyone would need to "undo" a year later.
async function purgeExpiredChalans(){
  const cutoff = Date.now() - CHALAN_RETENTION_DAYS*24*60*60*1000;
  const expired = chalanData.filter(c=>{
    const at = c.createdAt?.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
    return at.getTime() < cutoff;
  });
  for(const c of expired){
    try{ await deleteDoc(doc(db,'chalans',c.id)); }catch(e){ console.error('chalan purge failed', e); }
  }
}
