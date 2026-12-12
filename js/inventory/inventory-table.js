/* ==========================================================================
   js/inventory/inventory-table.js
   Aging badges, filtered inventory, inventory table render
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* Aging stock: how long a unit has sat in stock, flagged past a threshold
   so slow-moving units don't get forgotten on the shelf. */
const AGING_STOCK_DAYS = 60;

function stockAgeDays(u){
  const raw = u.addedAt;
  if(!raw) return null;
  const d = raw.toDate ? raw.toDate() : new Date(raw);
  if(isNaN(d.getTime())) return null;
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}

function agingBadgeHTML(u){
  const inStock = (u.status||'Available')==='Available' && u.status!=='Sold' && u.status!=='Booked' && u.hhFlag!=='Hide';
  if(!inStock) return '';
  const age = stockAgeDays(u);
  if(age===null || age < AGING_STOCK_DAYS) return '';
  const cls = age>=120 ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700';
  return `<span class="ml-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md ${cls} text-[9px] font-extrabold uppercase tracking-wide align-middle" title="In stock ${age} days"><i class="fas fa-clock text-[8px]"></i> ${age}d</span>`;
}

function getFilteredInv(){
  let base = invData;
  if(invStatusFilter === 'HHSales'){
    base = base.filter(s => s.hhFlag==='Sales');
  } else if(invStatusFilter === 'HHHide'){
    base = base.filter(s => s.hhFlag==='Hide');
  } else if(invStatusFilter === 'Available'){
    base = base.filter(s => (s.status||'Available')==='Available' && s.hhFlag!=='Hide');
  } else if(invStatusFilter !== 'all'){
    base = base.filter(s => (s.status||'Available') === invStatusFilter);
  }
  if(invModelFilter !== 'all') base = base.filter(s => s.model === invModelFilter);
  if(invAreaFilter !== 'all') base = base.filter(s => (s.area || 'Workshop') === invAreaFilter);
  if(MY_FILTER.inv !== 'all') base = base.filter(s => myYearMatch('inv', s));
  if(!invSearchTerm) return base;
  const q = invSearchTerm.toLowerCase().trim();
  return base.filter(s=>{
    return String(s.model||'').toLowerCase().includes(q)
        || String(s.chassis||'').toLowerCase().includes(q)
        || String(s.engine||'').toLowerCase().includes(q)
        || String(s.regNo||'').toLowerCase().includes(q)
        || String(s.color||'').toLowerCase().includes(q)
        || String(s.makeYear||'').includes(q)
        || String(s.customerName||'').toLowerCase().includes(q);
  });
}

