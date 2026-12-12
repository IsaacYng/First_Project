/* ==========================================================================
   js/inventory/all-inventory.js
   All Inventory — read-only combined view of Inventory + HH Inventory
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   ALL INVENTORY — read-only combined view of Inventory + HH Inventory,
   used to eyeball the whole stock (and spot cross-collection duplicates)
   in one place without switching pages.
   ═══════════════════════════════════════════════════════════════════════ */
let allInvSourceFilter = 'all';

let allInvModelFilter = 'all';

let allInvSearchTerm = '';

window.setAllInvSourceFilter = (src)=>{
  allInvSourceFilter = src;
  document.querySelectorAll('.allinv-source-tab').forEach(t=>t.classList.toggle('active', t.dataset.source===src));
  renderAllInventoryTable();
};

window.setAllInvModelFilter = (model)=>{
  allInvModelFilter = model;
  renderAllInventoryTable();
};

document.getElementById('allInvSearch')?.addEventListener('input', function(){
  allInvSearchTerm = this.value;
  renderAllInventoryTable();
});

function renderAllInventoryTable(){
  const tbody = document.getElementById('allInvTableBody');
  if(!tbody) return;
  const invDupIds = computeDuplicateIdSet();
  const hhDupIds = computeHHDuplicateIdSet();
  let combined = [
    ...invData.map(s=>({ ...s, __source:'inventory', __isDup: invDupIds.has(s.id) })),
    ...hhInvData.map(s=>({ ...s, __source:'hh_inventory', __isDup: hhDupIds.has(s.id) }))
  ];
  if(allInvSourceFilter !== 'all') combined = combined.filter(s=>s.__source===allInvSourceFilter);
  if(allInvModelFilter !== 'all') combined = combined.filter(s=>s.model===allInvModelFilter);
  if(MY_FILTER.allinv !== 'all') combined = combined.filter(s=>myYearMatch('allinv', s));
  const q = allInvSearchTerm.toLowerCase().trim();
  if(q){
    combined = combined.filter(s=>
      String(s.model||'').toLowerCase().includes(q) ||
      String(s.chassis||'').toLowerCase().includes(q) ||
      String(s.engine||'').toLowerCase().includes(q) ||
      String(s.regNo||'').toLowerCase().includes(q) ||
      String(s.color||'').toLowerCase().includes(q) ||
      String(s.makeYear||'').includes(q) ||
      String(s.customerName||'').toLowerCase().includes(q)
    );
  }
  document.getElementById('allInvCount').textContent = combined.length+' unit'+(combined.length!==1?'s':'');
  populateModelFilterDropdown('allinv', [...invData, ...hhInvData], allInvModelFilter);
  updateStorageUsageChip();
  const dupChip = document.getElementById('allInvDupChip');
  const resolveBtn = document.getElementById('resolveDupBtnAll');
  const totalDups = combined.filter(s=>s.__isDup).length;
  if(dupChip){
    if(totalDups>0){
      dupChip.classList.remove('hidden'); dupChip.classList.add('flex'); dupChip.innerHTML = `<i class="fas fa-triangle-exclamation text-[10px]"></i> ${totalDups} duplicate${totalDups!==1?'s':''} found`;
      if(resolveBtn){ resolveBtn.classList.remove('hidden'); resolveBtn.classList.add('flex'); }
    } else {
      dupChip.classList.add('hidden'); dupChip.classList.remove('flex');
      if(resolveBtn){ resolveBtn.classList.add('hidden'); resolveBtn.classList.remove('flex'); }
    }
  }
  if(!combined.length){
    tbody.innerHTML = `<tr><td colspan="9"><div class="py-12 text-center text-slate-400"><i class="fas fa-layer-group text-3xl opacity-25 block mb-2"></i><p class="text-sm">${q?'No units match your search.':'No inventory yet.'}</p></div></td></tr>`;
    return;
  }
  const sorted = combined.sort((a,b)=> (a.__source===b.__source ? (Number(a.sn)||9999)-(Number(b.sn)||9999) : (a.__source==='inventory'?-1:1)));
  tbody.innerHTML = sorted.map((s,idx)=>{
    // Inventory and HH Inventory each keep their own S.N sequence, so a
    // combined/filtered view of both mixes two independently-numbered
    // lists — e.g. 1,1,2,4,6 rather than a clean 1,2,3… Showing a running
    // row number here (recalculated for whatever's currently filtered)
    // keeps this table readable, while the real per-collection S.N is
    // still shown underneath in small text for cross-referencing against
    // the Inventory / HH Inventory tab it actually lives in.
    const displaySn = idx+1;
    const isHH = s.__source==='hh_inventory';
    const sourceBadge = isHH
      ? `<span class="badge badge-amber"><i class="fas fa-tents"></i> HH</span>`
      : `<span class="badge badge-blue"><i class="fas fa-warehouse"></i> Inventory</span>`;
    let statusHtml;
    if(isHH){
      statusHtml = s.status==='Sold' ? `<span class="badge badge-red"><i class="fas fa-circle-check"></i> Sold</span>`
        : s.status==='Booked' ? `<span class="badge badge-amber"><i class="fas fa-bookmark"></i> Booked</span>`
        : `<span class="badge badge-green"><i class="fas fa-circle-check"></i> Available</span>`;
    } else {
      statusHtml = s.hhFlag==='Hide' ? '' :
        s.status==='Sold' ? `<span class="badge badge-red"><i class="fas fa-circle-check"></i> Sold</span>`
        : s.status==='Booked' ? `<span class="badge badge-amber"><i class="fas fa-bookmark"></i> Booked</span>`
        : `<span class="badge badge-green"><i class="fas fa-circle-check"></i> Available</span>`;
      statusHtml += s.hhFlag==='Sales' ? ` <span class="badge badge-blue"><i class="fas fa-bullseye"></i> HH Sales</span>` : '';
      statusHtml += s.hhFlag==='Hide' ? ` <span class="badge badge-neutral"><i class="fas fa-bullseye"></i> HH Hide</span>` : '';
    }
    return `<tr class="border-b ${s.__isDup?'border-red-100 bg-red-50/40':'border-slate-100'}">
      <td class="px-4 py-3" data-th="Source">${sourceBadge}</td>
      <td class="px-4 py-3 font-mono text-xs text-slate-500" data-th="S.N">${displaySn}<div class="text-[9px] text-slate-300 font-sans">${isHH?'HH':'Inv'} #${s.sn||'—'}</div></td>
      <td class="px-4 py-3 font-bold text-slate-800 text-sm whitespace-nowrap" data-th="Model">
        ${escapeHtml(s.model||'—')}
        ${s.__isDup ? `<span class="ml-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-red-100 text-red-600 text-[9px] font-extrabold uppercase tracking-wide align-middle"><i class="fas fa-triangle-exclamation text-[8px]"></i> Duplicate</span>` : ''}
      </td>
      <td class="px-4 py-3" data-th="Chassis No"><code class="${s.__isDup?'bg-red-50 text-red-700 border-red-200':'bg-slate-50 text-slate-600 border-slate-200'} text-xs px-2 py-0.5 rounded-md border font-mono">${escapeHtml(s.chassis||'—')}</code></td>
      <td class="px-4 py-3 font-mono text-xs text-slate-500" data-th="Engine No">${escapeHtml(s.engine||'—')}</td>
      <td class="px-4 py-3 text-sm text-slate-700" data-th="Reg. No">${escapeHtml(s.regNo||'—')}</td>
      <td class="px-4 py-3" data-th="Colour"><span class="flex items-center gap-1.5 text-sm text-slate-600"><span class="colour-dot" style="background:${colourHex(s.color||'')}"></span>${escapeHtml(s.color||'—')}</span></td>
      <td class="px-4 py-3 my-cell" data-th="Make Year">${makeYearChipHTML({ ...s, id:s.id }, s.__source)}</td>
      <td class="px-4 py-3" data-th="Status">
        <div class="flex flex-col items-end gap-1">
        <div class="flex flex-wrap justify-end items-center gap-1.5">${statusHtml}</div>
        ${s.customerName ? `<div class="text-[11px] text-slate-500 font-semibold flex items-center gap-1"><i class="fas fa-user text-slate-300 text-[9px]"></i>${escapeHtml(s.customerName)}</div>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');
}
