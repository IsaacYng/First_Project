/* ==========================================================================
   js/inventory/inventory-bulk-actions.js
   Inventory selection, bulk actions, export, stats
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Multi-select + bulk delete (Inventory) ─── */
let selectedInvIds = new Set();

function updateDeleteSelectedBtn(){
  const btn = document.getElementById('deleteSelectedBtn');
  const countEl = document.getElementById('deleteSelectedCount');
  const cancelBtn = document.getElementById('cancelSelectBtn');
  const hint = document.getElementById('selectModeHint');
  const inSelectMode = document.getElementById('stockTable')?.classList.contains('select-mode');
  countEl.textContent = selectedInvIds.size;
  if(selectedInvIds.size>0){ btn.classList.remove('hidden'); btn.classList.add('flex'); }
  else { btn.classList.add('hidden'); btn.classList.remove('flex'); }
  toggleBulkControls('inv', selectedInvIds.size);
  if(cancelBtn){
    if(inSelectMode){ cancelBtn.classList.remove('hidden'); cancelBtn.classList.add('flex'); }
    else { cancelBtn.classList.add('hidden'); cancelBtn.classList.remove('flex'); }
  }
  if(hint){
    if(inSelectMode && selectedInvIds.size===0){ hint.classList.remove('hidden'); hint.classList.add('flex'); }
    else { hint.classList.add('hidden'); hint.classList.remove('flex'); }
  }
  const selectAll = document.getElementById('invSelectAll');
  if(selectAll){
    const visibleIds = getFilteredInv().map(s=>s.id);
    const allChecked = visibleIds.length>0 && visibleIds.every(id=>selectedInvIds.has(id));
    selectAll.checked = allChecked;
    selectAll.indeterminate = !allChecked && visibleIds.some(id=>selectedInvIds.has(id));
  }
}

window.toggleSelectInvUnit = (id, checked)=>{
  if(checked) selectedInvIds.add(id); else selectedInvIds.delete(id);
  updateDeleteSelectedBtn();
};

window.toggleSelectAllInv = (checked)=>{
  const visibleIds = getFilteredInv().map(s=>s.id);
  if(checked) visibleIds.forEach(id=>selectedInvIds.add(id));
  else visibleIds.forEach(id=>selectedInvIds.delete(id));
  renderInvTable(getFilteredInv());
  updateDeleteSelectedBtn();
};

/* ─── Bulk transfer + bulk status (Inventory ↔ HH Inventory) ─── */
function toggleBulkControls(scope, count){
  const map = scope==='hh'
    ? { btn:'bulkTransferHHBtn', cnt:'bulkTransferHHCount', wrap:'bulkStatusHHWrap', menu:'bulkStatusHHMenu' }
    : { btn:'bulkTransferInvBtn', cnt:'bulkTransferInvCount', wrap:'bulkStatusInvWrap', menu:'bulkStatusInvMenu' };
  const btn = document.getElementById(map.btn);
  if(btn){ if(count>0){ btn.classList.remove('hidden'); btn.classList.add('flex'); } else { btn.classList.add('hidden'); btn.classList.remove('flex'); } }
  const cnt = document.getElementById(map.cnt); if(cnt) cnt.textContent = count;
  const wrap = document.getElementById(map.wrap); if(wrap) wrap.classList.toggle('hidden', count===0);
  if(scope==='inv'){
    const aw = document.getElementById('bulkAreaInvWrap'); if(aw) aw.classList.toggle('hidden', count===0);
  }
  const expBtn = document.getElementById(scope==='hh' ? 'bulkExportHHBtn' : 'bulkExportInvBtn');
  if(expBtn){ if(count>0){ expBtn.classList.remove('hidden'); expBtn.classList.add('flex'); } else { expBtn.classList.add('hidden'); expBtn.classList.remove('flex'); } }
  const expCnt = document.getElementById(scope==='hh' ? 'bulkExportHHCount' : 'bulkExportInvCount'); if(expCnt) expCnt.textContent = count;
  if(count===0){ const menu=document.getElementById(map.menu); if(menu) menu.classList.add('hidden'); }
}

