/* ==========================================================================
   js/activity/activity-log.js
   Activity log — load, render, retention
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   ACTIVITY LOG — read-only audit trail of deletes / sales / restores.
   ═══════════════════════════════════════════════════════════════════════ */
let activityLogData = [];

let activityLogUnsub = null;

let historySearchTerm = '';

let unseenNotifCount = 0;

const ACTIVITY_LOG_RETENTION_DAYS = 7;

// Same silent-cleanup pattern as Trash — the audit trail doesn't need to
// grow forever, and a week of history is plenty for day-to-day review.
// Unlike Trash there's nothing to "restore" here; this is just tidying up.
async function purgeExpiredActivityLog(){
  const cutoff = Date.now() - ACTIVITY_LOG_RETENTION_DAYS*24*60*60*1000;
  const expired = activityLogData.filter(a=>{
    const at = a.at?.toDate ? a.at.toDate() : new Date(a.at);
    return at.getTime() < cutoff;
  });
  for(const a of expired){
    try{ await deleteDoc(doc(db,'activity_log',a.id)); }catch(e){ console.error('activity log purge failed', e); }
  }
}

// Two sizes on purpose. At login only the newest few are needed — that's
// all the notification bell reads — so pulling 500 was costing ~450
// wasted document reads per sign-in, against a 50k/day free quota shared
// by the whole team. The full history is fetched only when someone
// actually opens the Activity Log.
let activityLogLimit = 50;

function loadActivityLog(){
  if(activityLogUnsub) activityLogUnsub();
  let notifFirstLoadDone = false;
  const q = query(collection(db,"activity_log"), orderBy('at','desc'), limit(activityLogLimit));
  activityLogUnsub = onSnapshot(q, snap=>{
    const previousIds = new Set(activityLogData.map(a=>a.id));
    activityLogData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_activity');
    purgeExpiredActivityLog();
    renderActivityLog();
    if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
    // Only flag as "new" for updates that arrive after the initial load —
    // the first load is just catching up on history, not a fresh event.
    // Count genuinely new entries (not just re-fired snapshots) so the
    // badge shows a real unread number, not just an on/off dot.
    if(notifFirstLoadDone){
      const isMaster = currentUserRole === 'owner';
      const base = isMaster ? activityLogData : activityLogData.filter(a=>a.action!=='Login');
      const relevant = isMaster ? base : base.filter(a=>a.by===(currentUserEmail||currentUserName));
      const newOnes = relevant.filter(a=>!previousIds.has(a.id));
      if(newOnes.length){
        unseenNotifCount += newOnes.length;
        updateNotifBadge();
      }
    }
    notifFirstLoadDone = true;
    if(document.getElementById('notifMenu')?.classList.contains('open')) renderNotifDropdown();
  }, err=>console.error('activity_log listener failed', err));
}

const ACTION_STYLE = {
  'Deleted': {icon:'fa-trash-can', cls:'badge-red'},
  'Bulk Deleted': {icon:'fa-trash-can', cls:'badge-red'},
  'Cleared All': {icon:'fa-trash-can', cls:'badge-red'},
  'Restored': {icon:'fa-clock-rotate-left', cls:'badge-green'},
  'Marked Sold': {icon:'fa-tag', cls:'badge-red'},
  'HH Sales': {icon:'fa-bullseye', cls:'badge-blue'},
  'HH Hide (Sold)': {icon:'fa-bullseye', cls:'badge-neutral'},
  'HH Flag Undone': {icon:'fa-rotate-left', cls:'badge-neutral'},
  'Duplicate Resolved': {icon:'fa-code-compare', cls:'badge-red'},
  'Team Member Added': {icon:'fa-user-plus', cls:'badge-green'},
  'Team Member Disabled': {icon:'fa-user-slash', cls:'badge-red'},
  'Team Member Enabled': {icon:'fa-user-check', cls:'badge-green'},
  'Model Added': {icon:'fa-motorcycle', cls:'badge-green'},
  'Model Updated': {icon:'fa-pen', cls:'badge-blue'},
  'Added': {icon:'fa-circle-plus', cls:'badge-green'},
  'Updated': {icon:'fa-pen', cls:'badge-blue'},
  'Uploaded': {icon:'fa-file-arrow-up', cls:'badge-green'},
  'Login': {icon:'fa-right-to-bracket', cls:'badge-neutral'},
  'Chalan Generated': {icon:'fa-file-invoice', cls:'badge-blue'},
  'Auto-Archived': {icon:'fa-box-archive', cls:'badge-neutral'},
  'Transferred to HH Inventory': {icon:'fa-right-left', cls:'badge-blue'},
  'Transferred to Inventory': {icon:'fa-right-left', cls:'badge-blue'}
};

function renderActivityLog(){
  const tbody = document.getElementById('historyTableBody');
  if(!tbody) return;
  if(!isPageReady('pg_activity')){ renderTableSkeleton('historyTableBody', 5, 6); ensurePageReadyTimeout('pg_activity', renderActivityLog); return; }
  const q = historySearchTerm.toLowerCase().trim();
  const list = q ? activityLogData.filter(a=>
    String(a.action||'').toLowerCase().includes(q) ||
    String(a.model||'').toLowerCase().includes(q) ||
    String(a.chassis||'').toLowerCase().includes(q) ||
    String(a.customerName||'').toLowerCase().includes(q) ||
    String(a.by||'').toLowerCase().includes(q)
  ) : activityLogData;
  document.getElementById('historyCount').textContent = list.length+' entr'+(list.length!==1?'ies':'y');
  if(!list.length){
    tbody.innerHTML = `<tr><td colspan="5"><div class="py-12 text-center text-slate-400"><i class="fas fa-clock-rotate-left text-3xl opacity-25 block mb-2"></i><p class="text-sm">${q?'No matching activity.':'No activity recorded yet.'}</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = list.map(a=>{
    const at = a.at?.toDate ? a.at.toDate() : new Date(a.at);
    const style = ACTION_STYLE[a.action] || {icon:'fa-circle-info', cls:'badge-neutral'};
    return `<tr class="border-b border-slate-100">
      <td class="px-4 py-3 text-xs text-slate-500 whitespace-nowrap" data-th="When">${at.toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}, ${at.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</td>
      <td class="px-4 py-3" data-th="Action"><span class="badge ${style.cls}"><i class="fas ${style.icon}"></i> ${escapeHtml(a.action)}</span></td>
      <td class="px-4 py-3 text-xs text-slate-500" data-th="Where">${TRASH_LABELS[a.collection]||a.collection}</td>
      <td class="px-4 py-3 text-sm text-slate-700" data-th="Unit / Details">
        <span class="font-semibold">${escapeHtml(a.model||'—')}</span>${a.chassis?` <span class="text-xs text-slate-400 font-mono">(${escapeHtml(a.chassis)})</span>`:''}
        ${a.customerName?`<div class="text-[11px] text-slate-500">${escapeHtml(a.customerName)}</div>`:''}
      </td>
      <td class="px-4 py-3 text-xs text-slate-500" data-th="By">${userAvatarHtml(a.by || 'Unknown')}</td>
    </tr>`;
  }).join('');
}

document.getElementById('historySearch')?.addEventListener('input', function(){
  historySearchTerm = this.value;
  renderActivityLog();
});
