/* ==========================================================================
   js/hh/mela-areas.js
   Mela areas manager + event-name datalist
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// ─────────────────────────────────────────────────────────────────────
// Mela areas — a managed list of melas/events (like categories), so the
// same mela is tagged consistently across HH Inventory and Mela Exchange
// when several melas run at once. Add/remove here; pick it on each unit.
// ─────────────────────────────────────────────────────────────────────
let melaAreas = [];

let melaAreasUnsub = null;

function loadMelaAreas(){
  if(melaAreasUnsub) return;
  melaAreasUnsub = onSnapshot(collection(db,'mela_areas'), snap=>{
    melaAreas = snap.docs.map(d=>({id:d.id, ...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||''));
    renderMelaManager();
    populateEventNameDatalist();
    populateSendToDatalist();
  }, err=>console.error('mela_areas listener failed', err));
}

window.openMelaManager = ()=>{
  let ov = document.getElementById('melaManagerModal');
  if(!ov){
    ov = document.createElement('div');
    ov.id = 'melaManagerModal';
    ov.className = 'import-modal-overlay';
    ov.innerHTML =
      '<div class="import-modal-box" style="max-width:460px">'+
        '<button type="button" class="import-modal-close" onclick="closeMelaManager()"><i class="fas fa-xmark"></i></button>'+
        '<div class="p-6">'+
          '<div class="flex items-center gap-2 section-title text-2xl mb-1"><i class="fas fa-store text-amber-500 text-lg"></i> Manage Melas</div>'+
          '<p class="text-xs text-slate-500 mb-4">Add each mela/event once, then pick it on HH Inventory &amp; Mela Exchange units so every mela\u2019s stock stays separated.</p>'+
          '<div class="flex gap-2 mb-4">'+
            '<input id="newMelaInput" type="text" placeholder="e.g. Phidim Mela 2026" class="flex-1 bg-slate-50 border-2 border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-bajaj-blue transition-all" onkeydown="if(event.key===\'Enter\')addMelaArea()"/>'+
            '<button onclick="addMelaArea()" class="cta-primary !py-2 !px-4 !text-sm flex-shrink-0"><i class="fas fa-plus"></i> Add</button>'+
          '</div>'+
          '<div id="melaManagerList" class="flex flex-col gap-2 max-h-72 overflow-y-auto"></div>'+
        '</div>'+
      '</div>';
    ov.addEventListener('click', e=>{ if(e.target===ov) closeMelaManager(); });
    document.body.appendChild(ov);
  }
  renderMelaManager();
  ov.classList.add('flex');
};

window.closeMelaManager = ()=>{ document.getElementById('melaManagerModal')?.classList.remove('flex'); };

function renderMelaManager(){
  const list = document.getElementById('melaManagerList');
  if(!list) return;
  if(!melaAreas.length){ list.innerHTML = '<div class="text-center text-slate-400 text-xs py-6">No melas yet — add one above.</div>'; return; }
  list.innerHTML = melaAreas.map(m=>
    '<div class="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 bg-slate-50/60">'+
      '<span class="text-sm font-semibold text-slate-700"><i class="fas fa-location-dot text-amber-500 mr-2"></i>'+escapeHtml(m.name)+'</span>'+
      '<button onclick="removeMelaArea(\''+m.id+'\',\''+escapeJsAttr(m.name)+'\')" class="w-8 h-8 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 transition-all"><i class="fas fa-trash-can text-xs"></i></button>'+
    '</div>').join('');
}

window.addMelaArea = async ()=>{
  const input = document.getElementById('newMelaInput');
  const name = (input.value||'').trim();
  if(!name){ toast('Enter a mela name.','warn'); return; }
  if(melaAreas.some(m=>String(m.name||'').toLowerCase()===name.toLowerCase())){ toast('That mela already exists.','warn'); return; }
  try{ await addDoc(collection(db,'mela_areas'),{name}); input.value=''; toast('Mela added: '+name); }
  catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.removeMelaArea = async (id, name)=>{
  const proceed = await showConfirm({
    title:'Remove this mela?',
    message:`Remove <b>${name}</b> from the list? Units already tagged with it keep their tag — it just won\u2019t show as a suggestion anymore.`,
    okText:'Remove', okColorClass:'text-red-600 hover:bg-red-50',
    iconClass:'fa-trash-can', iconColor:'#dc2626', iconBg:'#FDEDED'
  });
  if(!proceed) return;
  try{ await deleteDoc(doc(db,'mela_areas',id)); toast('Mela removed.'); }
  catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

// Suggestion list for Mela/Event Name — built fresh from whatever's
// already been typed on other HH Inventory units, so the same event
// doesn't end up spelled two different ways across records.
function populateEventNameDatalist(){
  const names = new Set();
  hhInvData.forEach(s=>{ const v=(s.eventName||'').trim(); if(v) names.add(v); });
  const dl = document.getElementById('hhEventNameOptions');
  if(dl) dl.innerHTML = [...names].sort((a,b)=>a.localeCompare(b)).map(v=>`<option value="${escapeHtml(v)}"></option>`).join('');
}
