/* ==========================================================================
   js/exchange/exchange-stock.js
   Exchange Stock — load, filters, table, bulk actions, form, save
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

let exBlueBookFilePending = null;

document.getElementById('exBlueBookFile')?.addEventListener('change', function(e){
  exBlueBookFilePending = e.target.files[0] || null;
  const label = document.getElementById('exBlueBookFileLabel');
  if(label) label.textContent = exBlueBookFilePending ? exBlueBookFilePending.name : 'No file chosen — will be saved to Document Vault, auto-renamed to Reg No + Customer Name.';
});

function loadExchangeStock(){
  if(exchangeUnsub) exchangeUnsub();
  const tbody = document.getElementById('exchangeTableBody');
  exchangeUnsub = onSnapshot(query(collection(db,'exchange_stock'), orderBy('sn','asc')), snap=>{
    exchangeData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markDashReady('ex');
    markPageReady('pg_ex');
    const liveIds = new Set(exchangeData.map(s=>s.id));
    selectedExchangeIds.forEach(id=>{ if(!liveIds.has(id)) selectedExchangeIds.delete(id); });
    renderExchangeTable();
    if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
    if(document.getElementById('secCustomers')?.classList.contains('active')) renderCustomersPage();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
  }, err=>{
    console.error('exchange_stock listener failed', err);
    if(tbody) tbody.innerHTML = `<tr><td colspan="10"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load exchange stock — check your connection.</p>
      <button onclick="loadExchangeStock()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('Exchange stock sync failed: '+friendlyError(err),'err');
  });
}

window.setExchangeStatusFilter = (status)=>{
  exchangeStatusFilter = status;
  document.querySelectorAll('#secExchange .ex-status-tab').forEach(t=>t.classList.toggle('active', t.dataset.status===status));
  renderExchangeTable();
};

window.setExchangeSendToFilter = (sendTo)=>{
  exchangeSendToFilter = sendTo;
  renderExchangeTable();
};

window.setExchangeModelFilter = (model)=>{
  exchangeModelFilter = model;
  renderExchangeTable();
};

window.setExchangeMelaFilter = (mela)=>{
  exchangeMelaFilter = mela;
  renderExchangeTable();
};

function exSearchMatches(s,q){
  return String(s.model||'').toLowerCase().includes(q)
      || String(s.regNo||'').toLowerCase().includes(q)
      || String(s.customerName||'').toLowerCase().includes(q)
      || String(s.contact||'').toLowerCase().includes(q)
      || String(s.mela||'').toLowerCase().includes(q)
      || String(s.remarks||'').toLowerCase().includes(q)
      || String(s.sendTo||'').toLowerCase().includes(q)
      || (s.makeYear||'').toString().toLowerCase().includes(q);
}

function getFilteredExchange(){
  let base = exchangeData;
  if(exchangeStatusFilter !== 'all') base = base.filter(s=>(s.status||'In Stock')===exchangeStatusFilter);
  if(exchangeSendToFilter !== 'all') base = base.filter(s=>(s.sendTo||'Bikers Phidim')===exchangeSendToFilter);
  if(exchangeModelFilter !== 'all') base = base.filter(s=>(s.model||'')===exchangeModelFilter);
  if(exchangeMelaFilter !== 'all') base = base.filter(s=>(s.mela||'(No Mela)')===exchangeMelaFilter);
  if(!exchangeSearchTerm) return base;
  const q = exchangeSearchTerm.toLowerCase().trim();
  return base.filter(s=>exSearchMatches(s,q));
}

document.getElementById('exchangeSearch')?.addEventListener('input', function(){
  exchangeSearchTerm = this.value;
  renderExchangeTable();
});

function exDocBadge(label, ok){
  return `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-extrabold uppercase tracking-wide ${ok?'bg-emerald-50 text-emerald-600':'bg-red-50 text-red-500'}"><i class="fas ${ok?'fa-check':'fa-xmark'} text-[8px]"></i> ${label}</span>`;
}

function renderExchangeTable(){
  const tbody = document.getElementById('exchangeTableBody');
  if(!tbody) return;
  if(!isPageReady('pg_ex')){ renderTableSkeleton('exchangeTableBody', 10, 6); ensurePageReadyTimeout('pg_ex', renderExchangeTable); return; }
  const list = getFilteredExchange();
  const total = exchangeData.length;
  const inStock = exchangeData.filter(s=>(s.status||'In Stock')==='In Stock').length;
  const sold = total - inStock;
  document.getElementById('exchangeTotalChip').textContent = total+' unit'+(total!==1?'s':'')+' total  ·  '+inStock+' in stock  ·  '+sold+' sold';
  document.getElementById('exchangeCount').textContent = list.length+' unit'+(list.length!==1?'s':'');

  // Send To pills — one per distinct value actually in use, counted against
  // whatever the Status tab currently shows, so switching to "Sold" also
  // updates how many of each destination are sold.
  const statusScoped = exchangeStatusFilter==='all' ? exchangeData : exchangeData.filter(s=>(s.status||'In Stock')===exchangeStatusFilter);
  const sendToCounts = {};
  statusScoped.forEach(s=>{ const k = s.sendTo || 'Bikers Phidim'; sendToCounts[k] = (sendToCounts[k]||0)+1; });
  const sendToKeys = Object.keys(sendToCounts).sort((a,b)=> a==='Showroom' ? -1 : b==='Showroom' ? 1 : sendToCounts[b]-sendToCounts[a]);
  if(!sendToKeys.includes(exchangeSendToFilter) && exchangeSendToFilter!=='all') exchangeSendToFilter = 'all';
  const wrap = document.getElementById('exchangeSendToFilterWrap');
  if(wrap){
    wrap.className = ''; // drop the pill-scroll styling
    wrap.innerHTML = buildFilterSelect('setExchangeSendToFilter', exchangeSendToFilter,
      `All Destinations (${statusScoped.length})`, sendToKeys.map(k=>({value:k, label:`${k} (${sendToCounts[k]})`})));
  }

  // Model dropdown — same idea. Exchange models are free text (any brand),
  // built from whatever's actually on file.
  const modelCounts = {};
  statusScoped.forEach(s=>{ const k = (s.model||'').trim(); if(k) modelCounts[k] = (modelCounts[k]||0)+1; });
  const modelKeys = Object.keys(modelCounts).sort((a,b)=>modelCounts[b]-modelCounts[a]);
  if(!modelKeys.includes(exchangeModelFilter) && exchangeModelFilter!=='all') exchangeModelFilter = 'all';
  const modelWrap = document.getElementById('exchangeModelFilterWrap');
  if(modelWrap){
    modelWrap.className = '';
    modelWrap.innerHTML = modelKeys.length <= 1 ? '' : buildFilterSelect('setExchangeModelFilter', exchangeModelFilter,
      `All Models (${statusScoped.length})`, modelKeys.map(k=>({value:k, label:`${k} (${modelCounts[k]})`})));
  }

  // Mela dropdown — which mela event each unit was taken in at (separate
  // question from Send To, which is where it's currently kept).
  const melaCounts = {};
  statusScoped.forEach(s=>{ const k = (s.mela||'').trim() || '(No Mela)'; melaCounts[k] = (melaCounts[k]||0)+1; });
  const melaKeys = Object.keys(melaCounts).sort((a,b)=>melaCounts[b]-melaCounts[a]);
  if(!melaKeys.includes(exchangeMelaFilter) && exchangeMelaFilter!=='all') exchangeMelaFilter = 'all';
  const melaWrap = document.getElementById('exchangeMelaFilterWrap');
  if(melaWrap){
    melaWrap.className = '';
    melaWrap.innerHTML = melaKeys.length <= 1 ? '' : buildFilterSelect('setExchangeMelaFilter', exchangeMelaFilter,
      `All Melas (${statusScoped.length})`, melaKeys.map(k=>({value:k, label:`${k} (${melaCounts[k]})`})));
  }
  const pc = { pcExAll:total, pcExInStock:inStock, pcExSold:sold };
  Object.entries(pc).forEach(([id,val])=>{ const el=document.getElementById(id); if(el) el.textContent=val; });
  if(!list.length){
    tbody.innerHTML = `<tr><td colspan="10"><div class="py-12 text-center text-slate-400"><i class="fas fa-right-left text-3xl opacity-25 block mb-2"></i><p class="text-sm">${exchangeSearchTerm?'No units match your search.':'No exchange stock yet. Add a unit above.'}</p></div></td></tr>`;
    return;
  }
  tbody.innerHTML = list.slice().sort((a,b)=>(Number(a.sn)||0)-(Number(b.sn)||0)).map((s,rowIdx)=>{
    const valuation = s.valuation ? 'Rs. '+Number(s.valuation).toLocaleString('en-IN') : '—';
    const payableDisp = (s.additionalValuation) ? `<div class="text-[10px] text-red-500 font-semibold">- Rs.${Number(s.additionalValuation).toLocaleString('en-IN')}</div><div class="text-[11px] text-emerald-600 font-extrabold">Rs.${Number(s.payableAmount ?? (s.valuation-s.additionalValuation)).toLocaleString('en-IN')} payable</div>` : '';
    const isSel = selectedExchangeIds.has(s.id);
    return `
    <tr class="border-b border-slate-100 ${isSel?'row-selected':''}" data-row-id="${s.id}">
      <td class="px-3 py-3 sel-col" data-th="">
        <input type="checkbox" class="ex-row-checkbox w-4 h-4 rounded border-slate-300 accent-bajaj-blue cursor-pointer" data-id="${s.id}" ${isSel?'checked':''} onchange="toggleSelectExchangeUnit('${s.id}', this.checked); this.closest('tr').classList.toggle('row-selected', this.checked)">
      </td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500" data-th="S.N">${rowIdx+1}<div class="text-[9px] text-slate-300 mt-0.5">#${s.sn||'—'}</div></td>
      <td class="px-4 py-3 font-semibold text-sm text-slate-800" data-th="Model">${escapeHtml(s.model||'—')}
        ${s.customerName ? `<div class="text-[11px] text-slate-500 font-semibold flex items-center gap-1"><i class="fas fa-user text-slate-300 text-[9px]"></i>${escapeHtml(s.customerName)}</div>` : ''}
        ${s.contact ? `<a href="tel:${escapeHtml(s.contact)}" class="text-[11px] text-bajaj-blue font-semibold flex items-center gap-1 hover:underline"><i class="fas fa-phone text-[9px]"></i>${escapeHtml(s.contact)}</a>` : ''}
      </td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Year">${escapeHtml(s.makeYear||'—')}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Reg. No">${escapeHtml(s.regNo||'—')}</td>
      <td class="px-4 py-3 text-sm font-semibold text-slate-700" data-th="Valuation">${valuation}${payableDisp}</td>
      <td class="px-4 py-3" data-th="Documents"><div class="flex flex-wrap gap-1">${exDocBadge('Blue Book', s.blueBook==='yes')}${exDocBadge('Key', s.key==='yes')}${exDocBadge('File', s.file==='yes')}
        ${s.inspectionStatus==='Pass' ? `<span class="badge badge-green"><i class="fas fa-check"></i> Pass</span>` : `<span class="badge badge-neutral"><i class="fas fa-hourglass-half"></i> Pending</span>`}
        ${s.blueBookDocId ? `<button onclick="window.openDocPreview('${s.blueBookDocId}')" class="badge badge-blue" style="cursor:pointer;border:none"><i class="fas fa-file-lines"></i> Blue Book File</button>` : ''}</div>
        ${s.remarks ? `<div class="text-[11px] text-slate-400 mt-1 max-w-[220px] truncate" title="${escapeHtml(s.remarks)}"><i class="fas fa-note-sticky text-slate-300 text-[9px] mr-1"></i>${escapeHtml(s.remarks)}</div>` : ''}
      </td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Send To">
        ${s.mela ? `<div class="text-[10px] text-amber-600 font-bold uppercase tracking-wide flex items-center gap-1 mb-1"><i class="fas fa-tent text-[8px]"></i> ${escapeHtml(s.mela)}</div>` : ''}
        <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[10px] font-bold uppercase tracking-wide"><i class="fas fa-location-dot text-[8px]"></i> ${escapeHtml(s.sendTo||'Bikers Phidim')}</span>
        ${s.passArea ? `<div class="text-[10px] text-slate-400 font-semibold mt-1"><i class="fas fa-map-pin text-[8px]"></i> Pass: ${escapeHtml(s.passArea)}</div>` : ''}
      </td>
      <td class="px-4 py-3" data-th="Status">
        ${s.status==='Sold' ? `<span class="badge badge-red"><i class="fas fa-circle-check"></i> Sold</span>` : `<span class="badge badge-green"><i class="fas fa-circle-check"></i> In Stock</span>`}
      </td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'exchange_stock','${s.id}')"><i class="fas fa-ellipsis-vertical"></i></button>
      </td>
    </tr>`;
  }).join('');
  updateDeleteSelectedExBtn();
}

/* ─── Multi-select + bulk delete (Exchange Stock) ─── */
let selectedExchangeIds = new Set();

