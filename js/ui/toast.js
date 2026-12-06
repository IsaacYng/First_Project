/* ==========================================================================
   js/ui/toast.js
   Toast notifications
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Helpers ─── */
let toastTimer = null;

function toast(msg, type='ok') {
  const t = document.getElementById('toast');
  const ic = document.getElementById('toastIcon');
  const iconWrap = document.getElementById('toastIconWrap');
  const title = document.getElementById('toastTitle');
  const progress = document.getElementById('toastProgress');

  const cfg = {
    ok:   { icon:'fa-circle-check',   color:'#10b981', bg:'#ECFDF5', title:'Success' },
    err:  { icon:'fa-circle-xmark',   color:'#ef4444', bg:'#FDEDED', title:'Something went wrong' },
    warn: { icon:'fa-triangle-exclamation', color:'#964734', bg:'#FBF6EA', title:'Heads up' }
  }[type] || { icon:'fa-circle-check', color:'#10b981', bg:'#ECFDF5', title:'Success' };

  ic.className = 'fas ' + cfg.icon + ' text-sm';
  ic.style.color = cfg.color;
  iconWrap.style.background = cfg.bg;
  title.textContent = cfg.title;
  title.style.color = cfg.color === '#964734' ? '#B45309' : (type==='err' ? '#B91C1C' : '#065F46');
  progress.style.background = cfg.color;
  document.getElementById('toastMsg').textContent = msg;

  // reset progress-bar animation
  progress.style.animation = 'none';
  void progress.offsetWidth;
  progress.style.animation = 'toastBarShrink 3.2s linear forwards';

  t.classList.remove('hidden','leaving');
  t.style.display = 'flex';
  t.style.animation = 'slideIn .4s cubic-bezier(.34,1.56,.64,1)';
  // Re-trigger the icon's pop-in each time (it only plays once per element
  // otherwise) so back-to-back actions — save, then save again — each get
  // their own little "done!" flourish instead of a static icon after the first.
  ic.style.animation = 'none';
  void ic.offsetWidth;
  ic.style.animation = 'toastIconPop .5s cubic-bezier(.34,1.56,.64,1) .05s both';

  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>hideToast(), 3200);
}

function hideToast(){
  const t = document.getElementById('toast');
  if(t.style.display==='none') return;
  t.classList.add('leaving');
  setTimeout(()=>{ t.style.display='none'; t.classList.remove('leaving'); }, 250);
}

document.getElementById('toastClose').addEventListener('click', ()=>{ clearTimeout(toastTimer); hideToast(); });