window.toggleBulkStatusMenu = (scope)=>{
  const menu = document.getElementById(scope==='hh' ? 'bulkStatusHHMenu' : 'bulkStatusInvMenu');
  const other = document.getElementById(scope==='hh' ? 'bulkStatusInvMenu' : 'bulkStatusHHMenu');
  if(other) other.classList.add('hidden');
  if(menu) menu.classList.toggle('hidden');
};

// close the status menu when clicking elsewhere
document.addEventListener('click', (e)=>{
  if(!e.target.closest('#bulkStatusInvWrap')) document.getElementById('bulkStatusInvMenu')?.classList.add('hidden');
  if(!e.target.closest('#bulkStatusHHWrap')) document.getElementById('bulkStatusHHMenu')?.classList.add('hidden');
  if(!e.target.closest('#bulkAreaInvWrap')) document.getElementById('bulkAreaInvMenu')?.classList.add('hidden');
});

// Move selected showroom-Inventory units to HH Inventory in one go.
window.bulkTransferSelectedInv = async ()=>{
  if(!selectedInvIds.size) return;
  const ids = [...selectedInvIds];
  const ok = await showConfirm({
    title: `Move ${ids.length} unit${ids.length!==1?'s':''} to HH Inventory?`,
    message: `These ${ids.length} selected unit(s) move from showroom Inventory to HH Inventory (mela/outdoor). Sold ones keep their Sold status & customer; the rest show as Available there.`,
    okText: 'Yes, Move', okColorClass: 'text-bajaj-blue hover:bg-blue-50',
    iconClass: 'fa-right-left', iconColor: '#0FA4AF', iconBg: '#DFF3F4'
  });
  if(!ok) return;
  try{
    const targets = ids.map(id=>invData.find(x=>x.id===id)).filter(Boolean);
    let nextSn = await getAccurateNextSn('hh_inventory');
    let skippedDup = 0;
    for(let i=0;i<targets.length;i+=100){
      const raw = targets.slice(i, i+100);
      // a chassis that already has a document in the target list would be overwritten -> skip + report it
      const hits = await Promise.all(raw.map(s => unitDocId(s.chassis) ? getDoc(doc(db,'hh_inventory', unitDocId(s.chassis))) : null));
      const chunk = raw.filter((s, j) => !(hits[j] && hits[j].exists()));
      skippedDup += raw.length - chunk.length;
      const batch = writeBatch(db);
      chunk.forEach((s, j)=>{
        // Copy the WHOLE unit so status/soldAt/customer/price all survive;
        // only the S.N changes to fit the target list.
        const { id, ...rest } = s;
        const nref = unitDocId(rest.chassis) ? doc(db,'hh_inventory', unitDocId(rest.chassis)) : doc(collection(db,'hh_inventory'));
        batch.set(nref, { ...rest, sn: nextSn + i + j });
        chalansForUnit(s).forEach(c => batch.update(doc(db,'chalans', c.id), { unitId: nref.id }));   // keep the chalan linked
        batch.delete(doc(db,'inventory', s.id));
      });
      await batch.commit();
    }
    const movedN = targets.length - skippedDup;
    logActivity('Bulk Transferred to HH Inventory', 'inventory', { model: `${movedN} unit(s)` });
    toast(`${movedN} unit(s) moved to HH Inventory.` + (skippedDup ? ` ${skippedDup} skipped — that chassis already exists in HH Inventory.` : ''), skippedDup ? 'warn' : undefined);
    selectedInvIds.clear(); setInvSelectMode(false);
    hhPageLimit = Math.max(hhPageLimit, nextSn + targets.length + 5);
    loadHHInventory();
  }catch(e){ toast('Transfer failed: '+friendlyError(e),'err'); }
};

