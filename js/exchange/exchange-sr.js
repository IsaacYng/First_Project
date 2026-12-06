/* ==========================================================================
   js/exchange/exchange-sr.js
   Exchange Stock (Showroom) — load, filters, table, form, save
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   EXCHANGE STOCK — old bikes taken in trade from customers. Tracked
   separately from Inventory/HH Inventory since these aren't Bajaj/master-
   price-list models and carry their own paperwork status (Blue Book/Key/
   File) that matters for resale readiness.
   ═══════════════════════════════════════════════════════════════════════ */
let exchangeSrData = [];

let exchangeSrUnsub = null;

let currentEditExchangeSrId = null;

let exchangeSrStatusFilter = 'all';

let exchangeSrSendToFilter = 'all';

let exchangeSrModelFilter = 'all';

let exchangeSrSearchTerm = '';

let exSrBlueBookFilePending = null;

document.getElementById('exSrBlueBookFile')?.addEventListener('change', function(e){
  exSrBlueBookFilePending = e.target.files[0] || null;
  const label = document.getElementById('exSrBlueBookFileLabel');
  if(label) label.textContent = exSrBlueBookFilePending ? exSrBlueBookFilePending.name : 'No file chosen — will be saved to Document Vault, auto-renamed to Reg No + Customer Name.';
});

