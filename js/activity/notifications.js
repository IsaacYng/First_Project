/* ==========================================================================
   js/activity/notifications.js
   Notification badge + dropdown
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

function updateNotifBadge(){
  const badge = document.getElementById('notifDot');
  if(!badge) return;
  if(unseenNotifCount > 0){
    badge.textContent = unseenNotifCount > 9 ? '9+' : String(unseenNotifCount);
    badge.classList.remove('hidden');
  }else{
    badge.textContent = '';
    badge.classList.add('hidden');
  }
}

/* ─── Notification dropdown — reuses the Activity Log data that's already
     loaded at login, so this needs no extra Firestore reads. Master ID
     sees recent activity across the whole team; a Normal ID sees only
     their own, matching how the full Activity Log page is Master-only. ─── */
function renderNotifDropdown(){
  const list = document.getElementById('notifList');
  if(!list) return;
  const isMaster = currentUserRole === 'owner';
  // Login activity is Master-only visibility, even for a staff member's own
  // logins — a Normal ID's notification feed never includes it.
  const base = isMaster ? activityLogData : activityLogData.filter(a=>a.action!=='Login');
  const relevant = isMaster ? base : base.filter(a=>a.by===(currentUserEmail||currentUserName));
  const recent = relevant.slice(0, 8);
  list.innerHTML = recent.length ? recent.map(a=>{
    const at = a.at?.toDate ? a.at.toDate() : new Date(a.at);
    const style = ACTION_STYLE[a.action] || {icon:'fa-circle-info', cls:'badge-neutral'};
    // Show everything relevant, not just whichever field happened to be
    // first — "Added a chassis" is a lot less useful than "Added — Pulsar
    // NS200 (chassis MD2A...)" when you're trying to tell two updates apart.
    const bits = [];
    if(a.model) bits.push(escapeHtml(a.model));
    if(a.chassis) bits.push(`<span class="font-mono text-slate-500">(${escapeHtml(a.chassis)})</span>`);
    if(a.customerName) bits.push(escapeHtml(a.customerName));
    const what = bits.join(' ');
    const where = TRASH_LABELS[a.collection] || a.collection || '';
    return `<div class="flex items-start gap-2 px-2.5 py-2 rounded-lg hover:bg-slate-50 transition-colors">
      <i class="fas ${style.icon} text-[11px] text-slate-400 mt-0.5 flex-shrink-0"></i>
      <div class="min-w-0">
        <div class="text-[12px] text-slate-700 leading-snug"><b>${escapeHtml(a.action||'')}</b>${where?' <span class="text-slate-400">in '+escapeHtml(where)+'</span>':''}${what?' — '+what:''}</div>
        <div class="text-[10.5px] text-slate-400">${isMaster && a.by ? escapeHtml(a.by)+' · ' : ''}${at.toLocaleDateString('en-GB',{day:'2-digit',month:'short'})}, ${at.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</div>
      </div>
    </div>`;
  }).join('') : `<div class="text-[12px] text-slate-400 text-center py-6">No recent activity yet.</div>`;
}

window.toggleNotifMenu = (e)=>{
  e.stopPropagation();
  renderNotifDropdown();
  document.getElementById('notifMenu').classList.toggle('open');
  unseenNotifCount = 0;
  updateNotifBadge(); // seen it now, clear the "new" indicator
};

document.addEventListener('click', (e)=>{
  const menu = document.getElementById('notifMenu');
  if(menu && menu.classList.contains('open') && !menu.contains(e.target) && !e.target.closest('[aria-label="Notifications"]')){
    menu.classList.remove('open');
  }
});