function updateDeleteSelectedExBtn(){
  const btn = document.getElementById('deleteSelectedExBtn');
  const countEl = document.getElementById('deleteSelectedExCount');
  const cancelBtn = document.getElementById('cancelSelectExBtn');
  const hint = document.getElementById('selectModeHintEx');
  if(!btn || !countEl) return;
  const inSelectMode = document.getElementById('exchangeTable')?.classList.contains('select-mode');
  countEl.textContent = selectedExchangeIds.size;
  if(selectedExchangeIds.size>0){ btn.classList.remove('hidden'); btn.classList.add('flex'); }
  else { btn.classList.add('hidden'); btn.classList.remove('flex'); }
  toggleExtraExBtns('ex', selectedExchangeIds.size);
  if(cancelBtn){
    if(inSelectMode){ cancelBtn.classList.remove('hidden'); cancelBtn.classList.add('flex'); }
    else { cancelBtn.classList.add('hidden'); cancelBtn.classList.remove('flex'); }
  }
  if(hint){
    if(inSelectMode && selectedExchangeIds.size===0){ hint.classList.remove('hidden'); hint.classList.add('flex'); }
    else { hint.classList.add('hidden'); hint.classList.remove('flex'); }
  }
  const selectAll = document.getElementById('exSelectAll');
  if(selectAll){
    const visibleIds = getFilteredExchange().map(s=>s.id);
    const allChecked = visibleIds.length>0 && visibleIds.every(id=>selectedExchangeIds.has(id));
    selectAll.checked = allChecked;
    selectAll.indeterminate = !allChecked && visibleIds.some(id=>selectedExchangeIds.has(id));
  }
}

