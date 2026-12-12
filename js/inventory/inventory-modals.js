/* ==========================================================================
   js/inventory/inventory-modals.js
   Inventory form modal open/close, fix-SN buttons
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// Fill the Area dropdown from the managed areas (Showroom/Workshop + custom),
// keeping the chosen value. New units default to Workshop.
function populateAreaSelect(selected){
  const sel = document.getElementById('sArea');
  if(!sel) return;
  const names = stockAreas.map(a=>a.name).filter(Boolean);
  DEFAULT_AREAS.forEach(d=>{ if(!names.some(n=>n.toLowerCase()===d.toLowerCase())) names.unshift(d); });
  // de-dupe, keep order
  const seen=new Set(); const list=[];
  names.forEach(n=>{ const k=n.toLowerCase(); if(!seen.has(k)){ seen.add(k); list.push(n); } });
  const want = selected || sel.value || 'Workshop';
  sel.innerHTML = list.map(n=>`<option value="${escapeHtml(n)}"${n===want?' selected':''}>${escapeHtml(n)}</option>`).join('');
  sel.value = list.includes(want) ? want : (list[0]||'Workshop');
  sel._csSync?.();
}

window.openInvFormModal = ()=>{
  if(!currentEditInvId) populateAreaSelect('Workshop'); // fresh add defaults to Workshop
  document.getElementById('invFormModal').classList.add('open');
};

window.closeInvFormModal = ()=>{
  document.getElementById('invFormModal').classList.remove('open');
};

window.cancelInvEdit=()=>{
  currentEditInvId=null;
  ['sRegNo','sChassis','sEngine','sColor'].forEach(id=>document.getElementById(id).value='');
  const smyC=document.getElementById('sMakeYear'); if(smyC) smyC.value=currentMakeYear();
  document.getElementById('stockModelSelect').value='';
  const btn=document.getElementById('saveStockBtn');
  btn.innerHTML='<i class="fas fa-floppy-disk"></i> Save Unit';
  document.getElementById('invFormTitle').textContent='Add Inventory Unit';
  const cancel = document.getElementById('cancelInvBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closeInvFormModal();
};

document.getElementById('fixSnBtn').addEventListener('click', async ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can renumber Inventory.','err'); return; }
  if(!invData.length){ toast('No inventory to renumber.','warn'); return; }
  const ok = await showConfirm({
    title: 'Fix S.N numbering?',
    message: `This will resequence all <b>${invData.length}</b> inventory units to S.N 1, 2, 3… in their current order, closing any gaps left by earlier deletions. This can't be undone.`,
    okText: 'Renumber All',
    okColorClass: 'text-blue-600 hover:bg-blue-50',
    iconClass: 'fa-arrow-down-1-9', iconColor:'#0FA4AF', iconBg:'#EFEFF1'
  });
  if(!ok) return;
  const btn = document.getElementById('fixSnBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-circle-notch fa-spin text-[11px]"></i> Renumbering…';
  try{
    const sorted = [...invData].sort((a,b)=>(Number(a.sn)||9999)-(Number(b.sn)||9999) || (a.id>b.id?1:-1));
    // A single writeBatch commits all-or-nothing (up to Firestore's 500-op
    // cap per batch), so a mid-renumber failure can't leave S.N numbers
    // half-shifted — unlike the previous Promise.all of independent writes.
    const chunks = [];
    let batch = writeBatch(db), opsInBatch = 0, changed = 0;
    sorted.forEach((s,i)=>{
      const correctSn = i+1;
      if(Number(s.sn) !== correctSn){
        batch.update(doc(db,'inventory',s.id), { sn: correctSn });
        opsInBatch++; changed++;
        if(opsInBatch===450){ chunks.push(batch); batch = writeBatch(db); opsInBatch = 0; }
      }
    });
    if(opsInBatch>0) chunks.push(batch);
    for(const b of chunks) await b.commit();
    toast(changed ? `Renumbered ${changed} unit(s) — no more gaps.` : 'Numbering was already correct.');
  }catch(e){
    toast('Renumber failed: '+friendlyError(e),'err');
  }finally{
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-arrow-down-1-9 text-[11px]"></i> Fix Numbering';
  }
});

document.getElementById('fixHHSnBtn').addEventListener('click', async ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can renumber HH Inventory.','err'); return; }
  if(!hhInvData.length){ toast('No HH inventory to renumber.','warn'); return; }
  const ok = await showConfirm({
    title: 'Fix S.N numbering?',
    message: `This will resequence all <b>${hhInvData.length}</b> HH Inventory units to S.N 1, 2, 3… in their current order, closing any gaps left by earlier deletions/transfers. This can't be undone.`,
    okText: 'Renumber All',
    okColorClass: 'text-blue-600 hover:bg-blue-50',
    iconClass: 'fa-arrow-down-1-9', iconColor:'#0FA4AF', iconBg:'#EFEFF1'
  });
  if(!ok) return;
  const btn = document.getElementById('fixHHSnBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-circle-notch fa-spin text-[11px]"></i> Renumbering…';
  try{
    const sorted = [...hhInvData].sort((a,b)=>(Number(a.sn)||9999)-(Number(b.sn)||9999) || (a.id>b.id?1:-1));
    const chunks = [];
    let batch = writeBatch(db), opsInBatch = 0, changed = 0;
    sorted.forEach((s,i)=>{
      const correctSn = i+1;
      if(Number(s.sn) !== correctSn){
        batch.update(doc(db,'hh_inventory',s.id), { sn: correctSn });
        opsInBatch++; changed++;
        if(opsInBatch===450){ chunks.push(batch); batch = writeBatch(db); opsInBatch = 0; }
      }
    });
    if(opsInBatch>0) chunks.push(batch);
    for(const b of chunks) await b.commit();
    toast(changed ? `Renumbered ${changed} unit(s) — no more gaps.` : 'Numbering was already correct.');
  }catch(e){
    toast('Renumber failed: '+friendlyError(e),'err');
  }finally{
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-arrow-down-1-9 text-[11px]"></i> Fix Numbering';
  }
});
