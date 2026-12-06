/* ==========================================================================
   js/finance/finance-categories.js
   Finance categories (chips, accessory menu, rename/add/remove)
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Finance Schemes ─── */
let financeCategorySeedAttempted = false;

async function seedDefaultFinanceCategories(){
  if(financeCategorySeedAttempted) return;
  financeCategorySeedAttempted = true;
  try{
    await addDoc(collection(db,"finance_categories"),{name:'Bike'});
    await addDoc(collection(db,"finance_categories"),{name:'Scooter'});
  }catch(e){ console.error('seed default finance categories failed', e); }
}

function loadFinanceCategories(){
  if(finCatsUnsub) finCatsUnsub();
  finCatsUnsub = onSnapshot(collection(db,"finance_categories"), snap=>{
    financeCategories = snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(a.name||'').localeCompare(b.name||''));
    if(!financeCategories.length) seedDefaultFinanceCategories();
    renderFinCategoryChips();
    renderFinCategorySelect();
    renderFinTable();
    // The Price List table's fitment badges are driven by each category's
    // configured accessories — refresh it here too, or it'd show stale/no
    // badges until something else (e.g. editing a bike) happened to re-render it.
    if(typeof renderMasterTable === 'function' && allMasterBikes.length) renderMasterTable();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
    // A category's service charge feeds the EMI sheet Total — re-render it
    // so the Service Charge column/totals update the moment it changes.
    if(typeof recalcAll === 'function') recalcAll();
  }, err=>console.error('finance_categories listener failed', err));
}