window.setExchangeSelectMode = (on)=>{
  const table = document.getElementById('exchangeTable');
  if(table) table.classList.toggle('select-mode', on);
  if(!on) selectedExchangeIds.clear();
  updateDeleteSelectedExBtn();
};

window.toggleSelectExchangeUnit = (id, checked)=>{
  if(checked) selectedExchangeIds.add(id); else selectedExchangeIds.delete(id);
  updateDeleteSelectedExBtn();
};

window.toggleSelectAllExchange = (checked)=>{
  const visibleIds = getFilteredExchange().map(s=>s.id);
  if(checked) visibleIds.forEach(id=>selectedExchangeIds.add(id));
  else visibleIds.forEach(id=>selectedExchangeIds.delete(id));
  renderExchangeTable();
};

/* ─── Bulk transfer + export (Mela ↔ Showroom Exchange) ─── */
function toggleExtraExBtns(scope, count){
  const t = scope==='exSr' ? {tf:'bulkTransferExSrBtn', tc:'bulkTransferExSrCount', xb:'bulkExportExSrBtn', xc:'bulkExportExSrCount'}
                           : {tf:'bulkTransferExBtn',   tc:'bulkTransferExCount',   xb:'bulkExportExBtn',   xc:'bulkExportExCount'};
  [['tf','tc'],['xb','xc']].forEach(([bk,ck])=>{
    const b = document.getElementById(t[bk]); const c = document.getElementById(t[ck]);
    if(b){ if(count>0){ b.classList.remove('hidden'); b.classList.add('flex'); } else { b.classList.add('hidden'); b.classList.remove('flex'); } }
    if(c) c.textContent = count;
  });
}

