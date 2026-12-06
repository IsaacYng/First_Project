/* ==========================================================================
   js/ui/live-popups.js
   Live activity popups ("pop pop")
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Live activity popups ("pop pop") ─────────────────────────────────
   Watches the activity log in real time; when a *colleague* (any device
   but yours) does something — sells a unit, adds stock, uploads a doc,
   logs in — a little card slides in top-right. Your own actions never pop.
   ───────────────────────────────────────────────────────────────────── */
let livePopUnsub = null, livePopBaseline = 0, livePopFirstSnap = true;

const LIVE_POP_STYLE = {
  'Sold':{ic:'fa-handshake',bg:'#298F60'}, 'Added':{ic:'fa-plus',bg:'#0FA4AF'},
  'Bulk':{ic:'fa-layer-group',bg:'#0FA4AF'}, 'Uploaded':{ic:'fa-cloud-arrow-up',bg:'#0FA4AF'},
  'Deleted':{ic:'fa-trash-can',bg:'#C0392B'}, 'Login':{ic:'fa-right-to-bracket',bg:'#819FA7'},
  'Transferred':{ic:'fa-right-left',bg:'#964734'}, 'Updated':{ic:'fa-pen',bg:'#964734'},
  'Device':{ic:'fa-mobile-screen',bg:'#C0392B'}, _default:{ic:'fa-bell',bg:'#964734'}
};

function livePopStyle(action){
  const k = Object.keys(LIVE_POP_STYLE).find(k=>k!=='_default' && action && action.indexOf(k)===0);
  return LIVE_POP_STYLE[k] || LIVE_POP_STYLE._default;
}

function showLivePop(a){
  let wrap = document.getElementById('livePopWrap');
  if(!wrap){ wrap = document.createElement('div'); wrap.id='livePopWrap'; wrap.className='live-pop-wrap'; document.body.appendChild(wrap); }
  const who = String(a.by||'Someone').split('@')[0];
  const st = livePopStyle(a.action);
  const detail = [a.model, a.customerName].filter(Boolean).join(' · ');
  const el = document.createElement('div');
  el.className = 'live-pop';
  el.innerHTML = `<div class="lp-ic" style="background:${st.bg}"><i class="fas ${st.ic}"></i></div>
    <div class="min-w-0"><div class="lp-who">${escapeHtml(who)}</div>
    <div class="lp-what">${escapeHtml(a.action||'')}${detail?' — '+escapeHtml(detail):''}</div></div>`;
  const remove = ()=>{ el.classList.add('out'); setTimeout(()=>el.remove(), 250); };
  el.onclick = remove;
  wrap.appendChild(el);
  while(wrap.children.length > 4) wrap.firstChild.remove();
  setTimeout(remove, 5500);
}

function startLivePopups(){
  stopLivePopups();
  livePopBaseline = Date.now();
  livePopFirstSnap = true;
  try{
    livePopUnsub = onSnapshot(query(collection(db,'activity_log'), orderBy('at','desc'), limit(8)), snap=>{
      if(livePopFirstSnap){ livePopFirstSnap = false; return; } // ignore the initial batch
      snap.docChanges().forEach(ch=>{
        if(ch.type !== 'added') return;
        const a = ch.doc.data();
        const atMs = a.at && a.at.toMillis ? a.at.toMillis() : 0;
        if(atMs < livePopBaseline) return;                  // pre-existing entry
        const me = currentUserEmail || currentUserName || '';
        if(a.by && me && a.by === me) return;               // never pop your own action
        showLivePop(a);
      });
    }, err=>console.error('live popups listener failed', err));
  }catch(e){ console.error('startLivePopups failed', e); }
}

function stopLivePopups(){
  if(livePopUnsub){ try{ livePopUnsub(); }catch{} livePopUnsub = null; }
  document.getElementById('livePopWrap')?.remove();
}