function renderInvTable(list){
  const tbody=document.getElementById('stockTableBody');
  if(!isPageReady('pg_inv')){ renderTableSkeleton('stockTableBody', 11, 6); ensurePageReadyTimeout('pg_inv', ()=>renderInvTable(getFilteredInv())); return; }
  document.getElementById('invCount').textContent=list.length+' unit'+(list.length!==1?'s':'')+(invSearchTerm?' found':'');
  populateModelFilterDropdown('inv', invData, invModelFilter);
  renderInvAreaFilter();
  if(!list.length){
    tbody.innerHTML=`<tr><td colspan="11"><div class="py-12 text-center text-slate-400"><i class="fas fa-warehouse text-3xl opacity-25 block mb-2"></i><p class="text-sm">${invSearchTerm?'No units match your search.':'No inventory yet. Add a unit using the form above.'}</p></div></td></tr>`;
    updateDeleteSelectedBtn();
    return;
  }
  const dupIds = computeDuplicateIdSet();
  const dupChip = document.getElementById('invDupChip');
  const resolveBtn = document.getElementById('resolveDupBtnInv');
  if(dupIds.size>0){
    dupChip.classList.remove('hidden'); dupChip.classList.add('flex');
    dupChip.innerHTML = `<i class="fas fa-triangle-exclamation text-[10px]"></i> ${dupIds.size} duplicate${dupIds.size!==1?'s':''} found`;
    if(resolveBtn){ resolveBtn.classList.remove('hidden'); resolveBtn.classList.add('flex'); }
  } else {
    dupChip.classList.add('hidden'); dupChip.classList.remove('flex');
    if(resolveBtn){ resolveBtn.classList.add('hidden'); resolveBtn.classList.remove('flex'); }
  }
  const sorted=[...list].sort((a,b)=>(Number(a.sn)||9999)-(Number(b.sn)||9999));
  const q = invSearchTerm;
  tbody.innerHTML=sorted.map((s,rowIdx)=>{
    const isDup = dupIds.has(s.id);
    const isSel = selectedInvIds.has(s.id);
    return`<tr class="border-b ${isDup?'border-red-100 bg-red-50/40':'border-slate-100'} ${isSel?'row-selected':''}" data-row-id="${s.id}">
      <td class="px-3 py-3 sel-col" data-th="">
        <input type="checkbox" class="inv-row-checkbox w-4 h-4 rounded border-slate-300 accent-bajaj-blue cursor-pointer" data-id="${s.id}" ${isSel?'checked':''} onchange="toggleSelectInvUnit('${s.id}', this.checked); this.closest('tr').classList.toggle('row-selected', this.checked)">
      </td>
      <td class="px-4 py-3" data-th="S.N">
        <span class="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-600 text-xs font-mono font-semibold">${rowIdx+1}</span>
        <div class="text-[9px] text-slate-300 font-mono mt-0.5">#${s.sn||'—'}</div>
      </td>
      <td class="px-4 py-3 font-bold text-slate-800 text-sm whitespace-nowrap" data-th="Model">
        ${highlightMatch(s.model, q)}
        ${isDup ? `<span class="ml-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-red-100 text-red-600 text-[9px] font-extrabold uppercase tracking-wide align-middle"><i class="fas fa-triangle-exclamation text-[8px]"></i> Duplicate</span>` : ''}
        ${agingBadgeHTML(s)}
      </td>
      <td class="px-4 py-3" data-th="Area"><span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-600 text-[10px] font-bold uppercase tracking-wide" title="Area"><i class="fas fa-location-dot text-[8px]"></i> ${escapeHtml(s.area||'Workshop')}</span></td>
      <td class="px-4 py-3" data-th="Chassis No"><code class="${isDup?'bg-red-50 text-red-700 border-red-200':'bg-slate-50 text-slate-600 border-slate-200'} text-xs px-2 py-0.5 rounded-md border font-mono">${highlightMatch(s.chassis, q)}</code></td>
      <td class="px-4 py-3" data-th="Engine No"><code class="${isDup?'bg-red-50 text-red-700 border-red-200':'bg-slate-50 text-slate-600 border-slate-200'} text-xs px-2 py-0.5 rounded-md border font-mono">${highlightMatch(s.engine, q)}</code></td>
      <td class="px-4 py-3" data-th="Reg. No">${s.regNo
        ? `<span class="text-sm text-slate-700 font-medium">${highlightMatch(s.regNo, q)}</span>`
        : `<span class="text-xs text-slate-400 italic">Pending</span>`}
      </td>
      <td class="px-4 py-3" data-th="Colour">
        <span class="flex items-center gap-1.5 text-sm text-slate-600">
          <span class="colour-dot" style="background:${colourHex(s.color||'')}"></span>${highlightMatch(s.color, q)}
        </span>
      </td>
      <td class="px-4 py-3 my-cell" data-th="Make Year">${makeYearChipHTML(s,'inventory')}</td>
      <td class="px-4 py-3" data-th="Status">
        <div class="flex flex-col items-end gap-1">
        <div class="flex flex-wrap justify-end items-center gap-1.5">
          ${s.hhFlag==='Hide' ? '' :
            s.status==='Sold'
            ? `<span class="badge badge-red"><i class="fas fa-circle-check"></i> Sold</span>`
            : s.status==='Booked'
            ? `<span class="badge badge-amber"><i class="fas fa-bookmark"></i> Booked</span>`
            : `<span class="badge badge-green"><i class="fas fa-circle-check"></i> Available</span>`}
          ${s.hhFlag==='Sales' ? `<span class="badge badge-blue"><i class="fas fa-bullseye"></i> HH Sales</span>` : ''}
          ${s.hhFlag==='Hide' ? `<span class="badge badge-neutral"><i class="fas fa-bullseye"></i> HH Hide (not in stock)</span>` : ''}
        </div>
        ${s.customerName ? `<div class="text-[11px] text-slate-500 font-semibold flex items-center gap-1"><i class="fas fa-user text-slate-300 text-[9px]"></i>${escapeHtml(s.customerName)}</div>` : ''}
        </div>
      </td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'inventory','${s.id}')" aria-label="Row actions">
          <i class="fas fa-ellipsis-vertical"></i>
        </button>
      </td>
    </tr>`;
  }).join('');
  updateDeleteSelectedBtn();
  if(document.getElementById('allInvTableBody')) renderAllInventoryTable();
}
