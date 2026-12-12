/* ==========================================================================
   js/hh/hh-inventory.js
   HH Inventory — load, stats, filters, table
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   HH INVENTORY — a separate, parallel stock list for units taken out to
   outdoor melas/events. Does not affect Live Inventory or Stock Report
   counts; it's tracked independently in its own Firestore collection.
   ═══════════════════════════════════════════════════════════════════════ */
let hhInvData = [];

let hhInvUnsub = null;

let currentEditHHInvId = null;

let hhInvStatusFilter = 'all';

let hhInvModelFilter = 'all';

let hhInvMelaFilter = 'all';

window.setHHInvMelaFilter = (v)=>{ hhInvMelaFilter = v; renderHHInvTable(); };

// Fill the HH "All Melas" dropdown from managed melas + any event names
// already typed on units, keeping the current selection.
function populateHHMelaFilter(){
  const wrap = document.getElementById('hhInvMelaFilterWrap');
  if(!wrap) return;
  const names = new Set();
  hhInvData.forEach(s=>{ const v=(s.eventName||'').trim(); if(v) names.add(v); });
  melaAreas.forEach(m=>{ const v=(m.name||'').trim(); if(v) names.add(v); });
  const sorted = [...names].sort((a,b)=>a.localeCompare(b));
  if(hhInvMelaFilter !== 'all' && !sorted.includes(hhInvMelaFilter)) hhInvMelaFilter = 'all';
  wrap.innerHTML = buildFilterSelect('setHHInvMelaFilter', hhInvMelaFilter, 'All Melas',
    sorted.map(v=>({value:v, label:v})));
}

let hhInvSearchTerm = '';

window.setHHInvModelFilter = (model)=>{
  hhInvModelFilter = model;
  if(selectedHHInvIds.size){ selectedHHInvIds.clear(); }
  renderHHInvTable();
};

function populateHHModelDropdown(){ /* model is free-text here, validated on save — nothing to populate */ }

