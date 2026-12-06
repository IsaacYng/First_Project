/* ==========================================================================
   js/core/audit-helpers.js
   Signed-in user vars + moveToTrash() / logActivity() audit helpers
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Who's doing it — used by the Trash / Activity Log so every delete,
   sale, and restore is attributed to whoever was signed in at the time. ─── */
let currentUserEmail = '';

let currentUserName = 'Admin';

// Moves a doc's data into the `trash` collection (7-day recovery window)
// before it gets removed from its live collection. Never blocks/throws the
// caller's delete flow — if trash-saving fails, the delete still proceeds,
// it just won't be recoverable.
async function moveToTrash(colName, id, data){
  try{
    const { id:_ignore, ...rest } = data || {};
    await addDoc(collection(db,'trash'), {
      originalCollection: colName,
      originalId: id,
      data: rest,
      deletedAt: new Date(),
      deletedBy: currentUserEmail || currentUserName || 'Unknown'
    });
  }catch(e){ console.error('moveToTrash failed', e); }
}

// Activity log — a lightweight audit trail: who deleted / sold / restored
// what, and when. Never blocks the caller if logging fails.
async function logActivity(action, colName, info, byOverride){
  try{
    await addDoc(collection(db,'activity_log'), {
      action, collection: colName,
      model: info?.model || info?.name || info?.title || '',
      chassis: info?.chassis || '',
      sn: info?.sn ?? '',
      customerName: info?.customerName || '',
      by: byOverride || currentUserEmail || currentUserName || 'Unknown',
      at: new Date()
    });
  }catch(e){ console.error('logActivity failed', e); }
}