// Move selected HH-Inventory units back to showroom Inventory in one go.
window.bulkTransferSelectedHH = async ()=>{
  if(!selectedHHInvIds.size) return;
  const ids = [...selectedHHInvIds];
  const ok = await showConfirm({
    title: `Move ${ids.length} unit${ids.length!==1?'s':''} to Inventory?`,
    message: `These ${ids.length} selected unit(s) move from HH Inventory back to showroom Inventory. Sold ones keep their Sold status & customer; the rest show as Available.`,
    okText: 'Yes, Move', okColorClass: 'text-bajaj-blue hover:bg-blue-50',
    iconClass: 'fa-right-left', iconColor: '#0FA4AF', iconBg: '#DFF3F4'
  });
  if(!ok) return;
  try{
    const targets = ids.map(id=>hhInvData.find(x=>x.id===id)).filter(Boolean);
    let nextSn = await getAccurateNextSn('inventory');
    let skippedDup = 0;
    for(let i=0;i<targets.length;i+=100){
      const raw = targets.slice(i, i+100);
      // a chassis that already has a document in the target list would be overwritten -> skip + report it
      const hits = await Promise.all(raw.map(s => unitDocId(s.chassis) ? getDoc(doc(db,'inventory', unitDocId(s.chassis))) : null));
      const chunk = raw.filter((s, j) => !(hits[j] && hits[j].exists()));
      skippedDup += raw.length - chunk.length;
      const batch = writeBatch(db);
      chunk.forEach((s, j)=>{
        // Copy the WHOLE unit (status, soldAt, soldFrom, customer, price,
        // everything) — only the S.N changes so it slots into the target
        // list. Cherry-picking fields here is what dropped sold details.
        const { id, ...rest } = s;
        const nref = unitDocId(rest.chassis) ? doc(db,'inventory', unitDocId(rest.chassis)) : doc(collection(db,'inventory'));
        batch.set(nref, { ...rest, sn: nextSn + i + j });
        chalansForUnit(s).forEach(c => batch.update(doc(db,'chalans', c.id), { unitId: nref.id }));   // keep the chalan linked
        batch.delete(doc(db,'hh_inventory', s.id));
      });
      await batch.commit();
    }
    const movedN = targets.length - skippedDup;
    logActivity('Bulk Transferred to Inventory', 'hh_inventory', { model: `${movedN} unit(s)` });
    toast(`${movedN} unit(s) moved to Inventory.` + (skippedDup ? ` ${skippedDup} skipped — that chassis already exists in Inventory.` : ''), skippedDup ? 'warn' : undefined);
    selectedHHInvIds.clear(); setHHInvSelectMode(false);
    invPageLimit = Math.max(invPageLimit, nextSn + targets.length + 5);
    loadLiveStock();
  }catch(e){ toast('Transfer failed: '+friendlyError(e),'err'); }
};

async function bulkSetStatus(collName, dataArr, idSet, status, clearSel){
  const ids = [...idSet];
  if(!ids.length) return;
  const ok = await showConfirm({
    title: `Mark ${ids.length} unit${ids.length!==1?'s':''} as ${status}?`,
    message: status==='Available'
      ? `These ${ids.length} unit(s) will be set back to Available (in stock). Any customer name on them is cleared.`
      : `These ${ids.length} unit(s) will be marked ${status}. Existing customer names are kept — edit a unit individually if you need to set the buyer.`,
    okText: `Mark ${status}`, okColorClass: 'text-bajaj-blue hover:bg-blue-50',
    iconClass: 'fa-tag', iconColor: '#0FA4AF', iconBg: '#DFF3F4'
  });
  if(!ok) return;
  try{
    for(let i=0;i<ids.length;i+=400){
      const chunk = ids.slice(i, i+400);
      const batch = writeBatch(db);
      chunk.forEach(id=>{
        const s = dataArr.find(x=>x.id===id);
        const upd = { status };
        if(status==='Sold'){ upd.soldAt = (s && s.soldAt) ? s.soldAt : new Date(); if(s && !s.soldFrom) upd.soldFrom = (collName==='hh_inventory' ? 'Mela/Event' : 'Showroom'); }
        if(status==='Available'){ upd.customerName = ''; }
        batch.update(doc(db, collName, id), upd);
      });
      await batch.commit();
    }
    logActivity('Bulk Status Changed', collName, { model: `${ids.length} unit(s)`, customerName: status });
    toast(`${ids.length} unit(s) marked ${status}.`);
    clearSel();
  }catch(e){ toast('Update failed: '+friendlyError(e),'err'); }
}