async function bulkTransferExchange(fromColl, toColl, dataArr, idSet, toLabel, clearSel){
  const ids = [...idSet];
  if(!ids.length) return;
  const ok = await showConfirm({
    title: `Move ${ids.length} unit${ids.length!==1?'s':''} to ${toLabel} Exchange?`,
    message: `These ${ids.length} selected trade-in(s) move to the ${toLabel} Exchange list. Valuation, document status (Blue Book / Key / File) and remarks all carry over. Blue Book files stay linked (they're matched by Reg No + customer name).`,
    okText: 'Yes, Move', okColorClass: 'text-bajaj-blue hover:bg-blue-50',
    iconClass: 'fa-right-left', iconColor: '#0FA4AF', iconBg: '#DFF3F4'
  });
  if(!ok) return;
  try{
    const targets = ids.map(id=>dataArr.find(x=>x.id===id)).filter(Boolean);
    let nextSn = await getAccurateNextSn(toColl);
    for(let i=0;i<targets.length;i+=200){
      const chunk = targets.slice(i, i+200);
      const batch = writeBatch(db);
      chunk.forEach((s, j)=>{
        // Copy the whole trade-in record (valuation, doc status, remarks,
        // sold/status, customer) — only the S.N changes.
        const { id, ...rest } = s;
        batch.set(doc(collection(db, toColl)), { ...rest, sn: nextSn + i + j });
        batch.delete(doc(db, fromColl, s.id));
      });
      await batch.commit();
    }
    logActivity(`Bulk Moved to ${toLabel} Exchange`, fromColl, { model: `${targets.length} unit(s)` });
    toast(`${targets.length} unit(s) moved to ${toLabel} Exchange.`);
    clearSel();
  }catch(e){ toast('Transfer failed: '+friendlyError(e),'err'); }
}

