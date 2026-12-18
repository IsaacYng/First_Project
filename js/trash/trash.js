/* ==========================================================================
   js/trash/trash.js
   Trash — soft-delete recovery, auto-archive, restore / empty
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   TRASH — soft-delete recovery. Every delete (single, bulk, clear-all)
   copies the record here first; items older than 7 days are purged
   automatically the next time the Trash list loads.
   ═══════════════════════════════════════════════════════════════════════ */
let trashData = [];

let trashUnsub = null;

const TRASH_RETENTION_DAYS = 7;

function loadTrash(){
  if(trashUnsub) trashUnsub();
  trashUnsub = onSnapshot(collection(db,"trash"), snap=>{
    trashData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_trash');
    purgeExpiredTrash();
    renderTrashTable();
    const navCount = document.getElementById('trashNavCount');
    if(navCount){
      if(trashData.length){ navCount.textContent = trashData.length; navCount.classList.remove('hidden'); }
      else navCount.classList.add('hidden');
    }
  }, err=>console.error('trash listener failed', err));
}

// Silent cleanup — anything past the retention window is gone for good.
// Restoring the original record is never possible after this runs.
async function purgeExpiredTrash(){
  const cutoff = Date.now() - TRASH_RETENTION_DAYS*24*60*60*1000;
  const expired = trashData.filter(t=>{
    const at = t.deletedAt?.toDate ? t.deletedAt.toDate() : new Date(t.deletedAt);
    return at.getTime() < cutoff;
  });
  for(const t of expired){
    try{
      await deleteDoc(doc(db,'trash',t.id));
    }catch(e){ console.error('purge failed', e); }
  }
}

const SOLD_UNIT_ARCHIVE_DAYS = 365; // ~12 months

// Sold units older than 12 months move to Trash automatically — same 7-day
// recovery window as any manual delete (purgeExpiredTrash above handles
// the "not restored in time -> gone for good" half of this on its own,
// nothing extra needed here). Keeps Live Inventory from slowly filling up
// with units that finished their business months ago, without losing the
// record outright — it's just sitting in Trash instead of center stage.
async function autoArchiveOldSoldUnits(){
  try{
    const cutoff = Date.now() - SOLD_UNIT_ARCHIVE_DAYS*24*60*60*1000;
    // Sold units stay in whichever inventory they were sold from (HH Sold units no longer jump to
    // showroom Inventory), so both collections get the same 12-month sweep.
    for(const col of ['inventory','hh_inventory']){
      const snap = await getDocs(query(collection(db,col), where('status','==','Sold')));
      const stale = snap.docs
        .map(d=>({id:d.id, ...d.data()}))
        .filter(u=>{
          const soldAt = u.soldAt?.toDate ? u.soldAt.toDate() : (u.soldAt ? new Date(u.soldAt) : null);
          return soldAt && soldAt.getTime() < cutoff;
        });
      if(!stale.length) continue;
      for(const u of stale){
        await moveToTrash(col, u.id, u);
        await deleteDoc(doc(db,col, u.id));
      }
      const names = stale.slice(0,5).map(u=>u.model||'Unit').join(', ') + (stale.length>5 ? ` +${stale.length-5} more` : '');
      // Logged rather than just toasted — a Master ID sees this in their notification feed
      // regardless of which staff member's login happened to trigger the sweep.
      logActivity('Auto-Archived', col, { model: `${stale.length} sold unit(s) — ${names}` });
      toast(`${stale.length} Sold unit${stale.length!==1?'s':''} (12+ months old) moved to Trash: ${names}`, 'warn');
    }
  }catch(e){ console.error('autoArchiveOldSoldUnits failed', e); }
}

const HH_MELA_EXPIRE_DAYS = 7;