window.bulkSetStatusInv = (status)=>{
  document.getElementById('bulkStatusInvMenu')?.classList.add('hidden');
  bulkSetStatus('inventory', invData, selectedInvIds, status, ()=>{ selectedInvIds.clear(); setInvSelectMode(false); });
};

// Bulk move selected units to an area — fills the menu from managed areas.
window.toggleBulkAreaMenu = ()=>{
  const menu = document.getElementById('bulkAreaInvMenu');
  if(!menu) return;
  const names = [];
  const seen = new Set();
  DEFAULT_AREAS.forEach(d=>{ const k=d.toLowerCase(); if(!seen.has(k)){seen.add(k); names.push(d);} });
  stockAreas.forEach(a=>{ const n=(a.name||'').trim(); const k=n.toLowerCase(); if(n && !seen.has(k)){seen.add(k); names.push(n);} });
  menu.innerHTML = names.map(n=>`<button onclick="bulkMoveToArea('${escapeJsAttr(n)}')" class="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-600"><i class="fas fa-location-dot mr-1.5 text-emerald-500"></i> ${escapeHtml(n)}</button>`).join('');
  menu.classList.toggle('hidden');
};

window.bulkMoveToArea = async (area)=>{
  document.getElementById('bulkAreaInvMenu')?.classList.add('hidden');
  const ids = [...selectedInvIds];
  if(!ids.length) return;
  const ok = await showConfirm({
    title: `Move ${ids.length} unit${ids.length!==1?'s':''} to ${area}?`,
    message: `These ${ids.length} selected unit(s) will be marked as physically in <b>${area}</b>.`,
    okText: `Move to ${area}`, okColorClass: 'text-emerald-600 hover:bg-emerald-50',
    iconClass: 'fa-location-dot', iconColor: '#298F60', iconBg: '#E4F3EC'
  });
  if(!ok) return;
  try{
    for(let i=0;i<ids.length;i+=400){
      const batch = writeBatch(db);
      ids.slice(i,i+400).forEach(id=>batch.update(doc(db,'inventory',id), { area }));
      await batch.commit();
    }
    logActivity('Bulk Area Changed','inventory',{ model:`${ids.length} unit(s)`, customerName: area });
    toast(`${ids.length} unit(s) moved to ${area}.`);
    selectedInvIds.clear(); setInvSelectMode(false);
  }catch(e){ toast('Update failed: '+friendlyError(e),'err'); }
};

window.bulkSetStatusHH = (status)=>{
  document.getElementById('bulkStatusHHMenu')?.classList.add('hidden');
  bulkSetStatus('hh_inventory', hhInvData, selectedHHInvIds, status, ()=>{ selectedHHInvIds.clear(); setHHInvSelectMode(false); });
};

