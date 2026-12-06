/* ==========================================================================
   js/important/important-info.js
   Important Info vault (contacts / reference)
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   IMPORTANT INFO — a shared reference vault for the whole team: contacts
   and useful links. Everyone can view and manage every entry.
   ═══════════════════════════════════════════════════════════════════════ */
let importantData = [];

let importantUnsub = null;

let currentEditImportantId = null;

let importantTypeFilter = 'all';

window.setImportantTypeFilter = (type)=>{
  importantTypeFilter = type;
  document.querySelectorAll('.imp-filter-tab').forEach(t=>t.classList.toggle('active', t.dataset.type===type));
  renderImportantList();
};

let currentImportantType = 'contact';

const IMP_FIELD_LABELS = { contact:['Name','Phone / WhatsApp'], link:['Label','URL'] };

const IMP_PLACEHOLDERS = { contact:['e.g. Isaac Yonghang','e.g. 9820907795'], link:['e.g. Bajaj Dealer Portal','https://...'] };

const IMP_ICONS = { contact:{icon:'fa-user',bg:'#EFF6FF',fg:'#0FA4AF'}, link:{icon:'fa-link',bg:'#F0FDF4',fg:'#059669'} };

function loadImportantInfo(){
  // Fully shared — every Contact/Link is visible and manageable by
  // everyone, no per-entry restrictions.
  if(importantUnsub) importantUnsub();
  const q = query(collection(db,"important_info"), orderBy('value1'));
  importantUnsub = onSnapshot(q, snap=>{
    importantData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_important');
    renderImportantList();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
  }, err=>console.error('important_info listener failed', err));
}

function applyImportantTypeUI(type){
  document.querySelectorAll('#importantTypeToggle .imp-type-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.itype===type);
  });
  const [l1,l2] = IMP_FIELD_LABELS[type];
  const [p1,p2] = IMP_PLACEHOLDERS[type];
  document.getElementById('impLabel1').innerHTML = l1+' <span class="text-red-400">*</span>';
  document.getElementById('impLabel2').innerHTML = l2+' <span class="text-red-400">*</span>';
  document.getElementById('impVal1').placeholder = p1;
  document.getElementById('impVal2').placeholder = p2;
  document.getElementById('impVal2').type = 'text';
}

document.querySelectorAll('#importantTypeToggle .imp-type-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    currentImportantType = btn.dataset.itype;
    applyImportantTypeUI(currentImportantType);
  });
});

window.openImportantFormModal = (id)=>{
  currentEditImportantId = id || null;
  if(id){
    const item = importantData.find(x=>x.id===id);
    if(!item) return;
    currentImportantType = item.type || 'contact';
    document.getElementById('importantFormTitle').textContent = 'Edit Entry';
    document.getElementById('impVal1').value = item.value1 || '';
    document.getElementById('impVal2').value = item.value2 || '';
    document.getElementById('impNote').value = item.note || '';
    document.getElementById('cancelImportantBtn').classList.remove('hidden');
    document.getElementById('cancelImportantBtn').classList.add('flex');
  } else {
    currentImportantType = 'contact';
    document.getElementById('importantFormTitle').textContent = 'Add Entry';
    document.getElementById('impVal1').value = '';
    document.getElementById('impVal2').value = '';
    document.getElementById('impNote').value = '';
    document.getElementById('cancelImportantBtn').classList.add('hidden');
  }
  applyImportantTypeUI(currentImportantType);
  document.getElementById('importantFormModal').classList.add('open');
};

window.cancelImportantEdit = ()=>{
  currentEditImportantId = null;
  document.getElementById('importantFormModal').classList.remove('open');
};