window.bulkTransferExToShowroom = ()=>
  bulkTransferExchange('exchange_stock','exchange_stock_showroom', exchangeData, selectedExchangeIds, 'Showroom',
    ()=>{ selectedExchangeIds.clear(); setExchangeSelectMode(false); });

window.bulkTransferExSrToMela = ()=>
  bulkTransferExchange('exchange_stock_showroom','exchange_stock', exchangeSrData, selectedExchangeSrIds, 'Mela',
    ()=>{ selectedExchangeSrIds.clear(); setExchangeSrSelectMode(false); });

function exportExchangeUnitsToExcel(units, sheetName, filePrefix){
  if(typeof XLSX === 'undefined'){ toast('Excel library still loading — try again.','err'); return; }
  if(!units.length){ toast('Nothing selected to export.','err'); return; }
  const rows = units.map(s=>({
    'S.N': s.sn||'', 'Model': s.model||'', 'Make Year': s.makeYear||'', 'Reg No': s.regNo||'',
    'Valuation': s.valuation||0, 'Additional Valuation': s.additionalValuation||0, 'Payable Amount': s.payableAmount ?? ((s.valuation||0)-(s.additionalValuation||0)),
    'Blue Book': s.blueBook||'', 'Key': s.key||'', 'File': s.file||'',
    'Customer': s.customerName||'', 'Contact': s.contact||'', 'Pass Area': s.passArea||'', 'Mela': s.mela||'', 'Send To': s.sendTo||'', 'Status': s.status||'', 'Remarks': s.remarks||''
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${filePrefix}_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`${units.length} unit(s) exported.`);
}

window.exportSelectedEx = ()=>
  exportExchangeUnitsToExcel([...selectedExchangeIds].map(id=>exchangeData.find(x=>x.id===id)).filter(Boolean), 'Mela Exchange', 'mela_exchange_selected');

window.exportSelectedExSr = ()=>
  exportExchangeUnitsToExcel([...selectedExchangeSrIds].map(id=>exchangeSrData.find(x=>x.id===id)).filter(Boolean), 'Showroom Exchange', 'showroom_exchange_selected');

window.deleteSelectedExchangeUnits = async ()=>{
  if(!selectedExchangeIds.size) return;
  if(isBulkOpRunning('ex-delete')){ toast('Already deleting — please wait for it to finish.','warn'); return; }
  const ids = [...selectedExchangeIds];
  const proceed = await showDangerousConfirm({
    title: `Delete ${ids.length} selected unit${ids.length!==1?'s':''}?`,
    message: `This will <b>permanently delete ${ids.length} selected unit${ids.length!==1?'s':''}</b> from Exchange Stock. This cannot be undone.<br><br>The button unlocks in 5 seconds — please make sure this is really what you want.`,
    okText: 'Delete Selected'
  });
  if(!proceed) return;
  startBulkOp('ex-delete');
  try{
    const targets = ids.map(id=>exchangeData.find(x=>x.id===id)).filter(Boolean);
    for(let i=0;i<targets.length;i++){
      showBulkProgress('Deleting', i+1, targets.length);
      await moveToTrash('exchange_stock', targets[i].id, targets[i]);
    }
    // Linked Blue Book files follow their units into Trash too — same as
    // the single-unit delete path.
    for(const t of targets){ if(t.blueBookDocId) await trashLinkedBlueBook(t.blueBookDocId); }
    const chunks = [];
    for(let i=0;i<ids.length;i+=400) chunks.push(ids.slice(i,i+400));
    for(const chunk of chunks){
      const batch = writeBatch(db);
      chunk.forEach(id=>batch.delete(doc(db,'exchange_stock',id)));
      await batch.commit();
    }
    logActivity('Bulk Deleted', 'exchange_stock', { model: `${targets.length} unit(s)`, sn: '' });
    toast(`${ids.length} unit(s) moved to Trash. Tap "Fix Numbering" to close any S.N gaps.`);
    selectedExchangeIds.clear();
    document.getElementById('exchangeTable')?.classList.remove('select-mode');
    updateDeleteSelectedExBtn();
  }catch(e){ toast('Delete failed: '+friendlyError(e),'err'); }
  finally{ endBulkOp('ex-delete'); hideBulkProgress(); }
};

document.getElementById('fixExchangeSnBtn').addEventListener('click', async ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can renumber Exchange Stock.','err'); return; }
  if(!exchangeData.length){ toast('No exchange stock to renumber.','warn'); return; }
  const ok = await showConfirm({
    title: 'Fix S.N numbering?',
    message: `This will resequence all <b>${exchangeData.length}</b> exchange units to S.N 1, 2, 3… in their current order, closing any gaps left by earlier deletions. This can't be undone.`,
    okText: 'Renumber All',
    okColorClass: 'text-blue-600 hover:bg-blue-50',
    iconClass: 'fa-arrow-down-1-9', iconColor:'#0FA4AF', iconBg:'#EFEFF1'
  });
  if(!ok) return;
  const btn = document.getElementById('fixExchangeSnBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-circle-notch fa-spin text-[11px]"></i> Renumbering…';
  try{
    const sorted = [...exchangeData].sort((a,b)=>(Number(a.sn)||9999)-(Number(b.sn)||9999) || (a.id>b.id?1:-1));
    const chunks = [];
    let batch = writeBatch(db), opsInBatch = 0, changed = 0;
    sorted.forEach((s,i)=>{
      const correctSn = i+1;
      if(Number(s.sn) !== correctSn){
        batch.update(doc(db,'exchange_stock',s.id), { sn: correctSn });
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

// Send To suggestions come only from destinations actually typed across
// Mela + Showroom Exchange (Workshop, Showroom, HH Mela, etc.) — Mela
// event names used to leak in here too, which mixed up two different
// questions ("where is it now" vs "which mela was it taken in at"). Mela
// event names now live only in their own Mela datalist below.
function populateSendToDatalist(){
  const allSendTo = new Set();
  [...exchangeData, ...exchangeSrData].forEach(s=>{ const v=(s.sendTo||'').trim(); if(v) allSendTo.add(v); });
  const optionsHtml = [...allSendTo].sort((a,b)=>a.localeCompare(b)).map(v=>`<option value="${escapeHtml(v)}"></option>`).join('');
  const dl1 = document.getElementById('exSendToOptions');
  const dl2 = document.getElementById('exSrSendToOptions');
  if(dl1) dl1.innerHTML = optionsHtml;
  if(dl2) dl2.innerHTML = optionsHtml;
}

// Mela suggestions: the named events from Mela Areas management, plus
// anything already typed into a record's own Mela field (covers a mela
// that was never added to Mela Areas).
function populateMelaDatalist(){
  const allMela = new Set();
  melaAreas.forEach(m=>{ const v=(m.name||'').trim(); if(v) allMela.add(v); });
  exchangeData.forEach(s=>{ const v=(s.mela||'').trim(); if(v) allMela.add(v); });
  const optionsHtml = [...allMela].sort((a,b)=>a.localeCompare(b)).map(v=>`<option value="${escapeHtml(v)}"></option>`).join('');
  const dl = document.getElementById('exMelaOptions');
  if(dl) dl.innerHTML = optionsHtml;
}

window.openExchangeFormModal = ()=>{ populateSendToDatalist(); populateMelaDatalist(); document.getElementById('exchangeFormModal').classList.add('open'); };

window.closeExchangeFormModal = ()=>{ document.getElementById('exchangeFormModal').classList.remove('open'); };

function updateExPayableAmt(){
  const val = Number(document.getElementById('exValuation').value) || 0;
  const add = Number(document.getElementById('exAdditionalValuation').value) || 0;
  const payable = Math.max(0, val - add);
  document.getElementById('exPayableAmtDisplay').textContent = 'Rs. ' + payable.toLocaleString('en-IN');
}

window.updateExPayableAmt = updateExPayableAmt;

window.cancelExchangeEdit = ()=>{
  currentEditExchangeId = null;
  ['exModel','exMakeYear','exRegNo','exValuation','exAdditionalValuation','exCustomerName','exContact','exRemarks','exMela','exPassArea'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('exBlueBook').value='yes';
  document.getElementById('exKey').value='yes';
  document.getElementById('exFile').value='yes';
  document.getElementById('exSendTo').value='Bikers Phidim';
  document.getElementById('exInspection').value='Pending';
  updateExPayableAmt();
  exBlueBookFilePending = null;
  document.getElementById('exBlueBookFile').value='';
  document.getElementById('exBlueBookFileLabel').textContent = 'No file chosen — will be saved to Document Vault, auto-renamed to Reg No + Customer Name.';
  document.getElementById('exBlueBookFileExistingLink').classList.add('hidden');
  const btn = document.getElementById('saveExchangeBtn');
  btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save Unit';
  document.getElementById('exchangeFormTitle').textContent = 'Add Exchange Unit';
  const cancel = document.getElementById('cancelExchangeBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closeExchangeFormModal();
};

window._editExchange = (id)=>{
  const s = exchangeData.find(x=>x.id===id); if(!s) return;
  document.getElementById('exModel').value = s.model||'';
  document.getElementById('exMakeYear').value = s.makeYear||'';
  document.getElementById('exRegNo').value = s.regNo||'';
  document.getElementById('exValuation').value = s.valuation??'';
  document.getElementById('exAdditionalValuation').value = s.additionalValuation||'';
  document.getElementById('exCustomerName').value = s.customerName||'';
  document.getElementById('exContact').value = s.contact||'';
  document.getElementById('exBlueBook').value = s.blueBook==='no' ? 'no' : 'yes';
  document.getElementById('exKey').value = s.key==='no' ? 'no' : 'yes';
  document.getElementById('exFile').value = s.file==='no' ? 'no' : 'yes';
  document.getElementById('exRemarks').value = s.remarks||'';
  document.getElementById('exMela').value = s.mela||'';
  document.getElementById('exPassArea').value = s.passArea||'';
  document.getElementById('exSendTo').value = s.sendTo || 'Bikers Phidim';
  document.getElementById('exInspection').value = s.inspectionStatus==='Pass' ? 'Pass' : 'Pending';
  updateExPayableAmt();
  exBlueBookFilePending = null;
  document.getElementById('exBlueBookFile').value='';
  const existingLink = document.getElementById('exBlueBookFileExistingLink');
  const fileLabel = document.getElementById('exBlueBookFileLabel');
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
  currentEditExchangeId = id;
  const btn = document.getElementById('saveExchangeBtn');
  btn.innerHTML = '<i class="fas fa-rotate"></i> Update Unit';
  document.getElementById('exchangeFormTitle').textContent = 'Edit Exchange Unit';
  const cancel = document.getElementById('cancelExchangeBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openExchangeFormModal();
};

window._setExchangeStatus = async (id, status) => {
  const s = exchangeData.find(x=>x.id===id);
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
    await updateDoc(doc(db,'exchange_stock',id),{status});
    logActivity(status==='Sold' ? 'Marked Sold' : 'Marked In Stock', 'exchange_stock', s);
    toast('Unit marked as '+status+'.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

document.getElementById('saveExchangeBtn').addEventListener('click', async ()=>{
  if(!currentEditExchangeId && (await getAccurateCombinedExchangeCount(true)) >= MAX_EXCHANGE_STOCK){
    toast(`Storage full — ${MAX_EXCHANGE_STOCK} unit limit reached (Mela + Showroom combined).`,'err');
    showLimitExceededModal('Exchange Stock Limit Reached', `Exchange Stock (Mela + Showroom combined) has reached the ${MAX_EXCHANGE_STOCK} unit limit. Delete or clear out some units (Trash included) first, or reach out below to have the limit raised.`);
    return;
  }
  const modelCheck = Validate.text(document.getElementById('exModel').value, { label:'Model Name', max:80 });
  const yearCheck = Validate.text(document.getElementById('exMakeYear').value, { label:'Make Year', max:10 });
  const regNoCheck = Validate.text(document.getElementById('exRegNo').value, { label:'Registration No', max:40 });
  const valuationRaw = document.getElementById('exValuation').value;
  const remarksCheck = Validate.text(document.getElementById('exRemarks').value, { min:0, max:500, label:'Remarks' });
  const firstErr = [modelCheck, yearCheck, regNoCheck, remarksCheck].find(c=>!c.ok);
  if(firstErr){ toast(firstErr.error,'err'); return; }
  if(valuationRaw==='' || isNaN(Number(valuationRaw)) || Number(valuationRaw)<0){ toast('Enter a valid Valuation amount.','err'); return; }
  const additionalValuationRaw = document.getElementById('exAdditionalValuation').value;
  if(additionalValuationRaw!=='' && (isNaN(Number(additionalValuationRaw)) || Number(additionalValuationRaw)<0)){ toast('Enter a valid Additional Valuation amount.','err'); return; }
  const additionalValuation = Number(additionalValuationRaw)||0;
  if(additionalValuation > Number(valuationRaw)){ toast('Additional Valuation cannot be more than Valuation — check the numbers.','err'); return; }
  const passAreaCheck = Validate.text(document.getElementById('exPassArea').value, { min:0, max:20, label:'Pass Area' });
  if(!passAreaCheck.ok){ toast(passAreaCheck.error,'err'); return; }
  const customerName = document.getElementById('exCustomerName').value.trim();
  const contactCheck = Validate.text(document.getElementById('exContact').value, { min:0, max:20, label:'Contact No.' });
  if(!contactCheck.ok){ toast(contactCheck.error,'err'); return; }
  const blueBook = document.getElementById('exBlueBook').value==='no' ? 'no' : 'yes';
  const key = document.getElementById('exKey').value==='no' ? 'no' : 'yes';
  const file = document.getElementById('exFile').value==='no' ? 'no' : 'yes';
  const inspectionStatus = document.getElementById('exInspection').value==='Pass' ? 'Pass' : 'Pending';
  const melaCheck = Validate.text(document.getElementById('exMela').value, { min:0, max:80, label:'Mela' });
  if(!melaCheck.ok){ toast(melaCheck.error,'err'); return; }
  const sendToCheck = Validate.text(document.getElementById('exSendTo').value, { min:0, max:60, label:'Send To' });
  if(!sendToCheck.ok){ toast(sendToCheck.error,'err'); return; }
  const sendTo = sendToCheck.value || 'Bikers Phidim';
  const payload = {
    model: modelCheck.value, makeYear: yearCheck.value, regNo: regNoCheck.value,
    valuation: Number(valuationRaw), additionalValuation, payableAmount: Number(valuationRaw)-additionalValuation,
    customerName, contact: contactCheck.value, blueBook, key, file, remarks: remarksCheck.value, mela: melaCheck.value, passArea: passAreaCheck.value, sendTo, inspectionStatus
  };
  const saveBtn = document.getElementById('saveExchangeBtn');
  const saveBtnOrigHtml = saveBtn.innerHTML;
  try{
    if(exBlueBookFilePending){
      saveBtn.disabled = true;
      saveBtn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Uploading Blue Book…';
      try{
        payload.blueBookDocId = await uploadBlueBookFile(exBlueBookFilePending, regNoCheck.value, customerName, 'exchange_stock');
      }catch(uploadErr){
        toast('Blue Book upload failed: '+uploadErr.message,'err');
        saveBtn.disabled = false;
        saveBtn.innerHTML = saveBtnOrigHtml;
        return;
      }
    }
    if(currentEditExchangeId){
      await updateDoc(doc(db,'exchange_stock',currentEditExchangeId), payload);
      logActivity('Updated', 'exchange_stock', payload);
      toast('Exchange unit updated!');
      window.cancelExchangeEdit();
    } else {
      const nextSn = await getAccurateNextSn('exchange_stock');
      await addDoc(collection(db,'exchange_stock'), {...payload, sn:nextSn, status:'In Stock', addedAt:new Date()});
      logActivity('Added', 'exchange_stock', {...payload, sn:nextSn});
      window.cancelExchangeEdit();
      toast('Exchange unit added — S.N '+nextSn+' assigned, marked In Stock.');
    }
    // Belt-and-suspenders: force the modal shut after a successful save
    // regardless of anything above, so a partial DOM-reset hiccup can
    // never leave the popup stuck open when the save actually went through.
    document.getElementById('exchangeFormModal')?.classList.remove('open');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
  finally{
    saveBtn.disabled = false;
    saveBtn.innerHTML = saveBtnOrigHtml;
  }
});

window.exportExchangeToExcel = ()=>{
  const list = getFilteredExchange();
  if(!list.length){ toast('Nothing to export in the current view.','warn'); return; }
  const sorted = [...list].sort((a,b)=>(Number(a.sn)||0)-(Number(b.sn)||0));
  const rows = sorted.map(s=>({
    'S.N': s.sn||'', 'Model': s.model||'', 'Make Year': s.makeYear||'', 'Reg. No': s.regNo||'',
    'Valuation': s.valuation||0, 'Additional Valuation': s.additionalValuation||0, 'Payable Amount': s.payableAmount ?? ((s.valuation||0)-(s.additionalValuation||0)),
    'Blue Book': s.blueBook==='yes'?'Yes':'No', 'Key': s.key==='yes'?'Yes':'No',
    'File': s.file==='yes'?'Yes':'No', 'Ownership Transfer': s.inspectionStatus||'Pending', 'Customer': s.customerName||'', 'Contact': s.contact||'', 'Pass Area': s.passArea||'', 'Mela': s.mela||'', 'Status': s.status||'In Stock', 'Send To': s.sendTo||'Bikers Phidim', 'Remarks': s.remarks||''
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:6},{wch:24},{wch:10},{wch:18},{wch:12},{wch:14},{wch:14},{wch:10},{wch:8},{wch:8},{wch:10},{wch:22},{wch:14},{wch:14},{wch:20},{wch:10},{wch:16},{wch:30}];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Exchange Stock');
  XLSX.writeFile(wb, `exchange_stock_export_${new Date().toISOString().slice(0,10)}.xlsx`);
  toast(`Exported ${rows.length} unit(s).`);
};

window.loadExchangeStock = loadExchangeStock;
