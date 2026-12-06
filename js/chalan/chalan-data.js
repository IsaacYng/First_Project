/* ==========================================================================
   js/chalan/chalan-data.js
   Chalan data state, loadChalans, retention purge
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══ DELIVERY CHALAN ═══ */
let currentChalanUnitId = null;

let chalanData = [];

let chalanUnsub = null;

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
