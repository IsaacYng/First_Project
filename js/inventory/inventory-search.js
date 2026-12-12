/* ==========================================================================
   js/inventory/inventory-search.js
   Inventory search box + suggestions dropdown
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

const invSearchInput = document.getElementById('invSearch');

const invSearchDropdown = document.getElementById('invSearchDropdown');

const invSearchClear = document.getElementById('invSearchClear');

function matchScore(field, q){
  field = String(field||'').toLowerCase();
  if(!field) return -1;
  if(field === q) return 100;
  if(field.endsWith(q)) return 80;      // matches by trailing/last digits — most common lookup
  if(field.startsWith(q)) return 60;
  if(field.includes(q)) return 40;
  return -1;
}

function searchInvSuggestions(q){
  q = q.toLowerCase().trim();
  if(!q) return [];
  const scored = invData.map(s=>{
    const scores = [
      matchScore(s.chassis, q),
      matchScore(s.engine, q),
      matchScore(s.regNo, q),
      matchScore(s.model, q),
      matchScore(s.color, q),
      matchScore(s.makeYear, q)
    ];
    return { s, score: Math.max(...scores) };
  }).filter(x=>x.score>=0);
  scored.sort((a,b)=>b.score-a.score);
  return scored.slice(0,8).map(x=>x.s);
}

function renderInvDropdown(list){
  if(!list.length){
    invSearchDropdown.innerHTML = `<div class="px-4 py-3 text-xs text-slate-400">No matching units found.</div>`;
    invSearchDropdown.classList.remove('hidden');
    return;
  }
  const q = invSearchInput.value;
  invSearchDropdown.innerHTML = list.map(s=>`
    <button type="button" data-id="${s.id}" class="invSuggestBtn w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-blue-50 border-b border-slate-50 last:border-b-0 transition-colors">
      <div class="min-w-0">
        <div class="text-sm font-bold text-slate-800 truncate">${highlightMatch(s.model, q)}</div>
        <div class="text-[11px] text-slate-400 font-mono truncate">Chassis ${highlightMatch(s.chassis, q)} · Engine ${highlightMatch(s.engine, q)}</div>
      </div>
      <span class="flex items-center gap-1.5 text-[11px] text-slate-500 flex-shrink-0">
        <span class="colour-dot" style="background:${colourHex(s.color||'')}"></span>${escapeHtml(s.color||'—')}
      </span>
    </button>`).join('');
  invSearchDropdown.classList.remove('hidden');
  invSearchDropdown.querySelectorAll('.invSuggestBtn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const s = invData.find(x=>x.id===btn.dataset.id);
      if(s){
        invSearchInput.value = s.chassis || s.model;
        invSearchTerm = invSearchInput.value;
        invSearchClear.classList.remove('hidden');
      }
      invSearchDropdown.classList.add('hidden');
      renderInvTable(getFilteredInv());
    });
  });
}

invSearchInput.addEventListener('input', ()=>{
  const val = invSearchInput.value;
  invSearchTerm = val;
  invSearchClear.classList.toggle('hidden', !val);
  renderInvTable(getFilteredInv());
  const suggestions = searchInvSuggestions(val);
  if(val.trim()) renderInvDropdown(suggestions);
  else invSearchDropdown.classList.add('hidden');
});

invSearchInput.addEventListener('focus', ()=>{
  if(invSearchInput.value.trim()) renderInvDropdown(searchInvSuggestions(invSearchInput.value));
});

invSearchClear.addEventListener('click', ()=>{
  invSearchInput.value=''; invSearchTerm='';
  invSearchClear.classList.add('hidden');
  invSearchDropdown.classList.add('hidden');
  renderInvTable(getFilteredInv());
});

document.addEventListener('click', (e)=>{
  const wrap = document.getElementById('invSearchWrap');
  if(wrap && !wrap.contains(e.target)) invSearchDropdown.classList.add('hidden');
});
