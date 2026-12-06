/* ==========================================================================
   js/recon/recon-stock.js
   Recondition Stock — load, filters, table, form, save
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   RECONDITION STOCK — bikes a Recondition ID buys directly, not a mela or
   showroom trade-in. Fully separate collection/limit from Exchange Stock;
   Recondition IDs have full control here and no access at all to
   Exchange Stock — the two stocks are deliberately unrelated.
   ═══════════════════════════════════════════════════════════════════════ */
let reconStockData = [];

let reconStockUnsub = null;

let currentEditReconId = null;

let reconStatusFilter = 'all';

let reconSearchTerm = '';

let reconBlueBookFilePending = null;

document.getElementById('reconBlueBookFile')?.addEventListener('change', function(e){
  reconBlueBookFilePending = e.target.files[0] || null;
  const label = document.getElementById('reconBlueBookFileLabel');
  if(label) label.textContent = reconBlueBookFilePending ? reconBlueBookFilePending.name : 'No file chosen — will be saved to Document Vault, auto-renamed to Reg No + Customer Name.';
});

function loadReconStock(){
  if(reconStockUnsub) reconStockUnsub();
  const tbody = document.getElementById('reconStockTableBody');
  reconStockUnsub = onSnapshot(query(collection(db,'recondition_stock'), orderBy('sn','asc')), snap=>{
    reconStockData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_recon');
    const liveIds = new Set(reconStockData.map(s=>s.id));
    selectedReconIds.forEach(id=>{ if(!liveIds.has(id)) selectedReconIds.delete(id); });
    renderReconStockTable();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
  }, err=>{
    console.error('recondition_stock listener failed', err);
    if(tbody) tbody.innerHTML = `<tr><td colspan="10"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load recondition stock — check your connection.</p>
      <button onclick="loadReconStock()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('Recondition stock sync failed: '+friendlyError(err),'err');
  });
}

window.setReconStockStatusFilter = (status)=>{
  reconStatusFilter = status;
  document.querySelectorAll('#secReconditionStock .recon-status-tab').forEach(t=>t.classList.toggle('active', t.dataset.status===status));
  renderReconStockTable();
};

function reconSearchMatches(s,q){
  return String(s.model||'').toLowerCase().includes(q)
      || String(s.regNo||'').toLowerCase().includes(q)
      || String(s.customerName||'').toLowerCase().includes(q)
      || String(s.contact||'').toLowerCase().includes(q)
      || String(s.remarks||'').toLowerCase().includes(q)
      || String(s.sendTo||'').toLowerCase().includes(q)
      || (s.makeYear||'').toString().toLowerCase().includes(q);
}

function getFilteredReconStock(){
  let base = reconStockData;
  if(reconStatusFilter !== 'all') base = base.filter(s=>(s.status||'In Stock')===reconStatusFilter);
  if(!reconSearchTerm) return base;
  const q = reconSearchTerm.toLowerCase().trim();
  return base.filter(s=>reconSearchMatches(s,q));
}

document.getElementById('reconStockSearch')?.addEventListener('input', function(){
  reconSearchTerm = this.value;
  renderReconStockTable();
});

function reconDocBadge(label, ok){
  return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wide ${ok?'bg-emerald-50 text-emerald-600':'bg-red-50 text-red-500'}"><i class="fas ${ok?'fa-check':'fa-xmark'} text-[8px]"></i> ${label}</span>`;
}

function renderReconStockTable(){
  const tbody = document.getElementById('reconStockTableBody');
  if(!tbody) return;
  if(!isPageReady('pg_recon')){ renderTableSkeleton('reconStockTableBody', 10, 6); ensurePageReadyTimeout('pg_recon', renderReconStockTable); return; }
  const list = getFilteredReconStock();
  const total = reconStockData.length;
  const inStock = reconStockData.filter(s=>(s.status||'In Stock')==='In Stock').length;
  const sold = total - inStock;
  document.getElementById('reconStockTotalChip').textContent = total+' unit'+(total!==1?'s':'')+' total  ·  '+inStock+' in stock  ·  '+sold+' sold';
  document.getElementById('reconStockCount').textContent = list.length+' unit'+(list.length!==1?'s':'');

  const pc = { pcReconAll:total, pcReconInStock:inStock, pcReconSold:sold };
  Object.entries(pc).forEach(([id,val])=>{ const el=document.getElementById(id); if(el) el.textContent=val; });
  if(!list.length){
    tbody.innerHTML = `<tr><td colspan="10"><div class="py-12 text-center text-slate-400"><i class="fas fa-right-left text-3xl opacity-25 block mb-2"></i><p class="text-sm">${reconSearchTerm?'No units match your search.':'No recondition stock yet. Add a unit above.'}</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = list.slice().sort((a,b)=>(Number(a.sn)||0)-(Number(b.sn)||0)).map((s,rowIdx)=>{
    const valuation = s.valuation ? 'Rs. '+Number(s.valuation).toLocaleString('en-IN') : '—';
    const payableDisp = (s.additionalValuation) ? `<div class="text-[10px] text-red-500 font-semibold">- Rs.${Number(s.additionalValuation).toLocaleString('en-IN')}</div><div class="text-[11px] text-emerald-600 font-extrabold">Rs.${Number(s.payableAmount ?? (s.valuation-s.additionalValuation)).toLocaleString('en-IN')} payable</div>` : '';
    const isSel = selectedReconIds.has(s.id);
    return `
    <tr class="border-b border-slate-100 ${isSel?'row-selected':''}" data-row-id="${s.id}">
      <td class="px-3 py-3 sel-col" data-th="">
        <input type="checkbox" class="recon-row-checkbox w-4 h-4 rounded border-slate-300 accent-bajaj-blue cursor-pointer" data-id="${s.id}" ${isSel?'checked':''} onchange="toggleSelectReconStockUnit('${s.id}', this.checked); this.closest('tr').classList.toggle('row-selected', this.checked)">
      </td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500" data-th="S.N">${rowIdx+1}<div class="text-[9px] text-slate-300 mt-0.5">#${s.sn||'—'}</div></td>
      <td class="px-4 py-3 font-semibold text-sm text-slate-800" data-th="Model">${escapeHtml(s.model||'—')}
        ${s.customerName ? `<div class="text-[11px] text-slate-500 font-semibold flex items-center gap-1"><i class="fas fa-user text-slate-300 text-[9px]"></i>${escapeHtml(s.customerName)}</div>` : ''}
        ${s.contact ? `<a href="tel:${escapeHtml(s.contact)}" class="text-[11px] text-bajaj-blue font-semibold flex items-center gap-1 hover:underline"><i class="fas fa-phone text-[9px]"></i>${escapeHtml(s.contact)}</a>` : ''}
      </td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Year">${escapeHtml(s.makeYear||'—')}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Reg. No">${escapeHtml(s.regNo||'—')}</td>
      <td class="px-4 py-3 text-sm font-semibold text-slate-700" data-th="Valuation">${valuation}</td>
      <td class="px-4 py-3" data-th="Documents"><div class="flex flex-wrap gap-1">${reconDocBadge('Blue Book', s.blueBook==='yes')}${reconDocBadge('Key', s.key==='yes')}${reconDocBadge('File', s.file==='yes')}
        ${s.inspectionStatus==='Pass' ? `<span class="badge badge-green"><i class="fas fa-check"></i> Pass</span>` : `<span class="badge badge-neutral"><i class="fas fa-hourglass-half"></i> Pending</span>`}
        ${s.blueBookDocId ? `<button onclick="window.openDocPreview('${s.blueBookDocId}')" class="badge badge-blue" style="cursor:pointer;border:none"><i class="fas fa-file-lines"></i> Blue Book File</button>` : ''}</div>
        ${s.remarks ? `<div class="text-[11px] text-slate-400 mt-1 max-w-[220px] truncate" title="${escapeHtml(s.remarks)}"><i class="fas fa-note-sticky text-slate-300 text-[9px] mr-1"></i>${escapeHtml(s.remarks)}</div>` : ''}
      </td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Send To"><span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold uppercase tracking-wide"><i class="fas fa-location-dot text-[8px]"></i> ${escapeHtml(s.sendTo||'Bikers Phidim')}</span></td>
      <td class="px-4 py-3" data-th="Status">
        ${s.status==='Sold' ? `<span class="badge badge-red"><i class="fas fa-circle-check"></i> Sold</span>` : `<span class="badge badge-green"><i class="fas fa-circle-check"></i> In Stock</span>`}
      </td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'recondition_stock','${s.id}')"><i class="fas fa-ellipsis-vertical"></i></button>
      </td>
    </tr>`;
  }).join('');
  updateDeleteSelectedReconBtn();
}

/* ─── Multi-select + bulk delete (Exchange Stock) ─── */
let selectedReconIds = new Set();

function updateDeleteSelectedReconBtn(){
  const btn = document.getElementById('deleteSelectedReconBtn');
  const countEl = document.getElementById('deleteSelectedReconCount');
  const cancelBtn = document.getElementById('cancelSelectReconBtn');
  const hint = document.getElementById('selectModeHintRecon');
  if(!btn || !countEl) return;
  const inSelectMode = document.getElementById('reconStockTable')?.classList.contains('select-mode');
  countEl.textContent = selectedReconIds.size;
  if(selectedReconIds.size>0){ btn.classList.remove('hidden'); btn.classList.add('flex'); }
  else { btn.classList.add('hidden'); btn.classList.remove('flex'); }
  if(cancelBtn){
    if(inSelectMode){ cancelBtn.classList.remove('hidden'); cancelBtn.classList.add('flex'); }
    else { cancelBtn.classList.add('hidden'); cancelBtn.classList.remove('flex'); }
  }
  if(hint){
    if(inSelectMode && selectedReconIds.size===0){ hint.classList.remove('hidden'); hint.classList.add('flex'); }
    else { hint.classList.add('hidden'); hint.classList.remove('flex'); }
  }
  const selectAll = document.getElementById('reconSelectAll');
  if(selectAll){
    const visibleIds = getFilteredReconStock().map(s=>s.id);
    const allChecked = visibleIds.length>0 && visibleIds.every(id=>selectedReconIds.has(id));
    selectAll.checked = allChecked;
    selectAll.indeterminate = !allChecked && visibleIds.some(id=>selectedReconIds.has(id));
  }
}

window.setReconStockSelectMode = (on)=>{
  const table = document.getElementById('reconStockTable');
  if(table) table.classList.toggle('select-mode', on);
  if(!on) selectedReconIds.clear();
  updateDeleteSelectedReconBtn();
};

window.toggleSelectReconStockUnit = (id, checked)=>{
  if(checked) selectedReconIds.add(id); else selectedReconIds.delete(id);
  updateDeleteSelectedReconBtn();
};

window.toggleSelectAllReconStock = (checked)=>{
  const visibleIds = getFilteredReconStock().map(s=>s.id);
  if(checked) visibleIds.forEach(id=>selectedReconIds.add(id));
  else visibleIds.forEach(id=>selectedReconIds.delete(id));
  renderReconStockTable();
};

window.deleteSelectedReconStockUnits = async ()=>{
  if(!selectedReconIds.size) return;
  if(isBulkOpRunning('recon-delete')){ toast('Already deleting — please wait for it to finish.','warn'); return; }
  const ids = [...selectedReconIds];
  const proceed = await showDangerousConfirm({
    title: `Delete ${ids.length} selected unit${ids.length!==1?'s':''}?`,
    message: `This will <b>permanently delete ${ids.length} selected unit${ids.length!==1?'s':''}</b> from Recondition Stock. This cannot be undone.<br><br>The button unlocks in 5 seconds — please make sure this is really what you want.`,
    okText: 'Delete Selected'
  });
  if(!proceed) return;
  startBulkOp('recon-delete');
  try{
    const targets = ids.map(id=>reconStockData.find(x=>x.id===id)).filter(Boolean);
    for(let i=0;i<targets.length;i++){
      showBulkProgress('Deleting', i+1, targets.length);
      await moveToTrash('recondition_stock', targets[i].id, targets[i]);
    }
    for(const t of targets){ if(t.blueBookDocId) await trashLinkedBlueBook(t.blueBookDocId); }
    const chunks = [];
    for(let i=0;i<ids.length;i+=400) chunks.push(ids.slice(i,i+400));
    for(const chunk of chunks){
      const batch = writeBatch(db);
      chunk.forEach(id=>batch.delete(doc(db,'recondition_stock',id)));
      await batch.commit();
    }
    logActivity('Bulk Deleted', 'recondition_stock', { model: `${targets.length} unit(s)`, sn: '' });
    toast(`${ids.length} unit(s) moved to Trash.`);
    selectedReconIds.clear();
    document.getElementById('reconStockTable')?.classList.remove('select-mode');
    updateDeleteSelectedReconBtn();
  }catch(e){ toast('Delete failed: '+friendlyError(e),'err'); }
  finally{ endBulkOp('recon-delete'); hideBulkProgress(); }
};

// Recondition Stock's own Send To suggestions — built only from its own
// records, kept fully independent from Exchange Stock's list (the two
// stocks are deliberately unrelated).
function populateReconSendToDatalist(){
  const allSendTo = new Set();
  reconStockData.forEach(s=>{ const v=(s.sendTo||'').trim(); if(v) allSendTo.add(v); });
  const optionsHtml = [...allSendTo].sort((a,b)=>a.localeCompare(b)).map(v=>`<option value="${escapeHtml(v)}"></option>`).join('');
  const dl = document.getElementById('reconSendToOptions');
  if(dl) dl.innerHTML = optionsHtml;
}

window.openReconStockFormModal = ()=>{ populateReconSendToDatalist(); document.getElementById('reconStockFormModal').classList.add('open'); };

window.closeReconStockFormModal = ()=>{ document.getElementById('reconStockFormModal').classList.remove('open'); };

function updateReconPayableAmt(){
  const val = Number(document.getElementById('reconValuation').value) || 0;
  const add = Number(document.getElementById('reconAdditionalValuation').value) || 0;
  const payable = Math.max(0, val - add);
  document.getElementById('reconPayableAmtDisplay').textContent = 'Rs. ' + payable.toLocaleString('en-IN');
}

window.updateReconPayableAmt = updateReconPayableAmt;

window.cancelReconStockEdit = ()=>{
  currentEditReconId = null;
  ['reconModel','reconMakeYear','reconRegNo','reconValuation','reconAdditionalValuation','reconCustomerName','reconContact','reconRemarks'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('reconBlueBook').value='yes';
  document.getElementById('reconKey').value='yes';
  document.getElementById('reconFile').value='yes';
  document.getElementById('reconSendTo').value='Bikers Phidim';
  document.getElementById('reconInspection').value='Pending';
  updateReconPayableAmt();
  reconBlueBookFilePending = null;
  document.getElementById('reconBlueBookFile').value='';
  document.getElementById('reconBlueBookFileLabel').textContent = 'No file chosen — will be saved to Document Vault, auto-renamed to Reg No + Customer Name.';
  document.getElementById('reconBlueBookFileExistingLink').classList.add('hidden');
  const btn = document.getElementById('saveReconStockBtn');
  btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save Unit';
  document.getElementById('reconStockFormTitle').textContent = 'Add Recondition Stock Unit';
  const cancel = document.getElementById('cancelReconStockBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closeReconStockFormModal();
};

window._editReconStock = (id)=>{
  const s = reconStockData.find(x=>x.id===id); if(!s) return;
  document.getElementById('reconModel').value = s.model||'';
  document.getElementById('reconMakeYear').value = s.makeYear||'';
  document.getElementById('reconRegNo').value = s.regNo||'';
  document.getElementById('reconValuation').value = s.valuation??'';
  document.getElementById('reconAdditionalValuation').value = s.additionalValuation||'';
  document.getElementById('reconCustomerName').value = s.customerName||'';
  document.getElementById('reconContact').value = s.contact||'';
  document.getElementById('reconBlueBook').value = s.blueBook==='no' ? 'no' : 'yes';
  document.getElementById('reconKey').value = s.key==='no' ? 'no' : 'yes';
  document.getElementById('reconFile').value = s.file==='no' ? 'no' : 'yes';
  document.getElementById('reconRemarks').value = s.remarks||'';
  document.getElementById('reconSendTo').value = s.sendTo || 'Bikers Phidim';
  document.getElementById('reconInspection').value = s.inspectionStatus==='Pass' ? 'Pass' : 'Pending';
  updateReconPayableAmt();
  reconBlueBookFilePending = null;
  document.getElementById('reconBlueBookFile').value='';
  const existingLink = document.getElementById('reconBlueBookFileExistingLink');
  const fileLabel = document.getElementById('reconBlueBookFileLabel');
  if(s.blueBookDocId){
    const d = documents.find(x=>x.id===s.blueBookDocId);
    if(d){
      const ic = DOC_FILE_ICONS[String(d.fileExt||'').toLowerCase()] || {icon:'fa-file', color:'#64748B'};
      fileLabel.innerHTML = `<i class="fas ${ic.icon} mr-1.5" style="color:${ic.color}"></i>Current file: ${escapeHtml(d.fileName||d.name||'')}`;
    } else {
      fileLabel.textContent = 'Current file on record.';
    }
    existingLink.classList.remove('hidden');
    existingLink.onclick = (e)=>{ e.preventDefault(); window.openDocPreview(s.blueBookDocId); };
  } else {
    fileLabel.textContent = 'No file chosen — will be saved to Document Vault, auto-renamed to Reg No + Customer Name.';
    existingLink.classList.add('hidden');
  }
  currentEditReconId = id;
  const btn = document.getElementById('saveReconStockBtn');
  btn.innerHTML = '<i class="fas fa-rotate"></i> Update Unit';
  document.getElementById('reconStockFormTitle').textContent = 'Edit Recondition Unit';
  const cancel = document.getElementById('cancelReconStockBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openReconStockFormModal();
};

window._setReconStockStatus = async (id, status) => {
  const s = reconStockData.find(x=>x.id===id);
  const modelLabel = s ? escapeHtml(s.model||'this unit') : 'this unit';
  const proceed = await showConfirm({
    title: 'Mark as '+status+'?',
    message: `<b>${modelLabel}</b> will be marked <b>${status}</b>. Confirm?`,
    okText:'Confirm',
    okColorClass:'text-bajaj-blue hover:bg-blue-50',
    iconClass:'fa-rotate', iconColor:'#0FA4AF', iconBg:'#DFF3F4'
  });
  if(!proceed) return;
  try{
    await updateDoc(doc(db,'recondition_stock',id),{status});
    logActivity(status==='Sold' ? 'Marked Sold' : 'Marked In Stock', 'recondition_stock', s);
    toast('Unit marked as '+status+'.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

document.getElementById('saveReconStockBtn').addEventListener('click', async ()=>{
  if(!currentEditReconId && reconStockData.length >= MAX_RECONDITION_STOCK){
    toast(`Storage full — ${MAX_RECONDITION_STOCK} unit limit reached (Recondition Stock).`,'err');
    showLimitExceededModal('Recondition Stock Limit Reached', `Recondition Stock has reached the ${MAX_RECONDITION_STOCK} unit limit. Delete or clear out some units (Trash included) first, or reach out below to have the limit raised.`);
    return;
  }
  const modelCheck = Validate.text(document.getElementById('reconModel').value, { label:'Model Name', max:80 });
  const yearCheck = Validate.text(document.getElementById('reconMakeYear').value, { label:'Make Year', max:10 });
  const regNoCheck = Validate.text(document.getElementById('reconRegNo').value, { label:'Registration No', max:40 });
  const valuationRaw = document.getElementById('reconValuation').value;
  const remarksCheck = Validate.text(document.getElementById('reconRemarks').value, { min:0, max:500, label:'Remarks' });
  const firstErr = [modelCheck, yearCheck, regNoCheck, remarksCheck].find(c=>!c.ok);
  if(firstErr){ toast(firstErr.error,'err'); return; }
  if(valuationRaw==='' || isNaN(Number(valuationRaw)) || Number(valuationRaw)<0){ toast('Enter a valid Valuation amount.','err'); return; }
  const additionalValuationRaw = document.getElementById('reconAdditionalValuation').value;
  if(additionalValuationRaw!=='' && (isNaN(Number(additionalValuationRaw)) || Number(additionalValuationRaw)<0)){ toast('Enter a valid Additional Valuation amount.','err'); return; }
  const additionalValuation = Number(additionalValuationRaw)||0;
  if(additionalValuation > Number(valuationRaw)){ toast('Additional Valuation cannot be more than Valuation — check the numbers.','err'); return; }
  const customerName = document.getElementById('reconCustomerName').value.trim();
  const contactCheck = Validate.text(document.getElementById('reconContact').value, { min:0, max:20, label:'Contact No.' });
  if(!contactCheck.ok){ toast(contactCheck.error,'err'); return; }
  const blueBook = document.getElementById('reconBlueBook').value==='no' ? 'no' : 'yes';
  const key = document.getElementById('reconKey').value==='no' ? 'no' : 'yes';
  const file = document.getElementById('reconFile').value==='no' ? 'no' : 'yes';
  const inspectionStatus = document.getElementById('reconInspection').value==='Pass' ? 'Pass' : 'Pending';
  const sendToCheck = Validate.text(document.getElementById('reconSendTo').value, { min:0, max:60, label:'Send To' });
  if(!sendToCheck.ok){ toast(sendToCheck.error,'err'); return; }
  const sendTo = sendToCheck.value || 'Bikers Phidim';
  const payload = {
    model: modelCheck.value, makeYear: yearCheck.value, regNo: regNoCheck.value,
    valuation: Number(valuationRaw), additionalValuation, payableAmount: Number(valuationRaw)-additionalValuation,
    customerName, contact: contactCheck.value, blueBook, key, file, remarks: remarksCheck.value, sendTo, inspectionStatus
  };
  const saveBtn = document.getElementById('saveReconStockBtn');
  const saveBtnOrigHtml = saveBtn.innerHTML;
  try{
    if(reconBlueBookFilePending){
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Uploading Blue Book…';
      try{
        payload.blueBookDocId = await uploadBlueBookFile(reconBlueBookFilePending, regNoCheck.value, customerName, 'recondition_stock');
      }catch(uploadErr){
        toast('Blue Book upload failed: '+uploadErr.message,'err');
        saveBtn.disabled = false;
        saveBtn.innerHTML = saveBtnOrigHtml;
        return;
      }
    }
    if(currentEditReconId){
      await updateDoc(doc(db,'recondition_stock',currentEditReconId), payload);
      logActivity('Updated', 'recondition_stock', payload);
      toast('Recondition unit updated!');
      window.cancelReconStockEdit();
    } else {
      const nextSn = await getAccurateNextSn('recondition_stock');
      await addDoc(collection(db,'recondition_stock'), {...payload, sn:nextSn, status:'In Stock', addedAt:new Date()});
      logActivity('Added', 'recondition_stock', {...payload, sn:nextSn});
      window.cancelReconStockEdit();
      toast('Recondition unit added — S.N '+nextSn+' assigned, marked In Stock.');
    }
    // Belt-and-suspenders: force the modal shut after a successful save
    // regardless of anything above, so a partial DOM-reset hiccup can
    // never leave the popup stuck open when the save actually went through.
    document.getElementById('reconStockFormModal')?.classList.remove('open');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
  finally{
    saveBtn.disabled = false;
    saveBtn.innerHTML = saveBtnOrigHtml;
  }
});

window.exportReconStockToExcel = ()=>{
  const list = getFilteredReconStock();
  if(!list.length){ toast('Nothing to export in the current view.','warn'); return; }
  const sorted = [...list].sort((a,b)=>(Number(a.sn)||0)-(Number(b.sn)||0));
  const rows = sorted.map(s=>({
    'S.N': s.sn||'', 'Model': s.model||'', 'Make Year': s.makeYear||'', 'Reg. No': s.regNo||'',
    'Valuation': s.valuation||0, 'Additional Valuation': s.additionalValuation||0, 'Payable Amount': s.payableAmount ?? ((s.valuation||0)-(s.additionalValuation||0)),
    'Blue Book': s.blueBook==='yes'?'Yes':'No', 'Key': s.key==='yes'?'Yes':'No',
    'File': s.file==='yes'?'Yes':'No', 'Ownership Transfer': s.inspectionStatus||'Pending', 'Customer': s.customerName||'', 'Contact': s.contact||'', 'Status': s.status||'In Stock', 'Send To': s.sendTo||'Bikers Phidim', 'Remarks': s.remarks||''
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:6},{wch:24},{wch:10},{wch:18},{wch:12},{wch:14},{wch:14},{wch:10},{wch:8},{wch:8},{wch:10},{wch:22},{wch:14},{wch:10},{wch:16},{wch:30}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Recondition Stock');
  XLSX.writeFile(wb, `recondition_stock_export_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} unit(s).`);
};

window.loadReconStock = loadReconStock;
