/* ==========================================================================
   js/search/global-search.js
   Global search
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   GLOBAL SEARCH — moved here from a separate plain <script> tag. It was
   defined outside this module and referenced module-scoped data
   (invData, hhInvData, allMasterBikes, chalanData, importantData,
   exchangeData, escapeHtml) directly — ES modules never leak their
   top-level bindings to sibling <script> tags or to `window`, so every
   one of those lookups threw a silent ReferenceError the moment someone
   actually typed into the search box, leaving the results panel stuck
   on its very first "Start typing…" render no matter what was searched.
   Keeping it inside the module fixes that at the source. The topbar
   "Search records…" box used to just jump to Inventory's own search box
   no matter what page you were on (confusing — looked like it should
   search everything). This actually does: chassis, engine, model,
   customer name, chalan no, across Inventory/HH Inventory/Price List/
   Chalan Records/Important Info/Exchange Stock at once.
   ═══════════════════════════════════════════════════════════════════════ */
window.openGlobalSearch = ()=>{
  const modal = document.getElementById('globalSearchModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  const input = document.getElementById('globalSearchInput');
  input.value = '';
  document.getElementById('globalSearchResults').innerHTML = `<div class="py-10 text-center text-slate-400 text-sm"><i class="fas fa-keyboard text-2xl opacity-30 block mb-2"></i>Start typing to search everything…</div>`;
  setTimeout(()=>input.focus(), 50);
};

window.closeGlobalSearch = ()=>{
  document.getElementById('globalSearchModal').classList.add('hidden');
  document.getElementById('globalSearchModal').classList.remove('flex');
};

function globalSearchResultRow(icon, iconColor, title, subtitle, onClick){
  return `<button type="button" onclick="${onClick}" class="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors text-left border-b border-slate-50 last:border-0">
    <div class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0" style="background:${iconColor}15"><i class="fas ${icon} text-xs" style="color:${iconColor}"></i></div>
    <div class="min-w-0 flex-1">
      <div class="text-sm font-semibold text-slate-800 truncate">${title}</div>
      <div class="text-xs text-slate-400 truncate">${subtitle}</div>
    </div>
    <i class="fas fa-chevron-right text-[10px] text-slate-300"></i>
  </button>`;
}

window.runGlobalSearch = (q)=>{
  const query = q.trim().toLowerCase();
  const resultsEl = document.getElementById('globalSearchResults');
  if(!query){
    resultsEl.innerHTML = `<div class="py-10 text-center text-slate-400 text-sm"><i class="fas fa-keyboard text-2xl opacity-30 block mb-2"></i>Start typing to search everything…</div>`;
    return;
  }
  // String(...) instead of a bare (s||'') — some older records (especially
  // anything that came in through an Excel import where a cell like a
  // purely-numeric Reg No or Chalan No got read back as a JS number
  // instead of text) would otherwise crash this line entirely — a number
  // has no .toLowerCase() method, so the whole search would throw and
  // silently leave the results panel stuck on its very first "Start
  // typing…" state no matter what was typed afterward.
  const matches = s => String(s??'').toLowerCase().includes(query);
  const MAX_PER_GROUP = 5;
  let html = '';
  let total = 0;
  // Recondition IDs only work with Recondition Stock and Exchange Stock,
  // so search shows them just those plus the Price List — never
  // inventory, chalans or contacts, which carry other customers' data
  // they aren't meant to see.
  const reconLimited = currentUserRole === 'recondition';

  const invMatches = reconLimited ? [] : invData.filter(s => matches(s.model)||matches(s.chassis)||matches(s.engine)||matches(s.regNo)||matches(s.customerName)).slice(0, MAX_PER_GROUP);
  if(invMatches.length){
    html += `<div class="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Inventory</div>`;
    html += invMatches.map(s => globalSearchResultRow('fa-warehouse','#059669', escapeHtml(s.model||'—'), `${escapeHtml(s.chassis||'')} · ${escapeHtml(s.status||'')}`, `window.jumpToSearchResult('inventory','${s.id}')`)).join('');
    total += invMatches.length;
  }
  const hhMatches = reconLimited ? [] : hhInvData.filter(s => matches(s.model)||matches(s.chassis)||matches(s.engine)||matches(s.regNo)||matches(s.customerName)).slice(0, MAX_PER_GROUP);
  if(hhMatches.length){
    html += `<div class="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wide">HH Inventory</div>`;
    html += hhMatches.map(s => globalSearchResultRow('fa-tents','#0EA5E9', escapeHtml(s.model||'—'), `${escapeHtml(s.chassis||'')} · ${escapeHtml(s.status||'')}`, `window.jumpToSearchResult('hh_inventory','${s.id}')`)).join('');
    total += hhMatches.length;
  }
  const bikeMatches = allMasterBikes.filter(b => matches(b.name)).slice(0, MAX_PER_GROUP);
  if(bikeMatches.length){
    html += `<div class="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Price List</div>`;
    html += bikeMatches.map(b => globalSearchResultRow('fa-tags','#0FA4AF', escapeHtml(b.name||'—'), `Rs. ${(b.price||0).toLocaleString('en-IN')}`, `window.jumpToSearchResult('price','${b.id}')`)).join('');
    total += bikeMatches.length;
  }
  const chalanMatches = reconLimited ? [] : chalanData.filter(c => matches(c.model)||matches(c.chassis)||matches(c.custName)||matches(c.chalanNo)).slice(0, MAX_PER_GROUP);
  if(chalanMatches.length){
    html += `<div class="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Chalan Records</div>`;
    html += chalanMatches.map(c => globalSearchResultRow('fa-file-invoice','#0EA5E9', escapeHtml(c.custName||c.model||'—'), `${escapeHtml(c.model||'')} · ${escapeHtml(c.chalanNo||'')}`, `window.jumpToSearchResult('chalans','${c.id}')`)).join('');
    total += chalanMatches.length;
  }
  const impMatches = reconLimited ? [] : importantData.filter(a => matches(a.value1)||matches(a.value2)||matches(a.note)).slice(0, MAX_PER_GROUP);
  if(impMatches.length){
    html += `<div class="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Important Info</div>`;
    html += impMatches.map(a => globalSearchResultRow(a.type==='link'?'fa-link':'fa-user','#0FA4AF', escapeHtml(a.value1||'—'), escapeHtml(a.value2||''), `window.jumpToSearchResult('important','${a.id}')`)).join('');
    total += impMatches.length;
  }
  const exMatches = exchangeData.filter(s => matches(s.model)||matches(s.regNo)||matches(s.customerName)||matches(s.remarks)||matches(s.sendTo)).slice(0, MAX_PER_GROUP);
  if(exMatches.length){
    html += `<div class="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Exchange Stock</div>`;
    html += exMatches.map(s => globalSearchResultRow('fa-right-left','#EA580C', escapeHtml(s.model||'—'), `${escapeHtml(s.regNo||'')} · ${escapeHtml(s.status||'In Stock')}`, `window.jumpToSearchResult('exchange_stock','${s.id}')`)).join('');
    total += exMatches.length;
  }
  // Customers isn't its own Firestore collection — it's the same aggregated
  // index (by name, built from sold Inventory/HH Inventory + Chalans +
  // Exchanges) that the Customers page itself uses, so a match here is
  // guaranteed to open to something real.
  const custMatches = reconLimited ? [] : (typeof buildCustomerIndex==='function' ? buildCustomerIndex() : []).filter(c => matches(c.name)||matches(c.contact)).slice(0, MAX_PER_GROUP);
  if(custMatches.length){
    html += `<div class="px-4 pt-3 pb-1 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Customers</div>`;
    html += custMatches.map(c => {
      // "Which vehicle did this customer take" — jump straight to that unit's
      // actual Inventory/HH Inventory record (most recent purchase) rather
      // than a name-keyed summary. Only falls back to the customer detail
      // popup when there's no completed purchase to jump to (chalan/exchange
      // activity only, no sale on file yet).
      const bestPurchase = c.purchases.length ? c.purchases.slice().sort((a,b)=>(b.date?.getTime()||0)-(a.date?.getTime()||0))[0] : null;
      const jump = (bestPurchase && bestPurchase.id && bestPurchase.source)
        ? `window.jumpToSearchResult('${bestPurchase.source}','${bestPurchase.id}')`
        : `window.jumpToSearchResult('customer','${escapeJsAttr(c.name)}')`;
      return globalSearchResultRow('fa-address-card','#964734', escapeHtml(c.name||'—'), `${c.purchases.length} bought · ${c.chalans.length} chalan · ${c.exchanges.length} exchange`, jump);
    }).join('');
    total += custMatches.length;
  }

  resultsEl.innerHTML = total ? html : `<div class="py-10 text-center text-slate-400 text-sm"><i class="fas fa-magnifying-glass text-2xl opacity-30 block mb-2"></i>No matches for "${escapeHtml(q)}".</div>`;
};

window.jumpToSearchResult = (type, id)=>{
  window.closeGlobalSearch();
  if(type==='inventory'){ window.switchSec('inv'); setTimeout(()=>window._jumpToRow('inventory', id), 150); }
  else if(type==='hh_inventory'){ window.switchSec('hhinv'); setTimeout(()=>window._jumpToRow('hh_inventory', id), 150); }
  else if(type==='exchange_stock'){ window.switchSec('exchange'); setTimeout(()=>window._jumpToRow('exchange_stock', id), 150); }
  else if(type==='chalans'){ window.switchSec('chalans'); setTimeout(()=>window._jumpToRow('chalans', id), 150); }
  else if(type==='important'){ window.switchSec('important'); }
  else if(type==='price'){ window.switchSec('price'); }
  else if(type==='customer'){ window.switchSec('customers'); setTimeout(()=>window.openCustomerDetail(id), 150); }
};

// "/" opens search from anywhere (as long as focus isn't already inside a
// text field, so it never hijacks normal typing); Escape closes it.
document.addEventListener('keydown', (e)=>{
  if(e.key==='/' && !['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)){
    e.preventDefault();
    window.openGlobalSearch();
  }
  if(e.key==='Escape'){
    const modal = document.getElementById('globalSearchModal');
    if(modal && modal.classList.contains('flex')) window.closeGlobalSearch();
  }
});
