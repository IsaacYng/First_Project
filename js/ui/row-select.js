/* ==========================================================================
   js/ui/row-select.js
   Select-mode toggles, row selection and jump-to-row
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// Kebab "Select" action — turns on select mode for that table (reveals the
// checkbox column, which stays hidden otherwise) and ticks that row.
window.setInvSelectMode = (on)=>{
  const table = document.getElementById('stockTable');
  if(table) table.classList.toggle('select-mode', on);
  if(!on) selectedInvIds.clear();
  updateDeleteSelectedBtn();
};

window.setHHInvSelectMode = (on)=>{
  const table = document.getElementById('hhInvTable');
  if(table) table.classList.toggle('select-mode', on);
  if(!on) selectedHHInvIds.clear();
  updateDeleteSelectedHHBtn();
};

window.setChalanSelectMode = (on)=>{
  const table = document.getElementById('chalanTable');
  if(table) table.classList.toggle('select-mode', on);
  if(!on) selectedChalanIds.clear();
  const cancelBtn = document.getElementById('cancelChalanSelectBtn');
  if(cancelBtn){ cancelBtn.classList.toggle('hidden', !on); cancelBtn.classList.toggle('flex', on); }
  updateDeleteSelectedChalanBtn();
  renderChalanTable();
};

window._selectRow = (type, id)=>{
  if(type==='inventory'){
    window.setInvSelectMode(true);
    toggleSelectInvUnit(id, true);
    const cb = document.querySelector(`.inv-row-checkbox[data-id="${id}"]`);
    if(cb){ cb.checked = true; cb.scrollIntoView({behavior:'smooth', block:'center'}); }
  } else if(type==='hh_inventory'){
    window.setHHInvSelectMode(true);
    toggleSelectHHInvUnit(id, true);
    const cb = document.querySelector(`.hhinv-row-checkbox[data-id="${id}"]`);
    if(cb){ cb.checked = true; cb.scrollIntoView({behavior:'smooth', block:'center'}); }
  } else if(type==='chalans'){
    window.setChalanSelectMode(true);
    window.toggleSelectChalan(id, true);
    const cb = document.querySelector(`.chalan-row-checkbox[data-id="${id}"]`);
    if(cb){ cb.checked = true; cb.closest('tr')?.classList.add('row-selected'); cb.scrollIntoView({behavior:'smooth', block:'center'}); }
  } else if(type==='exchange_stock'){
    window.setExchangeSelectMode(true);
    window.toggleSelectExchangeUnit(id, true);
    renderExchangeTable();
    const cb = document.querySelector(`.ex-row-checkbox[data-id="${id}"]`);
    if(cb){ cb.scrollIntoView({behavior:'smooth', block:'center'}); }
  } else if(type==='exchange_stock_showroom'){
    window.setExchangeSrSelectMode(true);
    window.toggleSelectExchangeSrUnit(id, true);
    renderExchangeSrTable();
    const cb = document.querySelector(`.ex-sr-row-checkbox[data-id="${id}"]`);
    if(cb){ cb.scrollIntoView({behavior:'smooth', block:'center'}); }
  } else if(type==='recondition_stock'){
    window.setReconStockSelectMode(true);
    window.toggleSelectReconStockUnit(id, true);
    renderReconStockTable();
    const cb = document.querySelector(`.recon-row-checkbox[data-id="${id}"]`);
    if(cb){ cb.scrollIntoView({behavior:'smooth', block:'center'}); }
  }
};

// Separate from _selectRow on purpose: _selectRow is the row context menu's
// deliberate "Select" action (ticks the checkbox, turns on bulk-select mode)
// — a real feature someone chose on purpose. A search jump is just "here's
// the record you searched for", so it only scrolls to the row and briefly
// flashes it, without ever engaging select mode or pre-checking a box.
window._jumpToRow = (type, id)=>{
  const SELECTORS = {
    inventory: '.inv-row-checkbox',
    hh_inventory: '.hhinv-row-checkbox',
    chalans: '.chalan-row-checkbox',
    exchange_stock: '.ex-row-checkbox',
    exchange_stock_showroom: '.ex-sr-row-checkbox',
    recondition_stock: '.recon-row-checkbox'
  };
  const sel = SELECTORS[type];
  if(!sel) return;
  const cb = document.querySelector(`${sel}[data-id="${id}"]`);
  const row = cb ? (cb.closest('tr') || cb.closest('.card-shell') || cb.parentElement) : null;
  if(row){
    row.scrollIntoView({behavior:'smooth', block:'center'});
    row.classList.add('search-jump-flash');
    setTimeout(()=>row.classList.remove('search-jump-flash'), 1800);
  }
};
