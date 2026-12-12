/* ==========================================================================
   js/chalan/chalan-list.js
   Chalan list — filters, selection, table, delete
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

let selectedChalanIds = new Set();

let chalanSearchTerm = '';

let chalanMonthFilter = 'all';

let chalanModelFilter = 'all';

let chalanPartyFilter = 'all';

window.setChalanModelFilter = (v)=>{ chalanModelFilter = v; renderChalanTable(); };

window.setChalanPartyFilter = (v)=>{ chalanPartyFilter = v; renderChalanTable(); };

window.setChalanSearch = (v)=>{
  chalanSearchTerm = v.trim().toLowerCase();
  renderChalanTable();
};

window.setChalanMonthFilter = (key)=>{
  chalanMonthFilter = key;
  renderChalanTable();
};

function renderChalanTable(){
  const tbody = document.getElementById('chalanTableBody');
  if(!tbody) return;
  if(!isPageReady('pg_chalans')){ renderTableSkeleton('chalanTableBody', 7, 6); ensurePageReadyTimeout('pg_chalans', renderChalanTable); return; }

  // Month pills — one per month that actually has a Chalan on file, built
  // fresh from the data so it never shows an empty "August 2025" pill for
  // a month with nothing in it. Newest month first, "This Month" labelled
  // specially since that's the one people reach for most.
  const now = new Date();
  const monthCounts = {};
  chalanData.forEach(c=>{
    const at = c.createdAt?.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
    const key = `${at.getFullYear()}-${String(at.getMonth()+1).padStart(2,'0')}`;
    monthCounts[key] = (monthCounts[key]||0)+1;
  });
  const thisMonthKey = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const monthKeys = Object.keys(monthCounts).sort((a,b)=>b.localeCompare(a));
  if(!monthKeys.includes(chalanMonthFilter) && chalanMonthFilter!=='all') chalanMonthFilter = 'all';
  const monthWrap = document.getElementById('chalanMonthFilterWrap');
  if(monthWrap){
    if(monthKeys.length <= 1){
      monthWrap.innerHTML = '';
    } else {
      const allBtn = `<button class="ex-sendto-tab px-3 py-1 rounded-full text-xs font-bold transition-all${chalanMonthFilter==='all'?' active':''}" onclick="setChalanMonthFilter('all')">All Time <span class="pill-count">${chalanData.length}</span></button>`;
      const pills = monthKeys.map(k=>{
        const [y,m] = k.split('-').map(Number);
        const label = k===thisMonthKey ? 'This Month' : new Date(y, m-1, 1).toLocaleDateString('en-GB',{month:'short', year:'numeric'});
        return `<button class="ex-sendto-tab px-3 py-1 rounded-full text-xs font-bold transition-all${chalanMonthFilter===k?' active':''}" onclick="setChalanMonthFilter('${k}')">${label} <span class="pill-count">${monthCounts[k]}</span></button>`;
      }).join('');
      monthWrap.innerHTML = allBtn + pills;
    }
  }

  const q = chalanSearchTerm;
  let visible = chalanData;
  if(chalanMonthFilter !== 'all'){
    visible = visible.filter(c=>{
      const at = c.createdAt?.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
      return `${at.getFullYear()}-${String(at.getMonth()+1).padStart(2,'0')}` === chalanMonthFilter;
    });
  }

  // Model + Insurance-party dropdowns — "party" here means the insurance
  // party (1st / 3rd), not the customer. Built from the month-scoped set.
  const modelTally = {}, partyTally = {};
  visible.forEach(c=>{
    const m = (c.model||'').trim(); if(m) modelTally[m] = (modelTally[m]||0)+1;
    const p = (c.insType||'').trim(); if(p) partyTally[p] = (partyTally[p]||0)+1;
  });
  const modelKeys = Object.keys(modelTally).sort((a,b)=>modelTally[b]-modelTally[a]);
  const partyKeys = Object.keys(partyTally).sort((a,b)=>a.localeCompare(b)); // 1st Party before 3rd Party
  if(!modelKeys.includes(chalanModelFilter) && chalanModelFilter!=='all') chalanModelFilter='all';
  if(!partyKeys.includes(chalanPartyFilter) && chalanPartyFilter!=='all') chalanPartyFilter='all';
  const cmWrap = document.getElementById('chalanModelFilterWrap');
  if(cmWrap) cmWrap.innerHTML = modelKeys.length ? buildFilterSelect('setChalanModelFilter', chalanModelFilter,
    `All Models (${visible.length})`, modelKeys.map(k=>({value:k, label:`${k} (${modelTally[k]})`}))) : '';
  const cpWrap = document.getElementById('chalanPartyFilterWrap');
  if(cpWrap) cpWrap.innerHTML = partyKeys.length ? buildFilterSelect('setChalanPartyFilter', chalanPartyFilter,
    `All Insurance (${visible.length})`, partyKeys.map(k=>({value:k, label:`${k} (${partyTally[k]})`}))) : '';

  if(chalanModelFilter !== 'all') visible = visible.filter(c=>(c.model||'').trim()===chalanModelFilter);
  if(chalanPartyFilter !== 'all') visible = visible.filter(c=>(c.insType||'').trim()===chalanPartyFilter);
  if(q){
    visible = visible.filter(c=>
      String(c.model||'').toLowerCase().includes(q) ||
      String(c.chassis||'').toLowerCase().includes(q) ||
      String(c.custName||'').toLowerCase().includes(q) ||
      String(c.makeYear||'').includes(q) ||
      String(c.chalanNo||'').toLowerCase().includes(q)
    );
  }
  if(!visible.length){
    tbody.innerHTML = `<tr><td colspan="9" class="px-4 py-12 text-center text-slate-400"><i class="fas fa-file-invoice text-3xl opacity-25 block mb-2"></i>${chalanData.length ? 'No matching Chalans.' : 'No Chalans generated yet.'}</td></tr>`;
    updateDeleteSelectedChalanBtn();
    return;
  }
  tbody.innerHTML = visible.map(c=>{
    const at = c.createdAt?.toDate ? c.createdAt.toDate() : new Date(c.createdAt);
    return `<tr class="border-b border-slate-50 hover:bg-slate-50 transition-colors ${selectedChalanIds.has(c.id)?'row-selected':''}">
      <td class="px-4 py-3 sel-col" data-th=""><input type="checkbox" class="chalan-row-checkbox w-4 h-4 rounded border-slate-300 accent-bajaj-blue cursor-pointer" data-id="${c.id}" ${selectedChalanIds.has(c.id)?'checked':''} onchange="window.toggleSelectChalan('${c.id}', this.checked); this.closest('tr').classList.toggle('row-selected', this.checked)"></td>
      <td class="px-4 py-3 text-xs text-slate-500 whitespace-nowrap" data-th="Date">${at.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</td>
      <td class="px-4 py-3 text-sm font-semibold text-slate-700" data-th="Model">${escapeHtml(c.model||'—')}</td>
      <td class="px-4 py-3 text-xs font-mono text-slate-500" data-th="Chassis">${escapeHtml(c.chassis||'—')}</td>
      <td class="px-4 py-3 text-sm text-slate-600 font-semibold" data-th="Make Year">${escapeHtml(String(c.makeYear||'—'))}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Customer">${escapeHtml(c.custName||'—')}</td>
      <td class="px-4 py-3 text-xs font-mono text-slate-500" data-th="Chalan No">${escapeHtml(c.chalanNo||'—')}</td>
      <td class="px-4 py-3" data-th="Added by">${userAvatarHtml(c.createdByEmail || c.createdBy)}</td>
      <td class="px-4 py-3 text-right" data-th="Actions"><button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'chalans','${c.id}')" aria-label="Chalan actions"><i class="fas fa-ellipsis-vertical"></i></button></td>
    </tr>`;
  }).join('');
  updateDeleteSelectedChalanBtn();
}

window.toggleSelectChalan = (id, checked)=>{
  if(checked) selectedChalanIds.add(id); else selectedChalanIds.delete(id);
  updateDeleteSelectedChalanBtn();
};

window.toggleSelectAllChalans = (checked)=>{
  selectedChalanIds = checked ? new Set(chalanData.map(c=>c.id)) : new Set();
  document.querySelectorAll('.chalan-row-checkbox').forEach(cb=>cb.checked = checked);
  updateDeleteSelectedChalanBtn();
};

function updateDeleteSelectedChalanBtn(){
  const btn = document.getElementById('deleteSelectedChalanBtn');
  if(!btn) return;
  btn.classList.toggle('hidden', selectedChalanIds.size===0);
  btn.classList.toggle('flex', selectedChalanIds.size>0);
  if(selectedChalanIds.size>0) btn.innerHTML = `<i class="fas fa-trash-can"></i> Delete Selected (${selectedChalanIds.size})`;
}

window._deleteChalan = async (id)=>{
  const ok = await showDangerousConfirm({
    title: 'Delete this Chalan record?',
    message: "This will permanently remove this Chalan record. This can't be undone.",
    okText: 'Delete', countdownSec: 3
  });
  if(!ok) return;
  try{
    await deleteDoc(doc(db,'chalans',id));
    selectedChalanIds.delete(id);
    toast('Chalan record deleted.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.deleteSelectedChalans = async ()=>{
  if(!selectedChalanIds.size) return;
  if(isBulkOpRunning('chalan-delete')){ toast('Already deleting — please wait for it to finish.','warn'); return; }
  const ok = await showDangerousConfirm({
    title: `Delete ${selectedChalanIds.size} Chalan record${selectedChalanIds.size!==1?'s':''}?`,
    message: "This will permanently remove the selected Chalan records. This can't be undone.",
    okText: 'Delete All', countdownSec: 3
  });
  if(!ok) return;
  startBulkOp('chalan-delete');
  try{
    const ids = [...selectedChalanIds];
    for(let i=0;i<ids.length;i++){
      showBulkProgress('Deleting', i+1, ids.length);
      await deleteDoc(doc(db,'chalans',ids[i]));
    }
    logActivity('Bulk Deleted', 'chalans', { model: `${ids.length} chalan record(s)` });
    selectedChalanIds.clear();
    toast('Selected Chalan records deleted.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
  finally{ endBulkOp('chalan-delete'); hideBulkProgress(); }
};