function renderFinCategorySelect(){
  // Shared category list is sourced from the Price List side (mCategory) —
  // Finance Schemes' category dropdown (fCategory) just mirrors it.
  const mSel = document.getElementById('mCategory');
  if(mSel){
    const curM = mSel.value;
    mSel.innerHTML = financeCategories.map(c=>`<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
    if(curM && financeCategories.some(c=>c.name===curM)) mSel.value = curM;
    else if(financeCategories.some(c=>c.name==='Bike')) mSel.value = 'Bike';
    else if(financeCategories.length) mSel.value = financeCategories[0].name;
    mSel._csSync?.(); // refresh custom-select trigger label if enhanced
  }
  const sel = document.getElementById('fCategory');
  if(sel){
    const cur = sel.value;
    sel.innerHTML = financeCategories.map(c=>`<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join('');
    if(cur && financeCategories.some(c=>c.name===cur)) sel.value = cur;
  }
}

let categoryAccMenuOpenId = null; // which category's accessory popover (if any) is open

const CAT_AVATAR_PALETTE = [
  {bg:'linear-gradient(135deg,#DFF3F4,#DCEBFA)', fg:'#0FA4AF'},
  {bg:'linear-gradient(135deg,#F3E3DE,#FBEACB)', fg:'#0FA4AF'},
  {bg:'linear-gradient(135deg,#ECFDF5,#D1FAE5)', fg:'#059669'},
  {bg:'linear-gradient(135deg,#F5F3FF,#EDE9FE)', fg:'#7C3AED'},
];

// Rename/Delete now live behind the same "⋮" kebab menu used for every
// other row in the app (Inventory, Accessories, Price List, etc.) instead
// of separate always-visible icon buttons — one consistent pattern
// everywhere, and Rename opens a proper popup rather than swapping the
// name for an inline text box in place.
window._toggleCategoryKebab = (btn, id)=>{
  openKebabMenuFor(btn, [
    { label:'Rename', icon:'fa-pen', onClick:()=>window.startCategoryRename(id) },
    { label:'Delete', icon:'fa-trash-can', danger:true, onClick:()=>{
        const cat = financeCategories.find(c=>c.id===id);
        if(cat) window.removeFinanceCategory(id, cat.name);
      } }
  ]);
};

function renderFinCategoryChips(){
  const wrap = document.getElementById('finCategoryChips');
  if(!wrap) return;
  // The popover lives on <body> (so it can be positioned/clamped anywhere on
  // screen) — always clear any existing one before rebuilding, or repeated
  // re-renders (e.g. right after toggling a checkbox) would stack up copies.
  document.querySelectorAll('.cat-acc-menu').forEach(m=>m.remove());
  if(!financeCategories.length){
    wrap.innerHTML = `<div class="text-center py-6"><i class="fas fa-layer-group text-2xl text-slate-200 block mb-2"></i><span class="text-xs text-slate-400">No categories yet — add one below.</span></div>`;
    return;
  }
  wrap.innerHTML = financeCategories.map((c,i)=>{
    // A category's accessoryNames can go stale if one of those accessories
    // gets deleted later on the Accessories page — filter against what
    // actually still exists so a deleted item doesn't keep showing as
    // "selected" forever.
    const liveAccessoryNames = new Set(accessories.map(a=>a.name));
    const accNames = (c.accessoryNames||[]).filter(n=>liveAccessoryNames.has(n));
    const modelCount = allMasterBikes.filter(b=>b.category===c.name).length;
    const palette = CAT_AVATAR_PALETTE[i % CAT_AVATAR_PALETTE.length];
    const chipsBlock = accNames.length
      ? `<div class="cat-acc-chips">${accNames.map(n=>`<span class="cat-acc-chip"><i class="fas fa-check text-[8px]"></i> ${escapeHtml(n)}</span>`).join('')}</div>`
      : `<div class="cat-acc-chip-empty">No accessories set for this category yet</div>`;
    return `<div class="cat-row" data-cat-id="${c.id}">
      <div class="cat-row-avatar" style="background:${palette.bg};color:${palette.fg}"><i class="fas fa-motorcycle"></i></div>
      <div class="cat-row-body">
        <div class="cat-row-top">
          <span class="cat-row-name">${escapeHtml(c.name)}</span>
          <button type="button" class="kebab-btn" style="margin-left:auto" onclick="window._toggleCategoryKebab(this,'${c.id}')" aria-label="Category actions"><i class="fas fa-ellipsis-vertical"></i></button>
        </div>
        <div class="cat-row-model-count">${modelCount} model${modelCount!==1?'s':''} using this category</div>
        ${chipsBlock}
        <div class="cat-row-actions">
          <button class="cat-row-btn acc" id="accBtn_${c.id}" onclick="toggleCategoryAccMenu('${c.id}')"><i class="fas fa-helmet-safety text-[10px]"></i> Accessories${accNames.length ? ` (${accNames.length})` : ''}</button>
        </div>
      </div>
    </div>`;
  }).join('');
  // The popover is appended after render, then positioned relative to its
  // trigger button — done here (not inside the string above) so it can use
  // real getBoundingClientRect() coordinates.
  if(categoryAccMenuOpenId){
    const cat = financeCategories.find(c=>c.id===categoryAccMenuOpenId);
    const btn = document.getElementById('accBtn_'+categoryAccMenuOpenId);
    if(cat && btn){
      const menuEl = document.createElement('div');
      menuEl.innerHTML = renderCategoryAccMenu(cat);
      const menu = menuEl.firstElementChild;
      document.body.appendChild(menu);
      positionAccMenu(menu, btn);
    } else {
      categoryAccMenuOpenId = null;
    }
  }
}

// Clamps the popover fully inside the viewport regardless of how close to
// the screen edge its trigger button sits — this is what stops it from
// hanging off-screen and getting clipped, which is what was happening with
// plain CSS `position:absolute` inside a narrow card.
function positionAccMenu(menu, btn){
  const btnRect = btn.getBoundingClientRect();
  const menuW = menu.offsetWidth || 230;
  const menuH = menu.offsetHeight || 200;
  let left = btnRect.left;
  let top = btnRect.bottom + 6;
  const margin = 12;
  if(left + menuW > window.innerWidth - margin) left = window.innerWidth - menuW - margin;
  if(left < margin) left = margin;
  if(top + menuH > window.innerHeight - margin) top = btnRect.top - menuH - 6; // flip above if no room below
  if(top < margin) top = margin;
  menu.style.left = left+'px';
  menu.style.top = top+'px';
}

function renderCategoryAccMenu(cat){
  const selected = new Set(cat.accessoryNames||[]);
  // Namsari applies to every model regardless of category — it's not a
  // per-category on/off choice, so it's left out of this list entirely.
  const selectable = accessories.filter(a=>(a.name||'').trim().toLowerCase()!=='namsari');
  if(!selectable.length){
    return `<div class="cat-acc-menu">
      <div class="text-xs text-slate-400 px-2 py-1">No accessories set up yet — add some on the Accessories page first.</div>
    </div>`;
  }
  return `<div class="cat-acc-menu">
    ${selectable.map(a=>{
      const isChecked = selected.has(a.name);
      return `
      <label class="cat-acc-option ${isChecked?'checked':''}">
        <input type="checkbox" class="w-4 h-4 rounded border-slate-300 accent-bajaj-blue flex-shrink-0" ${isChecked?'checked':''}
          onchange="toggleCategoryAccessory('${cat.id}','${escapeJsAttr(a.name)}', this.checked)">
        <span class="flex-1">${escapeHtml(a.name)}</span>
        ${isChecked?'<i class="fas fa-check text-[11px]"></i>':''}
      </label>`;
    }).join('')}
  </div>`;
}

window.toggleCategoryAccMenu = (id)=>{
  document.querySelectorAll('.cat-acc-menu').forEach(m=>m.remove());
  categoryAccMenuOpenId = (categoryAccMenuOpenId===id) ? null : id;
  renderFinCategoryChips();
};

window.toggleCategoryAccessory = async (id, accName, checked)=>{
  const cat = financeCategories.find(c=>c.id===id);
  if(!cat) return;
  const current = new Set(cat.accessoryNames||[]);
  if(checked) current.add(accName); else current.delete(accName);
  try{
    await updateDoc(doc(db,"finance_categories",id),{accessoryNames:[...current]});
    toast(`${accName} ${checked?'added to':'removed from'} ${escapeHtml(cat.name)}.`);
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

// Click-outside closes the accessories popover (it's appended to <body>, so
// this checks against the trigger button rather than the row itself).
document.addEventListener('click', (e)=>{
  if(categoryAccMenuOpenId && !e.target.closest('.cat-acc-menu') && !e.target.closest('[id^="accBtn_"]')){
    document.querySelectorAll('.cat-acc-menu').forEach(m=>m.remove());
    categoryAccMenuOpenId = null;
  }
});

// The popover's position is computed once, at the moment it opens, from its
// trigger button's on-screen coordinates. If the page (or the Category
// Manager modal's own scrollable card) scrolls afterward, the button moves
// but the popover — being position:fixed — doesn't follow it, so it visibly
// detaches and ends up floating over whatever content happens to be at
// those old screen coordinates. Simplest fix: close it on any scroll,
// same as most dropdowns already do.
document.addEventListener('scroll', ()=>{
  if(categoryAccMenuOpenId){
    document.querySelectorAll('.cat-acc-menu').forEach(m=>m.remove());
    categoryAccMenuOpenId = null;
  }
}, true); // capture phase — catches scrolling inside nested scrollable containers too, not just window

window.startCategoryRename = async (id)=>{
  const cat = financeCategories.find(c=>c.id===id);
  if(!cat) return;
  const proceed = await showConfirm({
    title: 'Rename Category',
    message: `<label style="font-size:10.5px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:5px;">Category Name</label>
       <input id="confirmCategoryRenameInput" type="text" value="${escapeHtml(cat.name||'')}" placeholder="e.g. Bike"
         style="width:100%;padding:9px 12px;border:2px solid #E2E8F0;border-radius:8px;font-size:13.5px;font-weight:600;color:#1F2430;box-sizing:border-box;outline:none;">`,
    okText: 'Save', okColorClass: 'text-bajaj-blue hover:bg-blue-50',
    iconClass: 'fa-pen', iconColor:'#0FA4AF', iconBg:'#DFF3F4'
  });
  if(!proceed) return;
  const input = document.getElementById('confirmCategoryRenameInput');
  const newName = input?.value.trim();
  if(!newName){ toast('Category name cannot be empty.','err'); return; }
  if(newName!==cat.name && financeCategories.some(c=>c.id!==id && String(c.name||'').toLowerCase()===newName.toLowerCase())){
    toast('Another category already has that name.','err'); return;
  }
  if(newName===cat.name) return;
  try{
    const oldName = cat.name;
    await updateDoc(doc(db,"finance_categories",id),{name:newName});
    // Cascade the rename onto anything that stored the old category name as
    // plain text, so bikes/finance schemes don't silently fall out of sync
    // with a category that no longer exists under that name.
    const affectedBikes = allMasterBikes.filter(b=>b.category===oldName);
    const affectedSchemes = financeSchemes.filter(f=>f.category===oldName);
    if(affectedBikes.length || affectedSchemes.length){
      const batch = writeBatch(db);
      affectedBikes.forEach(b=>batch.update(doc(db,'bikes',b.id),{category:newName}));
      affectedSchemes.forEach(f=>batch.update(doc(db,'finance_schemes',f.id),{category:newName}));
      await batch.commit();
    }
    toast(`Category renamed to "${newName}"`+(affectedBikes.length||affectedSchemes.length ? ` — updated on ${affectedBikes.length} model(s) and ${affectedSchemes.length} scheme(s).` : '.'));
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.addFinanceCategory = async ()=>{
  const nameInput = document.getElementById('newFinCatName');
  const name = nameInput.value.trim();
  if(!name){ toast('Category name required (e.g. 3 Wheeler)','err'); return; }
  if(financeCategories.some(c=>String(c.name||'').toLowerCase()===name.toLowerCase())){ toast('This category already exists.','err'); return; }
  if(financeCategories.length >= MAX_FINANCE_CATEGORIES){
    showLimitExceededModal('Finance Category Limit Reached', `Finance Categories are capped at ${MAX_FINANCE_CATEGORIES}. Remove one first, or reach out below to have the limit raised.`);
    return;
  }
  try{
    await addDoc(collection(db,"finance_categories"),{name, accessoryNames:[]});
    nameInput.value='';
    toast('Category added: '+name);
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

window.removeFinanceCategory = async (id, name)=>{
  const inUseSchemes = financeSchemes.filter(f=>f.category===name).length;
  const inUseBikes = allMasterBikes.filter(b=>b.category===name).length;
  const usageNote = [
    inUseBikes ? `${inUseBikes} model${inUseBikes!==1?'s':''}` : '',
    inUseSchemes ? `${inUseSchemes} finance scheme${inUseSchemes!==1?'s':''}` : ''
  ].filter(Boolean).join(' and ');
  // Every delete in this app waits out a short countdown — categories are no
  // exception, especially since deleting one used elsewhere leaves those
  // records with an orphaned category label.
  const proceed = await showDangerousConfirm({
    title: 'Delete this category?',
    message: usageNote
      ? `<b>${name}</b> is currently used by ${usageNote}. Those will keep their old category label, but it won't be selectable for new ones anymore.`
      : `Remove <b>${name}</b> from the category list?`,
    okText:'Delete', countdownSec:3
  });
  if(!proceed) return;
  try{
    await deleteDoc(doc(db,"finance_categories",id));
    toast('Category removed.');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};