function loadExchangeSrStock(){
  if(exchangeSrUnsub) exchangeSrUnsub();
  const tbody = document.getElementById('exchangeSrTableBody');
  exchangeSrUnsub = onSnapshot(query(collection(db,'exchange_stock_showroom'), orderBy('sn','asc')), snap=>{
    exchangeSrData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markDashReady('exSr');
    markPageReady('pg_exSr');
    const liveIds = new Set(exchangeSrData.map(s=>s.id));
    selectedExchangeSrIds.forEach(id=>{ if(!liveIds.has(id)) selectedExchangeSrIds.delete(id); });
    renderExchangeSrTable();
    if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
    if(document.getElementById('secCustomers')?.classList.contains('active')) renderCustomersPage();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
  }, err=>{
    console.error('exchange_stock listener failed', err);
    if(tbody) tbody.innerHTML = `<tr><td colspan="10"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load exchange stock — check your connection.</p>
      <button onclick="loadExchangeSrStock()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('Exchange stock sync failed: '+friendlyError(err),'err');
  });
}

window.setExchangeSrStatusFilter = (status)=>{
  exchangeSrStatusFilter = status;
  document.querySelectorAll('#secExchangeSr .ex-status-tab').forEach(t=>t.classList.toggle('active', t.dataset.status===status));
  renderExchangeSrTable();
};

window.setExchangeSrSendToFilter = (sendTo)=>{
  exchangeSrSendToFilter = sendTo;
  renderExchangeSrTable();
};

window.setExchangeSrModelFilter = (model)=>{
  exchangeSrModelFilter = model;
  renderExchangeSrTable();
};

function exSrSearchMatches(s,q){
  return String(s.model||'').toLowerCase().includes(q)
      || String(s.regNo||'').toLowerCase().includes(q)
      || String(s.customerName||'').toLowerCase().includes(q)
      || String(s.contact||'').toLowerCase().includes(q)
      || String(s.remarks||'').toLowerCase().includes(q)
      || String(s.sendTo||'').toLowerCase().includes(q)
      || (s.makeYear||'').toString().toLowerCase().includes(q);
}

function getFilteredExchangeSr(){
  let base = exchangeSrData;
  if(exchangeSrStatusFilter !== 'all') base = base.filter(s=>(s.status||'In Stock')===exchangeSrStatusFilter);
  if(exchangeSrSendToFilter !== 'all') base = base.filter(s=>(s.sendTo||'Bikers Phidim')===exchangeSrSendToFilter);
  if(exchangeSrModelFilter !== 'all') base = base.filter(s=>(s.model||'')===exchangeSrModelFilter);
  if(!exchangeSrSearchTerm) return base;
  const q = exchangeSrSearchTerm.toLowerCase().trim();
  return base.filter(s=>exSrSearchMatches(s,q));
}

document.getElementById('exchangeSrSearch')?.addEventListener('input', function(){
  exchangeSrSearchTerm = this.value;
  renderExchangeSrTable();
});

function exSrDocBadge(label, ok){
  return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wide ${ok?'bg-emerald-50 text-emerald-600':'bg-red-50 text-red-500'}"><i class="fas ${ok?'fa-check':'fa-xmark'} text-[8px]"></i> ${label}</span>`;
}

function renderExchangeSrTable(){
  const tbody = document.getElementById('exchangeSrTableBody');
  if(!tbody) return;
  if(!isPageReady('pg_exSr')){ renderTableSkeleton('exchangeSrTableBody', 10, 6); ensurePageReadyTimeout('pg_exSr', renderExchangeSrTable); return; }
  const list = getFilteredExchangeSr();
  const total = exchangeSrData.length;
  const inStock = exchangeSrData.filter(s=>(s.status||'In Stock')==='In Stock').length;
  const sold = total - inStock;
  document.getElementById('exchangeSrTotalChip').textContent = total+' unit'+(total!==1?'s':'')+' total  ·  '+inStock+' in stock  ·  '+sold+' sold';
  document.getElementById('exchangeSrCount').textContent = list.length+' unit'+(list.length!==1?'s':'');

  // Send To pills — one per distinct value actually in use, counted against
  // whatever the Status tab currently shows, so switching to "Sold" also
  // updates how many of each destination are sold.
  const statusScoped = exchangeSrStatusFilter==='all' ? exchangeSrData : exchangeSrData.filter(s=>(s.status||'In Stock')===exchangeSrStatusFilter);
  const sendToCounts = {};
  statusScoped.forEach(s=>{ const k = s.sendTo || 'Bikers Phidim'; sendToCounts[k] = (sendToCounts[k]||0)+1; });
  const sendToKeys = Object.keys(sendToCounts).sort((a,b)=> a==='Showroom' ? -1 : b==='Showroom' ? 1 : sendToCounts[b]-sendToCounts[a]);
  if(!sendToKeys.includes(exchangeSrSendToFilter) && exchangeSrSendToFilter!=='all') exchangeSrSendToFilter = 'all';
  const wrap = document.getElementById('exchangeSrSendToFilterWrap');
  if(wrap){
    wrap.className = '';
    wrap.innerHTML = buildFilterSelect('setExchangeSrSendToFilter', exchangeSrSendToFilter,
      `All Destinations (${statusScoped.length})`, sendToKeys.map(k=>({value:k, label:`${k} (${sendToCounts[k]})`})));
  }

  const modelCounts = {};
  statusScoped.forEach(s=>{ const k = (s.model||'').trim(); if(k) modelCounts[k] = (modelCounts[k]||0)+1; });
  const modelKeys = Object.keys(modelCounts).sort((a,b)=>modelCounts[b]-modelCounts[a]);
  if(!modelKeys.includes(exchangeSrModelFilter) && exchangeSrModelFilter!=='all') exchangeSrModelFilter = 'all';
  const modelWrap = document.getElementById('exchangeSrModelFilterWrap');
  if(modelWrap){
    modelWrap.className = '';
    modelWrap.innerHTML = modelKeys.length <= 1 ? '' : buildFilterSelect('setExchangeSrModelFilter', exchangeSrModelFilter,
      `All Models (${statusScoped.length})`, modelKeys.map(k=>({value:k, label:`${k} (${modelCounts[k]})`})));
  }
  const pc = { pcExSrAll:total, pcExSrInStock:inStock, pcExSrSold:sold };
  Object.entries(pc).forEach(([id,val])=>{ const el=document.getElementById(id); if(el) el.textContent=val; });
  if(!list.length){
    tbody.innerHTML = `<tr><td colspan="10"><div class="py-12 text-center text-slate-400"><i class="fas fa-right-left text-3xl opacity-25 block mb-2"></i><p class="text-sm">${exchangeSrSearchTerm?'No units match your search.':'No exchange stock yet. Add a unit above.'}</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = list.slice().sort((a,b)=>(Number(a.sn)||0)-(Number(b.sn)||0)).map((s,rowIdx)=>{
    const valuation = s.valuation ? 'Rs. '+Number(s.valuation).toLocaleString('en-IN') : '—';
    const payableDisp = (s.additionalValuation) ? `<div class="text-[10px] text-red-500 font-semibold">- Rs.${Number(s.additionalValuation).toLocaleString('en-IN')}</div><div class="text-[11px] text-emerald-600 font-extrabold">Rs.${Number(s.payableAmount ?? (s.valuation-s.additionalValuation)).toLocaleString('en-IN')} payable</div>` : '';
    const isSel = selectedExchangeSrIds.has(s.id);
    return `
    <tr class="border-b border-slate-100 ${isSel?'row-selected':''}" data-row-id="${s.id}">
      <td class="px-3 py-3 sel-col" data-th="">
        <input type="checkbox" class="ex-sr-row-checkbox w-4 h-4 rounded border-slate-300 accent-bajaj-blue cursor-pointer" data-id="${s.id}" ${isSel?'checked':''} onchange="toggleSelectExchangeSrUnit('${s.id}', this.checked); this.closest('tr').classList.toggle('row-selected', this.checked)">
      </td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500" data-th="S.N">${rowIdx+1}<div class="text-[9px] text-slate-300 mt-0.5">#${s.sn||'—'}</div></td>
      <td class="px-4 py-3 font-semibold text-sm text-slate-800" data-th="Model">${escapeHtml(s.model||'—')}
        ${s.customerName ? `<div class="text-[11px] text-slate-500 font-semibold flex items-center gap-1"><i class="fas fa-user text-slate-300 text-[9px]"></i>${escapeHtml(s.customerName)}</div>` : ''}
        ${s.contact ? `<a href="tel:${escapeHtml(s.contact)}" class="text-[11px] text-bajaj-blue font-semibold flex items-center gap-1 hover:underline"><i class="fas fa-phone text-[9px]"></i>${escapeHtml(s.contact)}</a>` : ''}
      </td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Year">${escapeHtml(s.makeYear||'—')}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Reg. No">${escapeHtml(s.regNo||'—')}</td>
      <td class="px-4 py-3 text-sm font-semibold text-slate-700" data-th="Valuation">${valuation}</td>
      <td class="px-4 py-3" data-th="Documents"><div class="flex flex-wrap gap-1">${exSrDocBadge('Blue Book', s.blueBook==='yes')}${exSrDocBadge('Key', s.key==='yes')}${exSrDocBadge('File', s.file==='yes')}
        ${s.inspectionStatus==='Pass' ? `<span class="badge badge-green"><i class="fas fa-check"></i> Pass</span>` : `<span class="badge badge-neutral"><i class="fas fa-hourglass-half"></i> Pending</span>`}
        ${s.blueBookDocId ? `<button onclick="window.openDocPreview('${s.blueBookDocId}')" class="badge badge-blue" style="cursor:pointer;border:none"><i class="fas fa-file-lines"></i> Blue Book File</button>` : ''}</div>
        ${s.remarks ? `<div class="text-[11px] text-slate-400 mt-1 max-w-[220px] truncate" title="${escapeHtml(s.remarks)}"><i class="fas fa-note-sticky text-slate-300 text-[9px] mr-1"></i>${escapeHtml(s.remarks)}</div>` : ''}
      </td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Send To"><span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold uppercase tracking-wide"><i class="fas fa-location-dot text-[8px]"></i> ${escapeHtml(s.sendTo||'Bikers Phidim')}</span></td>
      <td class="px-4 py-3" data-th="Status">
        ${s.status==='Sold' ? `<span class="badge badge-red"><i class="fas fa-circle-check"></i> Sold</span>` : `<span class="badge badge-green"><i class="fas fa-circle-check"></i> In Stock</span>`}
      </td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'exchange_stock_showroom','${s.id}')"><i class="fas fa-ellipsis-vertical"></i></button>
      </td>
    </tr>`;
  }).join('');
  updateDeleteSelectedExSrBtn();
}

/* ─── Multi-select + bulk delete (Exchange Stock) ─── */
let selectedExchangeSrIds = new Set();

function updateDeleteSelectedExSrBtn(){
  const btn = document.getElementById('deleteSelectedExSrBtn');
  const countEl = document.getElementById('deleteSelectedExSrCount');
  const cancelBtn = document.getElementById('cancelSelectExSrBtn');
  const hint = document.getElementById('selectModeHintExSr');
  if(!btn || !countEl) return;
  const inSelectMode = document.getElementById('exchangeSrTable')?.classList.contains('select-mode');
  countEl.textContent = selectedExchangeSrIds.size;
  if(selectedExchangeSrIds.size>0){ btn.classList.remove('hidden'); btn.classList.add('flex'); }
  else { btn.classList.add('hidden'); btn.classList.remove('flex'); }
  toggleExtraExBtns('exSr', selectedExchangeSrIds.size);
  if(cancelBtn){
    if(inSelectMode){ cancelBtn.classList.remove('hidden'); cancelBtn.classList.add('flex'); }
    else { cancelBtn.classList.add('hidden'); cancelBtn.classList.remove('flex'); }
  }
  if(hint){
    if(inSelectMode && selectedExchangeSrIds.size===0){ hint.classList.remove('hidden'); hint.classList.add('flex'); }
    else { hint.classList.add('hidden'); hint.classList.remove('flex'); }
  }
  const selectAll = document.getElementById('exSrSelectAll');
  if(selectAll){
    const visibleIds = getFilteredExchangeSr().map(s=>s.id);
    const allChecked = visibleIds.length>0 && visibleIds.every(id=>selectedExchangeSrIds.has(id));
    selectAll.checked = allChecked;
    selectAll.indeterminate = !allChecked && visibleIds.some(id=>selectedExchangeSrIds.has(id));
  }
}

window.setExchangeSrSelectMode = (on)=>{
  const table = document.getElementById('exchangeSrTable');
  if(table) table.classList.toggle('select-mode', on);
  if(!on) selectedExchangeSrIds.clear();
  updateDeleteSelectedExSrBtn();
};

window.toggleSelectExchangeSrUnit = (id, checked)=>{
  if(checked) selectedExchangeSrIds.add(id); else selectedExchangeSrIds.delete(id);
  updateDeleteSelectedExSrBtn();
};

window.toggleSelectAllExchangeSr = (checked)=>{
  const visibleIds = getFilteredExchangeSr().map(s=>s.id);
  if(checked) visibleIds.forEach(id=>selectedExchangeSrIds.add(id));
  else visibleIds.forEach(id=>selectedExchangeSrIds.delete(id));
  renderExchangeSrTable();
};

window.deleteSelectedExchangeSrUnits = async ()=>{
  if(!selectedExchangeSrIds.size) return;
  if(isBulkOpRunning('exsr-delete')){ toast('Already deleting — please wait for it to finish.','warn'); return; }
  const ids = [...selectedExchangeSrIds];
  const proceed = await showDangerousConfirm({
    title: `Delete ${ids.length} selected unit${ids.length!==1?'s':''}?`,
    message: `This will <b>permanently delete ${ids.length} selected unit${ids.length!==1?'s':''}</b> from Exchange Stock. This cannot be undone.<br><br>The button unlocks in 5 seconds — please make sure this is really what you want.`,
    okText: 'Delete Selected'
  });
  if(!proceed) return;
  startBulkOp('exsr-delete');
  try{
    const targets = ids.map(id=>exchangeSrData.find(x=>x.id===id)).filter(Boolean);
    for(let i=0;i<targets.length;i++){
      showBulkProgress('Deleting', i+1, targets.length);
      await moveToTrash('exchange_stock_showroom', targets[i].id, targets[i]);
    }
    for(const t of targets){ if(t.blueBookDocId) await trashLinkedBlueBook(t.blueBookDocId); }
    const chunks = [];
    for(let i=0;i<ids.length;i+=400) chunks.push(ids.slice(i,i+400));
    for(const chunk of chunks){
      const batch = writeBatch(db);
      chunk.forEach(id=>batch.delete(doc(db,'exchange_stock_showroom',id)));
      await batch.commit();
    }
    logActivity('Bulk Deleted', 'exchange_stock_showroom', { model: `${targets.length} unit(s)`, sn: '' });
    toast(`${ids.length} unit(s) moved to Trash. Tap "Fix Numbering" to close any S.N gaps.`);
    selectedExchangeSrIds.clear();
    document.getElementById('exchangeSrTable')?.classList.remove('select-mode');
    updateDeleteSelectedExSrBtn();
  }catch(e){ toast('Delete failed: '+friendlyError(e),'err'); }
  finally{ endBulkOp('exsr-delete'); hideBulkProgress(); }
};

document.getElementById('fixExchangeSrSnBtn').addEventListener('click', async ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can renumber Exchange Stock.','err'); return; }
  if(!exchangeSrData.length){ toast('No exchange stock to renumber.','warn'); return; }
  const ok = await showConfirm({
    title: 'Fix S.N numbering?',
    message: `This will resequence all <b>${exchangeSrData.length}</b> exchange units to S.N 1, 2, 3… in their current order, closing any gaps left by earlier deletions. This can't be undone.`,
    okText: 'Renumber All',
    okColorClass: 'text-blue-600 hover:bg-blue-50',
    iconClass: 'fa-arrow-down-1-9', iconColor:'#0FA4AF', iconBg:'#EFEFF1'
  });
  if(!ok) return;
  const btn = document.getElementById('fixExchangeSrSnBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-circle-notch fa-spin text-[11px]"></i> Renumbering…';
  try{
    const sorted = [...exchangeSrData].sort((a,b)=>(Number(a.sn)||9999)-(Number(b.sn)||9999) || (a.id>b.id?1:-1));
    const chunks = [];
    let batch = writeBatch(db), opsInBatch = 0, changed = 0;
    sorted.forEach((s,i)=>{
      const correctSn = i+1;
      if(Number(s.sn) !== correctSn){
        batch.update(doc(db,'exchange_stock_showroom',s.id), { sn: correctSn });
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

window.openExchangeSrFormModal = ()=>{ populateSendToDatalist(); document.getElementById('exchangeSrFormModal').classList.add('open'); };

window.closeExchangeSrFormModal = ()=>{ document.getElementById('exchangeSrFormModal').classList.remove('open'); };

function updateExSrPayableAmt(){
  const val = Number(document.getElementById('exSrValuation').value) || 0;
  const add = Number(document.getElementById('exSrAdditionalValuation').value) || 0;
  const payable = Math.max(0, val - add);
  document.getElementById('exSrPayableAmtDisplay').textContent = 'Rs. ' + payable.toLocaleString('en-IN');
}

window.updateExSrPayableAmt = updateExSrPayableAmt;

window.cancelExchangeSrEdit = ()=>{
  currentEditExchangeSrId = null;
  ['exSrModel','exSrMakeYear','exSrRegNo','exSrValuation','exSrAdditionalValuation','exSrCustomerName','exSrContact','exSrRemarks'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('exSrBlueBook').value='yes';
  document.getElementById('exSrKey').value='yes';
  document.getElementById('exSrFile').value='yes';
  document.getElementById('exSrSendTo').value='Bikers Phidim';
  document.getElementById('exSrInspection').value='Pending';
  updateExSrPayableAmt();
  exSrBlueBookFilePending = null;
  document.getElementById('exSrBlueBookFile').value='';
  document.getElementById('exSrBlueBookFileLabel').textContent = 'No file chosen — will be saved to Document Vault, auto-renamed to Reg No + Customer Name.';
  document.getElementById('exSrBlueBookFileExistingLink').classList.add('hidden');
  const btn = document.getElementById('saveExchangeSrBtn');
  btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save Unit';
  document.getElementById('exchangeSrFormTitle').textContent = 'Add Exchange Unit';
  const cancel = document.getElementById('cancelExchangeSrBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closeExchangeSrFormModal();
};

window._editExchangeSr = (id)=>{
  const s = exchangeSrData.find(x=>x.id===id); if(!s) return;
  document.getElementById('exSrModel').value = s.model||'';
  document.getElementById('exSrMakeYear').value = s.makeYear||'';
  document.getElementById('exSrRegNo').value = s.regNo||'';
  document.getElementById('exSrValuation').value = s.valuation??'';
  document.getElementById('exSrAdditionalValuation').value = s.additionalValuation||'';
  document.getElementById('exSrCustomerName').value = s.customerName||'';
  document.getElementById('exSrContact').value = s.contact||'';
  document.getElementById('exSrBlueBook').value = s.blueBook==='no' ? 'no' : 'yes';
  document.getElementById('exSrKey').value = s.key==='no' ? 'no' : 'yes';
  document.getElementById('exSrFile').value = s.file==='no' ? 'no' : 'yes';
  document.getElementById('exSrRemarks').value = s.remarks||'';
  document.getElementById('exSrSendTo').value = s.sendTo || 'Bikers Phidim';
  document.getElementById('exSrInspection').value = s.inspectionStatus==='Pass' ? 'Pass' : 'Pending';
  updateExSrPayableAmt();
  exSrBlueBookFilePending = null;
  document.getElementById('exSrBlueBookFile').value='';
  const existingLink = document.getElementById('exSrBlueBookFileExistingLink');
  const fileLabel = document.getElementById('exSrBlueBookFileLabel');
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
  currentEditExchangeSrId = id;
  const btn = document.getElementById('saveExchangeSrBtn');
  btn.innerHTML = '<i class="fas fa-rotate"></i> Update Unit';
  document.getElementById('exchangeSrFormTitle').textContent = 'Edit Exchange Unit';
  const cancel = document.getElementById('cancelExchangeSrBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openExchangeSrFormModal();
};

window._setExchangeSrStatus = async (id, status) => {
  const s = exchangeSrData.find(x=>x.id===id);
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
    await updateDoc(doc(db,'exchange_stock_showroom',id),{status});
    logActivity(status==='Sold' ? 'Marked Sold' : 'Marked In Stock', 'exchange_stock_showroom', s);
    toast('Unit marked as '+status+'.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

document.getElementById('saveExchangeSrBtn').addEventListener('click', async ()=>{
  if(!currentEditExchangeSrId && (await getAccurateCombinedExchangeCount(true)) >= MAX_EXCHANGE_STOCK){
    toast(`Storage full — ${MAX_EXCHANGE_STOCK} unit limit reached (Mela + Showroom combined).`,'err');
    showLimitExceededModal('Exchange Stock Limit Reached', `Exchange Stock (Mela + Showroom combined) has reached the ${MAX_EXCHANGE_STOCK} unit limit. Delete or clear out some units (Trash included) first, or reach out below to have the limit raised.`);
    return;
  }
  const modelCheck = Validate.text(document.getElementById('exSrModel').value, { label:'Model Name', max:80 });
  const yearCheck = Validate.text(document.getElementById('exSrMakeYear').value, { label:'Make Year', max:10 });
  const regNoCheck = Validate.text(document.getElementById('exSrRegNo').value, { label:'Registration No', max:40 });
  const valuationRaw = document.getElementById('exSrValuation').value;
  const remarksCheck = Validate.text(document.getElementById('exSrRemarks').value, { min:0, max:500, label:'Remarks' });
  const firstErr = [modelCheck, yearCheck, regNoCheck, remarksCheck].find(c=>!c.ok);
  if(firstErr){ toast(firstErr.error,'err'); return; }
  if(valuationRaw==='' || isNaN(Number(valuationRaw)) || Number(valuationRaw)<0){ toast('Enter a valid Valuation amount.','err'); return; }
  const additionalValuationRaw = document.getElementById('exSrAdditionalValuation').value;
  if(additionalValuationRaw!=='' && (isNaN(Number(additionalValuationRaw)) || Number(additionalValuationRaw)<0)){ toast('Enter a valid Additional Valuation amount.','err'); return; }
  const additionalValuation = Number(additionalValuationRaw)||0;
  if(additionalValuation > Number(valuationRaw)){ toast('Additional Valuation cannot be more than Valuation — check the numbers.','err'); return; }
  const customerName = document.getElementById('exSrCustomerName').value.trim();
  const contactCheck = Validate.text(document.getElementById('exSrContact').value, { min:0, max:20, label:'Contact No.' });
  if(!contactCheck.ok){ toast(contactCheck.error,'err'); return; }
  const blueBook = document.getElementById('exSrBlueBook').value==='no' ? 'no' : 'yes';
  const key = document.getElementById('exSrKey').value==='no' ? 'no' : 'yes';
  const file = document.getElementById('exSrFile').value==='no' ? 'no' : 'yes';
  const inspectionStatus = document.getElementById('exSrInspection').value==='Pass' ? 'Pass' : 'Pending';
  const sendToCheck = Validate.text(document.getElementById('exSrSendTo').value, { min:0, max:60, label:'Send To' });
  if(!sendToCheck.ok){ toast(sendToCheck.error,'err'); return; }
  const sendTo = sendToCheck.value || 'Bikers Phidim';
  const payload = {
    model: modelCheck.value, makeYear: yearCheck.value, regNo: regNoCheck.value,
    valuation: Number(valuationRaw), additionalValuation, payableAmount: Number(valuationRaw)-additionalValuation,
    customerName, contact: contactCheck.value, blueBook, key, file, remarks: remarksCheck.value, sendTo, inspectionStatus
  };
  const saveBtn = document.getElementById('saveExchangeSrBtn');
  const saveBtnOrigHtml = saveBtn.innerHTML;
  try{
    if(exSrBlueBookFilePending){
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Uploading Blue Book…';
      try{
        payload.blueBookDocId = await uploadBlueBookFile(exSrBlueBookFilePending, regNoCheck.value, customerName, 'exchange_stock_showroom');
      }catch(uploadErr){
        toast('Blue Book upload failed: '+uploadErr.message,'err');
        saveBtn.disabled = false;
        saveBtn.innerHTML = saveBtnOrigHtml;
        return;
      }
    }
    if(currentEditExchangeSrId){
      await updateDoc(doc(db,'exchange_stock_showroom',currentEditExchangeSrId), payload);
      logActivity('Updated', 'exchange_stock_showroom', payload);
      toast('Exchange unit updated!');
      window.cancelExchangeSrEdit();
    } else {
      const nextSn = await getAccurateNextSn('exchange_stock_showroom');
      await addDoc(collection(db,'exchange_stock_showroom'), {...payload, sn:nextSn, status:'In Stock', addedAt:new Date()});
      logActivity('Added', 'exchange_stock_showroom', {...payload, sn:nextSn});
      window.cancelExchangeSrEdit();
      toast('Exchange unit added — S.N '+nextSn+' assigned, marked In Stock.');
    }
    // Belt-and-suspenders: force the modal shut after a successful save
    // regardless of anything above, so a partial DOM-reset hiccup can
    // never leave the popup stuck open when the save actually went through.
    document.getElementById('exchangeSrFormModal')?.classList.remove('open');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
  finally{
    saveBtn.disabled = false;
    saveBtn.innerHTML = saveBtnOrigHtml;
  }
});

window.exportExchangeSrToExcel = ()=>{
  const list = getFilteredExchangeSr();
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
  XLSX.utils.book_append_sheet(wb, ws, 'Exchange Stock');
  XLSX.writeFile(wb, `exchange_stock_export_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} unit(s).`);
};

window.loadExchangeSrStock = loadExchangeSrStock;
