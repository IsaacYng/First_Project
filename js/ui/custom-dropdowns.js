/* ==========================================================================
   js/ui/custom-dropdowns.js
   Custom filter dropdown helpers (buildFilterSelect, cdrop)
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// Shared builder for the list filter dropdowns (destinations, models, etc.)
// Custom (not native <select>) so the OPEN menu matches the warm theme
// instead of the browser's dark native picker.
function buildFilterSelect(setterName, current, allLabel, items){
  const opts = [{value:'all', label:allLabel}, ...items];
  const cur = opts.find(o=>o.value===current) || opts[0];
  const menu = opts.map(o=>
    `<button type="button" class="${o.value===current?'active':''}" onclick="cdropPick(event,'${setterName}','${escapeJsAttr(o.value)}')">${escapeHtml(o.label)}</button>`
  ).join('');
  return `<div class="cdrop">`+
    `<button type="button" class="filter-select cdrop-btn" onclick="toggleCDrop(event,this)"><span class="cdrop-cur">${escapeHtml(cur.label)}</span></button>`+
    `<div class="cdrop-menu hidden">${menu}</div>`+
  `</div>`;
}

window.toggleCDrop = (e, btn)=>{
  e.stopPropagation();
  const menu = btn.nextElementSibling;
  const isOpen = menu && !menu.classList.contains('hidden');
  document.querySelectorAll('.cdrop-menu').forEach(m=>m.classList.add('hidden'));
  if(menu && !isOpen){
    menu.classList.remove('hidden');
    // If left-anchored would spill off the right edge, right-align instead.
    menu.classList.remove('align-right');
    const r = menu.getBoundingClientRect();
    if(r.right > window.innerWidth - 8) menu.classList.add('align-right');
  }
};

window.cdropPick = (e, setter, value)=>{
  e.stopPropagation();
  document.querySelectorAll('.cdrop-menu').forEach(m=>m.classList.add('hidden'));
  if(typeof window[setter]==='function') window[setter](value);
};

document.addEventListener('click', ()=>{ document.querySelectorAll('.cdrop-menu').forEach(m=>m.classList.add('hidden')); });

let exchangeSearchTerm = '';