// 7 days after a mela/event's endDate, any HH Inventory unit still sitting
// as Available and tagged to that mela moves to Trash on its own — stock
// that didn't sell at an event isn't meant to linger under that event's
// name indefinitely once it's long over. Sold units are untouched here
// (they stay in HH Inventory as Sold and are archived after 12 months by
// autoArchiveOldSoldUnits above) and Booked/HHSales/HHHide are left alone too —
// only stock still genuinely sitting Available. Uses fresh reads rather
// than the local events/hhInvData arrays, since those come from listeners
// that may not have delivered their first snapshot yet at login time.
async function autoDeleteExpiredMelaStock(){
  try{
    const [eventsSnap, hhSnap] = await Promise.all([
      getDocs(collection(db,'events')),
      getDocs(query(collection(db,'hh_inventory'), where('status','==','Available')))
    ]);
    const now = Date.now();
    const expiredNames = new Set(
      eventsSnap.docs.map(d=>d.data())
        .filter(ev=>{
          if(!ev.endDate) return false;
          const end = new Date(ev.endDate); end.setHours(23,59,59,999);
          return (now - end.getTime()) > HH_MELA_EXPIRE_DAYS*24*60*60*1000;
        })
        .map(ev=>(ev.title||'').trim().toLowerCase())
        .filter(Boolean)
    );
    if(!expiredNames.size) return;
    const stale = hhSnap.docs
      .map(d=>({id:d.id, ...d.data()}))
      .filter(u=> expiredNames.has((u.eventName||'').trim().toLowerCase()));
    if(!stale.length) return;
    for(const u of stale){
      await moveToTrash('hh_inventory', u.id, u);
      await deleteDoc(doc(db,'hh_inventory', u.id));
    }
    const names = stale.slice(0,5).map(u=>u.model||'Unit').join(', ') + (stale.length>5 ? ` +${stale.length-5} more` : '');
    logActivity('Auto-Archived', 'hh_inventory', { model: `${stale.length} unsold mela unit(s) — ${names}` });
    toast(`${stale.length} unsold unit${stale.length!==1?'s':''} from an ended mela moved to Trash: ${names}`, 'warn');
  }catch(e){ console.error('autoDeleteExpiredMelaStock failed', e); }
}

function daysLeft(deletedAt){
  const at = deletedAt?.toDate ? deletedAt.toDate() : new Date(deletedAt);
  const diffDays = TRASH_RETENTION_DAYS - Math.floor((Date.now()-at.getTime())/(24*60*60*1000));
  return Math.max(0, diffDays);
}

const TRASH_LABELS = { inventory:'Inventory', hh_inventory:'HH Inventory', bikes:'Price List', finance_schemes:'Finance Scheme', accessories:'Accessory', profiles:'Team', events:'Event', documents:'Document', important_info:'Important Info', chalans:'Chalan Records', model_aliases:'Model Aliases' };