function loadHHInventory(){
  if(hhInvUnsub) hhInvUnsub();
  const tbody = document.getElementById('hhInvTableBody');
  const q = query(collection(db,"hh_inventory"), orderBy('sn','asc'));
  hhInvUnsub = onSnapshot(q, snap=>{
    hhInvData = snap.docs.map(d=>({id:d.id,...d.data()}));
    markDashReady('hh');
    markPageReady('pg_hh');
    hhHasMore = false;
    const liveIds = new Set(hhInvData.map(s=>s.id));
    selectedHHInvIds.forEach(id=>{ if(!liveIds.has(id)) selectedHHInvIds.delete(id); });
    renderHHInvTable();
    updateHHInvStats();
    renderHHInvLoadMore();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
    if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
    if(document.getElementById('secCustomers')?.classList.contains('active')) renderCustomersPage();
  }, err=>{
    console.error('hh_inventory listener failed', err);
    tbody.innerHTML = `<tr><td colspan="11"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load HH inventory — check your connection.</p>
      <button onclick="loadHHInventory()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('HH inventory sync failed: '+err.message,'err');
  });
}

// Fills in the true collection size on a paginated table's summary chip.
// The pill counts beside it still describe only the loaded rows (getting
// per-status server counts would mean a query per status), so this just
// appends an honest "of N in total" rather than pretending the loaded
// page is everything. Failures are silent — a missing suffix is fine,
// a broken chip is not.
const pagedTotalChipCache = {};

async function refreshPagedTotalChip(collectionName, chipElId, loadedCount){
  try{
    const cached = pagedTotalChipCache[collectionName];
    let total;
    if(cached && (Date.now() - cached.at) < TOTAL_COUNT_CACHE_MS){
      total = cached.count;
    } else {
      const snap = await getCountFromServer(collection(db, collectionName));
      total = snap.data().count;
      pagedTotalChipCache[collectionName] = { count: total, at: Date.now() };
    }
    const el = document.getElementById(chipElId);
    if(!el || total <= loadedCount) return;
    if(el.textContent.startsWith(loadedCount+' loaded')){
      el.textContent = el.textContent.replace(loadedCount+' loaded', `${loadedCount} of ${total} loaded`);
    }
  }catch(e){ console.error('paged total chip refresh failed for '+collectionName, e); }
}

// Firestore's orderBy silently DROPS any document that doesn't have the
// field being ordered on. Both stock tables order by 'sn', so a unit
// saved without an S.N (an older record, an interrupted import, a
// restore) becomes completely invisible in the register — it can't be
// seen, edited, sold or deleted — while the Stock Report (which reads the
// collection with no orderBy) still counts it. That's exactly how the
// register and the report end up disagreeing. This compares the true
// server count against what actually loaded and surfaces the gap instead
// of letting it stay silent.
const _hiddenCheckSeq = {};

async function checkForHiddenUnits(colName, loadedCount, hasMore, tableId){
  const bannerId = tableId + '-hiddenWarning';
  const removeBanner = ()=>{ document.getElementById(bannerId)?.remove(); };
  if(hasMore){ removeBanner(); return; } // still paginating — can't conclude anything yet
  // This runs on every render, and renders can fire back-to-back as data
  // keeps arriving (live listeners, background sweeps, another staff
  // member's edit). Each call is an async server round-trip, so an older
  // call that happens to resolve *after* a newer one could overwrite a
  // correct, up-to-date banner (or its removal) with stale results — which
  // is exactly how "X units hidden" could still be showing by the time
  // someone clicks Repair, moments after the real gap already closed on
  // its own. Only the most recently *started* call is allowed to act.
  const mySeq = (_hiddenCheckSeq[colName] = (_hiddenCheckSeq[colName]||0) + 1);
  try{
    const snap = await getCountFromServer(collection(db, colName));
    if(_hiddenCheckSeq[colName] !== mySeq) return; // a newer check superseded this one
    const total = snap.data().count;
    const hidden = total - loadedCount;
    if(hidden <= 0){ removeBanner(); return; }
    const table = document.getElementById(tableId);
    if(!table) return;
    const host = table.closest('.overflow-x-auto') || table.parentElement;
    if(!host) return;
    let banner = document.getElementById(bannerId);
    if(!banner){
      banner = document.createElement('div');
      banner.id = bannerId;
      banner.className = 'mx-4 my-3 p-3 rounded-xl border-2 border-amber-200 bg-amber-50 flex items-start gap-3';
      host.parentElement.insertBefore(banner, host);
    }
    banner.innerHTML = `
      <i class="fas fa-triangle-exclamation text-amber-500 mt-0.5"></i>
      <div class="flex-1 min-w-0">
        <div class="text-sm font-bold text-slate-800">${hidden} unit${hidden!==1?'s are':' is'} hidden from this list</div>
        <div class="text-[11px] text-slate-500 mt-0.5">${hidden===1?'It has':'They have'} no S.N, so ${hidden===1?'it does':'they do'} not show up here — but ${hidden===1?'it still counts':'they still count'} in the Stock Report, which is why the two totals disagree. Repairing assigns the missing S.N so ${hidden===1?'it appears':'they appear'} normally.</div>
      </div>
      <button onclick="repairMissingSn('${colName}')" class="flex-shrink-0 px-3 py-1.5 bg-amber-500 text-white text-xs font-bold rounded-lg hover:bg-amber-600 transition-all">Repair</button>`;
  }catch(e){ console.error('hidden-unit check failed for '+colName, e); }
}

// Assigns an S.N to every document that's missing one, so nothing stays
// invisible behind the orderBy. Additive only — records that already have
// an S.N are left exactly as they are.
window.repairMissingSn = async (colName)=>{
  try{
    toast('Checking for hidden units…');
    const snap = await getDocs(collection(db, colName));
    const all = snap.docs.map(d=>({id:d.id, ...d.data()}));
    const hasSn = x => x.sn !== undefined && x.sn !== null && x.sn !== '' && Number.isFinite(Number(x.sn));
    const missing = all.filter(x=>!hasSn(x));
    if(!missing.length){ toast('Nothing to repair — every unit already has an S.N.'); return; }
    let next = all.filter(hasSn).reduce((m,x)=>Math.max(m, Number(x.sn)), 0) + 1;
    for(let i=0;i<missing.length;i+=400){
      const batch = writeBatch(db);
      missing.slice(i,i+400).forEach(x=>batch.update(doc(db,colName,x.id), { sn: next++ }));
      await batch.commit();
    }
    logActivity('Repaired Missing S.N', colName, { model: `${missing.length} unit(s)` });
    toast(`${missing.length} hidden unit(s) repaired — they'll appear in the list now.`);
  }catch(e){ toast('Repair failed: '+friendlyError(e),'err'); }
};

function updateHHInvStats(){
  const sold = hhInvData.filter(s=>s.status==='Sold').length;
  const booked = hhInvData.filter(s=>s.status==='Booked').length;
  const hhSalesCount = hhInvData.filter(s=>s.hhFlag==='Sales').length;
  const hhHideCount = hhInvData.filter(s=>s.hhFlag==='Hide').length;
  // "Available" means truly on display right now — a unit marked HH Hide
  // is really gone (even if its raw status field still says Available),
  // so it must not be counted here even though it isn't Sold/Booked either.
  const available = hhInvData.filter(s=>(s.status||'Available')==='Available' && s.hhFlag!=='Hide').length;
  // The table is paginated, so these counts describe what's LOADED, not
  // the whole collection — saying "total" when a later page hasn't loaded
  // yet was reporting a number that simply wasn't true (and disagreed with
  // the Stock Report, which reads every document). refreshPagedTotalChip()
  // fills in the real figure right after.
  const hhLoadedLabel = hhHasMore ? hhInvData.length+' loaded' : hhInvData.length+' unit'+(hhInvData.length!==1?'s':'')+' total';
  document.getElementById('hhInvTotalChip').textContent = hhLoadedLabel+'  ·  '+available+' available  ·  '+booked+' booked  ·  '+sold+' sold  ·  '+hhSalesCount+' HH Sales  ·  '+hhHideCount+' HH Hide';
  if(hhHasMore) refreshPagedTotalChip('hh_inventory', 'hhInvTotalChip', hhInvData.length);
  checkForHiddenUnits('hh_inventory', hhInvData.length, hhHasMore, 'hhInvTable');
  const pc = { pcHHAll:hhInvData.length, pcHHAvailable:available, pcHHBooked:booked, pcHHSold:sold, pcHHInvSales:hhSalesCount, pcHHInvHide:hhHideCount };
  Object.entries(pc).forEach(([id,val])=>{ const el=document.getElementById(id); if(el) el.textContent=val; });
}

window.setHHInvStatusFilter = (status)=>{
  hhInvStatusFilter = status;
  document.querySelectorAll('.hh-status-tab').forEach(t=>t.classList.toggle('active', t.dataset.status===status));
  if(selectedHHInvIds.size){ selectedHHInvIds.clear(); }
  renderHHInvTable();
};

function hhSearchMatches(s, q){
  return String(s.model||'').toLowerCase().includes(q)
      || String(s.chassis||'').toLowerCase().includes(q)
      || String(s.engine||'').toLowerCase().includes(q)
      || String(s.regNo||'').toLowerCase().includes(q)
      || String(s.color||'').toLowerCase().includes(q)
      || String(s.eventName||'').toLowerCase().includes(q)
      || String(s.makeYear||'').includes(q)
      || String(s.customerName||'').toLowerCase().includes(q);
}

function getFilteredHHInv(){
  let base = hhInvData;
  if(hhInvStatusFilter === 'HHSales'){
    base = base.filter(s => s.hhFlag==='Sales');
  } else if(hhInvStatusFilter === 'HHHide'){
    base = base.filter(s => s.hhFlag==='Hide');
  } else if(hhInvStatusFilter === 'Available'){
    base = base.filter(s => (s.status||'Available')==='Available' && s.hhFlag!=='Hide');
  } else if(hhInvStatusFilter !== 'all'){
    base = base.filter(s=>(s.status||'Available')===hhInvStatusFilter);
  }
  if(hhInvModelFilter !== 'all') base = base.filter(s=>s.model===hhInvModelFilter);
  if(hhInvMelaFilter !== 'all') base = base.filter(s=>(s.eventName||'')===hhInvMelaFilter);
  if(MY_FILTER.hh !== 'all') base = base.filter(s=>myYearMatch('hh', s));
  if(!hhInvSearchTerm) return base;
  const q = hhInvSearchTerm.toLowerCase().trim();
  return base.filter(s=>hhSearchMatches(s,q));
}

document.getElementById('hhInvSearch').addEventListener('input', e=>{
  hhInvSearchTerm = e.target.value;
  renderHHInvTable();
});

function renderHHInvTable(){
  if(!isPageReady('pg_hh')){ renderTableSkeleton('hhInvTableBody', 11, 6); ensurePageReadyTimeout('pg_hh', renderHHInvTable); return; }
  populateHHMelaFilter();
  const tbody = document.getElementById('hhInvTableBody');
  const list = getFilteredHHInv();
  document.getElementById('hhInvCount').textContent = hhInvData.length+' unit'+(hhInvData.length!==1?'s':'');
  populateModelFilterDropdown('hh', hhInvData, hhInvModelFilter);
  const dupIds = computeHHDuplicateIdSet();
  const dupChip = document.getElementById('hhInvDupChip');
  const resolveBtn = document.getElementById('resolveDupBtnHH');
  if(dupChip){
    if(dupIds.size>0){
      dupChip.classList.remove('hidden'); dupChip.classList.add('flex');
      dupChip.innerHTML = `<i class="fas fa-triangle-exclamation text-[10px]"></i> ${dupIds.size} duplicate${dupIds.size!==1?'s':''} found`;
      if(resolveBtn){ resolveBtn.classList.remove('hidden'); resolveBtn.classList.add('flex'); }
    } else {
      dupChip.classList.add('hidden'); dupChip.classList.remove('flex');
      if(resolveBtn){ resolveBtn.classList.add('hidden'); resolveBtn.classList.remove('flex'); }
    }
  }
  if(!list.length){
    tbody.innerHTML = `<tr><td colspan="11"><div class="py-12 text-center text-slate-400"><i class="fas fa-tents text-3xl opacity-25 block mb-2"></i><p class="text-sm">${hhInvSearchTerm?'No units match your search.':'No HH inventory yet. Add a unit above.'}</p></div></td></tr>`;
    updateDeleteSelectedHHBtn();
    return;
  }
  tbody.innerHTML = list.slice().sort((a,b)=>(Number(a.sn)||0)-(Number(b.sn)||0)).map((s,rowIdx)=>{
    const isSel = selectedHHInvIds.has(s.id);
    const isDup = dupIds.has(s.id);
    return `
    <tr class="border-b ${isDup?'border-red-100 bg-red-50/40':'border-slate-100'} ${isSel?'row-selected':''}" data-row-id="${s.id}">
      <td class="px-3 py-3 sel-col" data-th="">
        <input type="checkbox" class="hhinv-row-checkbox w-4 h-4 rounded border-slate-300 accent-bajaj-blue cursor-pointer" data-id="${s.id}" ${isSel?'checked':''} onchange="toggleSelectHHInvUnit('${s.id}', this.checked); this.closest('tr').classList.toggle('row-selected', this.checked)">
      </td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500" data-th="S.N">${rowIdx+1}<div class="text-[9px] text-slate-300 mt-0.5">#${s.sn||'—'}</div></td>
      <td class="px-4 py-3 font-semibold text-sm text-slate-800" data-th="Model">
        ${escapeHtml(s.model||'—')}
        ${isDup ? `<span class="ml-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-red-100 text-red-600 text-[9px] font-extrabold uppercase tracking-wide align-middle"><i class="fas fa-triangle-exclamation text-[8px]"></i> Duplicate</span>` : ''}
        ${agingBadgeHTML(s)}
      </td>
      <td class="px-4 py-3 font-mono text-xs ${isDup?'text-red-700':'text-slate-500'}" data-th="Chassis No">${escapeHtml(s.chassis||'—')}</td>
      <td class="px-4 py-3 font-mono text-xs text-slate-500" data-th="Engine No">${escapeHtml(s.engine||'—')}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Reg. No">${escapeHtml(s.regNo||'—')}</td>
      <td class="px-4 py-3" data-th="Colour"><span class="flex items-center gap-1.5 text-sm text-slate-600"><span class="colour-dot" style="background:${colourHex(s.color||'')}"></span>${escapeHtml(s.color||'—')}</span></td>
      <td class="px-4 py-3 my-cell" data-th="Make Year">${makeYearChipHTML(s,'hh_inventory')}</td>
      <td class="px-4 py-3 text-sm text-slate-600" data-th="Event / Mela">
        ${escapeHtml(s.eventName||'—')}
        <div class="mt-0.5">${s.owner==='other'
          ? `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[9px] font-extrabold uppercase tracking-wide"><i class="fas fa-user-tag text-[8px]"></i> ${escapeHtml(s.ownerName||'Other')}</span>`
          : s.owner==='hh'
          ? `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-600 text-[9px] font-extrabold uppercase tracking-wide"><i class="fas fa-building text-[8px]"></i> HH</span>`
          : `<span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-blue-50 text-bajaj-blue text-[9px] font-extrabold uppercase tracking-wide"><i class="fas fa-store text-[8px]"></i> Dealer</span>`}</div>
      </td>
      <td class="px-4 py-3" data-th="Status">
        <div class="flex flex-col items-end gap-1">
        <div class="flex flex-wrap justify-end items-center gap-1.5">
          ${s.status==='Sold'
            ? `<span class="badge badge-red"><i class="fas fa-circle-check"></i> Sold</span>`
            : s.status==='Booked'
            ? `<span class="badge badge-amber"><i class="fas fa-bookmark"></i> Booked</span>`
            : `<span class="badge badge-green"><i class="fas fa-circle-check"></i> Available</span>`}
          ${s.hhFlag==='Sales' ? `<span class="badge badge-blue"><i class="fas fa-bullseye"></i> HH Sales</span>` : ''}
          ${s.hhFlag==='Hide' ? `<span class="badge badge-neutral"><i class="fas fa-bullseye"></i> HH Hide (not in stock)</span>` : ''}
        </div>
        ${s.customerName ? `<div class="text-[11px] text-slate-500 font-semibold flex items-center gap-1"><i class="fas fa-user text-slate-300 text-[9px]"></i>${escapeHtml(s.customerName)}</div>` : ''}
        ${s.status==='Sold' && s.soldFrom ? `<div class="text-[10px] text-slate-400 flex items-center gap-1"><i class="fas ${s.soldFrom==='Showroom'?'fa-store':'fa-tents'} text-[8px]"></i>${escapeHtml(s.soldFrom)}</div>` : ''}
        </div>
      </td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'hh_inventory','${s.id}')" aria-label="Row actions">
          <i class="fas fa-ellipsis-vertical"></i>
        </button>
      </td>
    </tr>`;
  }).join('');
  updateDeleteSelectedHHBtn();
  if(document.getElementById('allInvTableBody')) renderAllInventoryTable();
}