// Export just the ticked units to an Excel file.
function exportUnitsToExcel(units, sheetName, filePrefix){
  if(typeof XLSX === 'undefined'){ toast('Excel library still loading — try again in a moment.','err'); return; }
  if(!units.length){ toast('Nothing selected to export.','err'); return; }
  const rows = units.map(s=>({
    'S.N': s.sn||'', 'Model': s.model||'', 'Chassis No': s.chassis||'', 'Engine No': s.engine||'',
    'Reg No': s.regNo||'', 'Colour': s.color||'', 'Make Year': s.makeYear||'', 'Status': s.status||'Available',
    'Area': s.area||'', 'Customer': s.customerName||'', 'Entry Date': _xlEntryDate(s), 'Days In Stock': _xlDaysInStock(s), 'Owner': s.ownerName||s.owner||''
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filePrefix}_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`${units.length} unit(s) exported.`);
}

window.exportSelectedInv = ()=>{
  const units = [...selectedInvIds].map(id=>invData.find(x=>x.id===id)).filter(Boolean);
  exportUnitsToExcel(units, 'Inventory', 'inventory_selected');
};

window.exportSelectedHH = ()=>{
  const units = [...selectedHHInvIds].map(id=>hhInvData.find(x=>x.id===id)).filter(Boolean);
  exportUnitsToExcel(units, 'HH Inventory', 'hh_inventory_selected');
};

window.deleteSelectedInvUnits = async ()=>{
  if(!selectedInvIds.size) return;
  if(isBulkOpRunning('inv-delete')){ toast('Already deleting — please wait for it to finish.','warn'); return; }
  const ids = [...selectedInvIds];
  const proceed = await showDangerousConfirm({
    title: `Delete ${ids.length} selected unit${ids.length!==1?'s':''}?`,
    message: `This will <b>permanently delete ${ids.length} selected unit${ids.length!==1?'s':''}</b> from inventory. This cannot be undone.<br><br>The button unlocks in 5 seconds — please make sure this is really what you want.`,
    okText: 'Delete Selected'
  });
  if(!proceed) return;
  startBulkOp('inv-delete');
  try{
    const targets = ids.map(id=>invData.find(x=>x.id===id)).filter(Boolean);
    for(let i=0;i<targets.length;i++){
      showBulkProgress('Deleting', i+1, targets.length);
      await moveToTrash('inventory', targets[i].id, targets[i]);
    }
    const chunks = [];
    for(let i=0;i<ids.length;i+=400) chunks.push(ids.slice(i,i+400));
    for(const chunk of chunks){
      const batch = writeBatch(db);
      chunk.forEach(id=>batch.delete(doc(db,'inventory',id)));
      await batch.commit();
    }
    logActivity('Bulk Deleted', 'inventory', { model: `${targets.length} unit(s)`, sn: '' });
    toast(`${ids.length} unit(s) moved to Trash.`);
    selectedInvIds.clear();
    document.getElementById('stockTable')?.classList.remove('select-mode');
    updateDeleteSelectedBtn();
  }catch(e){ toast('Delete failed: '+friendlyError(e),'err'); }
  finally{ endBulkOp('inv-delete'); hideBulkProgress(); }
};

function updateInvStats(){
  const sold = invData.filter(s=>s.status==='Sold').length;
  const booked = invData.filter(s=>s.status==='Booked').length;
  const hhSalesCount = invData.filter(s=>s.hhFlag==='Sales').length;
  const hhHideCount = invData.filter(s=>s.hhFlag==='Hide').length;
  // "Available" means truly in stock right now — a unit marked HH Hide is
  // really gone (even if its raw status field still says Available), so it
  // must not be counted here even though it isn't Sold/Booked either.
  const available = invData.filter(s=>(s.status||'Available')==='Available' && s.hhFlag!=='Hide').length;
  const invLoadedLabel = invHasMore ? invData.length+' loaded' : invData.length+' unit'+(invData.length!==1?'s':'')+' total';
  document.getElementById('invTotalChip').textContent = invLoadedLabel+'  ·  '+available+' available  ·  '+booked+' booked  ·  '+sold+' sold  ·  '+hhSalesCount+' HH Sales  ·  '+hhHideCount+' HH Hide';
  if(invHasMore) refreshPagedTotalChip('inventory', 'invTotalChip', invData.length);
  checkForHiddenUnits('inventory', invData.length, invHasMore, 'stockTable');
  const pc = { pcAll:invData.length, pcAvailable:available, pcBooked:booked, pcSold:sold, pcHHSales:hhSalesCount, pcHHHide:hhHideCount };
  Object.entries(pc).forEach(([id,val])=>{ const el=document.getElementById(id); if(el) el.textContent=val; });
}