function renderTrashTable(){
  const tbody = document.getElementById('trashTableBody');
  if(!tbody) return;
  if(!isPageReady('pg_trash')){ renderTableSkeleton('trashTableBody', 6, 5); ensurePageReadyTimeout('pg_trash', renderTrashTable); return; }
  document.getElementById('trashCount').textContent = trashData.length+' item'+(trashData.length!==1?'s':'');
  const isMaster = currentUserRole === 'owner';
  const emptyBtn = document.getElementById('emptyTrashBtn');
  if(emptyBtn){ emptyBtn.classList.toggle('hidden', !isMaster); emptyBtn.classList.toggle('flex', isMaster); }
  if(!trashData.length){
    tbody.innerHTML = `<tr><td colspan="6"><div class="py-12 text-center text-slate-400"><i class="fas fa-trash-can text-3xl opacity-25 block mb-2"></i><p class="text-sm">Trash is empty.</p></div></td></tr>`;
    return;
  }
  const sorted = [...trashData].sort((a,b)=>{
    const ta = a.deletedAt?.toDate ? a.deletedAt.toDate() : new Date(a.deletedAt);
    const tb = b.deletedAt?.toDate ? b.deletedAt.toDate() : new Date(b.deletedAt);
    return tb - ta;
  });
  tbody.innerHTML = sorted.map(t=>{
    const at = t.deletedAt?.toDate ? t.deletedAt.toDate() : new Date(t.deletedAt);
    const d = t.data || {};
    const left = daysLeft(t.deletedAt);
    return `<tr class="border-b border-slate-100">
      <td class="px-4 py-3 text-xs text-slate-500 whitespace-nowrap" data-th="Deleted">${at.toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}, ${at.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</td>
      <td class="px-4 py-3" data-th="From">${(()=>{
        const lbl = TRASH_LABELS[t.originalCollection]||t.originalCollection;
        if(t.originalCollection !== 'documents') return `<span class="badge badge-blue">${lbl}</span>`;
        const ic = DOC_FILE_ICONS[String(d.fileExt||'').toLowerCase()] || {icon:'fa-file', color:'#64748B'};
        return `<span class="badge badge-blue"><i class="fas ${ic.icon} mr-1" style="color:${ic.color}"></i>${lbl}</span>`;
      })()}</td>
      <td class="px-4 py-3 font-bold text-slate-800 text-sm" data-th="Model / Item">${escapeHtml(d.model || d.name || d.title || '—')}</td>
      <td class="px-4 py-3 text-xs text-slate-500 font-mono" data-th="Chassis / Info">${escapeHtml(d.chassis || d.regNo || '—')}${normalizeMakeYear(d.makeYear)?` <span class="text-slate-400">· MY ${normalizeMakeYear(d.makeYear)}</span>`:''}${d.customerName?`<div class="text-slate-400">${escapeHtml(d.customerName)}</div>`:''}</td>
      <td class="px-4 py-3" data-th="Expires">${left<=1 ? `<span class="badge badge-red">${left===0?'Today':'1 day'}</span>` : `<span class="text-xs text-slate-500">${left} days</span>`}</td>
      <td class="px-4 py-3" data-th="Actions">
        <div class="flex items-center gap-2 justify-end sm:justify-start">
          <button onclick="restoreFromTrash('${t.id}')" class="flex items-center gap-1 px-2.5 py-1 border-2 border-emerald-200 text-emerald-600 text-xs font-bold rounded-lg hover:bg-emerald-500 hover:text-white hover:border-emerald-500 transition-all"><i class="fas fa-clock-rotate-left text-[10px]"></i> Restore</button>
          ${isMaster ? `<button onclick="permanentlyDeleteTrashItem('${t.id}')" class="flex items-center gap-1 px-2.5 py-1 border-2 border-red-200 text-red-500 text-xs font-bold rounded-lg hover:bg-red-500 hover:text-white hover:border-red-500 transition-all"><i class="fas fa-xmark text-[10px]"></i> Delete Forever</button>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');
}

window.restoreFromTrash = async (trashId)=>{
  const t = trashData.find(x=>x.id===trashId);
  if(!t) return;
  const label = TRASH_LABELS[t.originalCollection] || t.originalCollection;
  const ok = await showConfirm({
    title: 'Restore this item?',
    message: `<b>${escapeHtml(t.data?.model || t.data?.name || t.data?.title || 'This item')}</b> will go back to <b>${label}</b>.`,
    okText: 'Restore', okColorClass: 'text-emerald-600 hover:bg-emerald-50',
    iconClass: 'fa-clock-rotate-left', iconColor: '#059669', iconBg: '#ECFDF5'
  });
  if(!ok) return;
  try{
    if(typeof isUnitCol === 'function' && isUnitCol(t.originalCollection) && (await getDoc(doc(db, t.originalCollection, t.originalId))).exists()){
      toast('Cannot restore: a unit with this chassis number is already in ' + label + '.', 'warn'); return;
    }
    await setDoc(doc(db, t.originalCollection, t.originalId), t.data);
    await deleteDoc(doc(db,'trash',trashId));
    logActivity('Restored', t.originalCollection, t.data);
    toast('Restored to '+label+'.');
  }catch(e){ toast('Restore failed: '+friendlyError(e),'err'); }
};

window.permanentlyDeleteTrashItem = async (trashId)=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can permanently delete — restoring is fine for everyone.','err'); return; }
  const t = trashData.find(x=>x.id===trashId);
  const ok = await showDangerousConfirm({
    title: 'Delete forever?',
    message: `<b>${escapeHtml(t?.data?.model || t?.data?.name || t?.data?.title || 'This item')}</b> will be permanently erased — this cannot be undone, even from here.`,
    okText: 'Delete Forever', countdownSec: 3
  });
  if(!ok) return;
  try{
    // The Storage object only goes when the record is erased for good —
    // while it's in Trash the file must survive, or "restore" would bring
    // back a record pointing at a file that no longer exists.
    if(t?.originalCollection === 'documents' && t?.data?.storagePath){
      await deleteStorageObject(t.data.storagePath);
    }
    await deleteDoc(doc(db,'trash',trashId));
    toast('Permanently deleted.');
  }
  catch(e){ toast('Delete failed: '+friendlyError(e),'err'); }
};

window.emptyTrash = async ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can empty Trash permanently.','err'); return; }
  if(!trashData.length){ toast('Trash is already empty.'); return; }
  const ok = await showDangerousConfirm({
    title: `Empty Trash — ${trashData.length} item${trashData.length!==1?'s':''}?`,
    message: `Every item currently in Trash will be permanently erased. This cannot be undone.`,
    okText: 'Empty Trash', countdownSec: 5
  });
  if(!ok) return;
  try{
    const chunks = [];
    const items = [...trashData];
    for(let i=0;i<items.length;i+=400) chunks.push(items.slice(i,i+400));
    // Remove the Storage objects too, or emptying Trash would free the
    // records while leaving the files behind, still being billed for.
    for(const t of items){
      if(t.originalCollection === 'documents' && t.data?.storagePath) await deleteStorageObject(t.data.storagePath);
    }
    for(const chunk of chunks){
      const batch = writeBatch(db);
      chunk.forEach(t=>batch.delete(doc(db,'trash',t.id)));
      await batch.commit();
    }
    toast('Trash emptied.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};
