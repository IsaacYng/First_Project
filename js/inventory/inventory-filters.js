/* ==========================================================================
   js/inventory/inventory-filters.js
   Inventory status / model / area filters
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

let invStatusFilter = 'all';

let invModelFilter = 'all';

let invAreaFilter = 'all';

window.setInvAreaFilter = (v)=>{ invAreaFilter = v; renderInvTable(getFilteredInv()); };

function setInvStatusFilter(status){
  invStatusFilter = status;
  document.querySelectorAll('.inv-status-tab').forEach(t=>t.classList.toggle('active', t.dataset.status===status));
  // Selection is scoped to whichever filter tab you're on — switching tabs
  // (e.g. Sold -> HH Hide) clears the tick marks so a bulk delete can never
  // silently sweep up units from a different status/category by accident.
  if(selectedInvIds.size){ selectedInvIds.clear(); }
  renderInvTable(getFilteredInv());
}

window.setInvStatusFilter = setInvStatusFilter;

window.setInvModelFilter = (model)=>{
  invModelFilter = model;
  if(selectedInvIds.size){ selectedInvIds.clear(); }
  renderInvTable(getFilteredInv());
};

// Custom model-filter dropdown — replaces the native <select> so the option
// list can be fully styled (and the active choice made obvious), since
// mobile browsers render native <select> option lists with their own
// uncustomizable system UI.
const MODEL_FILTER_CONFIG = {
  inv:    { menuId:'invModelFilterMenu',    wrapId:'invModelFilterWrap',    labelId:'invModelFilterLabel',    getFilter:()=>invModelFilter,    setFilter:(m)=>window.setInvModelFilter(m) },
  hh:     { menuId:'hhInvModelFilterMenu',  wrapId:'hhInvModelFilterWrap',  labelId:'hhInvModelFilterLabel',  getFilter:()=>hhInvModelFilter,  setFilter:(m)=>window.setHHInvModelFilter(m) },
  allinv: { menuId:'allInvModelFilterMenu', wrapId:'allInvModelFilterWrap', labelId:'allInvModelFilterLabel', getFilter:()=>allInvModelFilter, setFilter:(m)=>window.setAllInvModelFilter(m) }
};

window.toggleModelFilterMenu = (type)=>{
  const cfg = MODEL_FILTER_CONFIG[type];
  if(!cfg) return;
  const menu = document.getElementById(cfg.menuId);
  const wasOpen = menu && !menu.classList.contains('hidden');
  // Only one of these menus (and only one at a time vs. other dropdowns)
  // should ever be open — close everything first, then reopen if it wasn't
  // already the one that was open.
  Object.values(MODEL_FILTER_CONFIG).forEach(c=>{
    document.getElementById(c.menuId)?.classList.add('hidden');
    document.getElementById(c.wrapId)?.querySelector('.model-filter-btn')?.classList.remove('menu-open');
  });
  if(!wasOpen && menu){
    menu.classList.remove('hidden');
    document.getElementById(cfg.wrapId)?.querySelector('.model-filter-btn')?.classList.add('menu-open');
  }
};

window.selectModelFilterOption = (type, model)=>{
  const cfg = MODEL_FILTER_CONFIG[type];
  if(!cfg) return;
  cfg.setFilter(model);
  document.getElementById(cfg.menuId)?.classList.add('hidden');
  document.getElementById(cfg.wrapId)?.querySelector('.model-filter-btn')?.classList.remove('menu-open');
};

// Click-outside closes any open model-filter menu.
document.addEventListener('click', (e)=>{
  Object.values(MODEL_FILTER_CONFIG).forEach(c=>{
    const wrap = document.getElementById(c.wrapId);
    if(wrap && !wrap.contains(e.target)){
      document.getElementById(c.menuId)?.classList.add('hidden');
      wrap.querySelector('.model-filter-btn')?.classList.remove('menu-open');
    }
  });
});

// Rebuilds a model-filter menu's option list from whatever models are
// actually present in the data right now. If the currently-selected model
// no longer exists in the data (its last unit got deleted, say), this falls
// back to "All Models" for real — updating the underlying filter, not just
// the label — so the button and the actual filtered list never disagree.
function populateModelFilterDropdown(type, dataArr, currentValue){
  const cfg = MODEL_FILTER_CONFIG[type];
  if(!cfg) return;
  const menu = document.getElementById(cfg.menuId);
  const label = document.getElementById(cfg.labelId);
  if(!menu || !label) return;
  const models = [...new Set(dataArr.map(s=>s.model).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
  const effectiveValue = models.includes(currentValue) ? currentValue : 'all';
  if(effectiveValue !== currentValue){ cfg.setFilter('all'); return; } // setFilter triggers a re-render, which calls this again with the corrected value

  const options = [{value:'all', text:'All Models'}, ...models.map(m=>({value:m, text:m}))];
  menu.innerHTML = options.map(o=>{
    const isActive = o.value===effectiveValue;
    const esc = escapeJsAttr(o.value);
    return `<div class="model-filter-option ${isActive?'active':''}" onclick="selectModelFilterOption('${type}','${esc}')">
      <span class="check-slot">${isActive?'<i class="fas fa-check"></i>':''}</span>
      <span class="truncate">${escapeHtml(o.text)}</span>
    </div>`;
  }).join('');
  label.textContent = effectiveValue==='all' ? 'All Models' : effectiveValue;
}