document.getElementById('saveImportantBtn').addEventListener('click', async ()=>{
  const v1 = document.getElementById('impVal1').value.trim();
  const v2 = document.getElementById('impVal2').value.trim();
  if(!v1 || !v2){ toast('Please fill both required fields.','err'); return; }
  if(!currentEditImportantId && importantData.length >= MAX_IMPORTANT_INFO){
    showLimitExceededModal('Important Info Limit Reached', `Contacts/Links are capped at ${MAX_IMPORTANT_INFO}. Remove an existing entry first, or reach out below to have the limit raised.`);
    return;
  }
  const note = document.getElementById('impNote').value.trim();

  const saveBtn = document.getElementById('saveImportantBtn');
  saveBtn.disabled = true;
  const data = { type: currentImportantType, value1: v1, value2: v2, note };
  try{
    if(currentEditImportantId){
      await updateDoc(doc(db,"important_info",currentEditImportantId), data);
      logActivity('Updated', 'important_info', { model: v1 });
      toast('Entry updated!');
    } else {
      await addDoc(collection(db,"important_info"), data);
      logActivity('Added', 'important_info', { model: v1 });
      toast('Entry added!');
    }
    window.cancelImportantEdit();
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
  finally{ saveBtn.disabled = false; }
});

function renderImportantList(){
  const wrap = document.getElementById('importantList');
  if(!wrap) return;
  if(!isPageReady('pg_important')){ renderCardSkeleton('importantList', 4); ensurePageReadyTimeout('pg_important', renderImportantList); return; }
  // Credential type is retired — filter out any pre-existing entries so
  // they never render, even though the form can't create new ones anymore.
  const byType = importantData.filter(a=>a.type!=='credential');
  const impAllCount = document.getElementById('impCountAll');
  impAllCount.textContent = byType.length ? String(byType.length) : '';
  impAllCount.classList.toggle('hidden', !byType.length);
  const impContactN = byType.filter(a=>a.type==='contact').length;
  const impContactCount = document.getElementById('impCountContact');
  impContactCount.textContent = impContactN ? String(impContactN) : '';
  impContactCount.classList.toggle('hidden', !impContactN);
  const impLinkN = byType.filter(a=>a.type==='link').length;
  const impLinkCount = document.getElementById('impCountLink');
  impLinkCount.textContent = impLinkN ? String(impLinkN) : '';
  impLinkCount.classList.toggle('hidden', !impLinkN);
  const visible = importantTypeFilter==='all' ? byType : byType.filter(a=>a.type===importantTypeFilter);
  const countEl = document.getElementById('importantCount');
  if(countEl) countEl.textContent = visible.length+' item'+(visible.length!==1?'s':'');
  if(!visible.length){
    wrap.innerHTML = `<div class="col-span-full py-12 text-center text-slate-400"><i class="fas fa-address-book text-3xl opacity-25 block mb-2"></i><p class="text-sm">${byType.length ? 'No matching entries.' : 'Nothing saved yet.'}</p></div>`;
    return;
  }
  wrap.innerHTML = visible.map(item=>{
    const ic = IMP_ICONS[item.type] || IMP_ICONS.contact;
    const v2Display = item.type==='link' ? `<a href="${escapeHtml(item.value2)}" target="_blank" rel="noopener" class="text-bajaj-blue hover:underline" onclick="event.stopPropagation()">${escapeHtml(item.value2)}</a>` : escapeHtml(item.value2);
    return `<div class="yng-card-shell p-4 cursor-pointer hover:shadow-md transition-shadow" onclick="openImportantFormModal('${item.id}')">
      <div class="flex items-start justify-between gap-2 mb-3">
        <div class="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0" style="background:${ic.bg}">
          <i class="fas ${ic.icon} text-lg" style="color:${ic.fg}"></i>
        </div>
        <button type="button" class="kebab-btn flex-shrink-0" onclick="event.stopPropagation(); window._toggleKebab(this,'important','${item.id}')" aria-label="Entry actions"><i class="fas fa-ellipsis-vertical"></i></button>
      </div>
      <div class="font-bold text-slate-800 text-sm leading-snug mb-1 truncate" title="${escapeHtml(item.value1)}">${escapeHtml(item.value1)}</div>
      <div class="text-xs text-slate-500 leading-snug truncate mb-1">${v2Display}</div>
      ${item.note ? `<div class="text-[11px] text-slate-400 leading-snug line-clamp-2">${escapeHtml(item.note)}</div>` : ''}
    </div>`;
  }).join('');
}

window._deleteImportant = async (id)=>{
  const item = importantData.find(x=>x.id===id);
  const ok = await showDangerousConfirm({
    title: 'Delete this entry?',
    message: "This will permanently remove the saved contact or link. This can't be undone.",
    okText: 'Delete',
    countdownSec: 3
  });
  if(!ok) return;
  try{
    await deleteDoc(doc(db,'important_info',id));
    if(item) logActivity('Deleted', 'important_info', { model: item.value1 });
    toast('Entry deleted.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};
