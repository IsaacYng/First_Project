/* ==========================================================================
   js/finance/accessories.js
   Accessories — load, table, form, save, edit
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Accessories Inventory ─── */
function loadAccessories(){
  if(accessoriesUnsub) accessoriesUnsub();
  accessoriesUnsub = onSnapshot(collection(db,"accessories"), snap => {
    accessories = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_acc');
    renderAccTable();
    // Category cards show which accessories are selected, filtered against
    // this same list — if categories happened to load and render BEFORE
    // accessories arrived, they'd show "No accessories set" incorrectly
    // until something else (like opening the popover) re-rendered them.
    if(typeof renderFinCategoryChips === 'function') renderFinCategoryChips();
    if(typeof renderMasterTable === 'function' && allMasterBikes.length) renderMasterTable();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
  }, err => {
    console.error('accessories listener failed', err);
    document.getElementById('accTableBody').innerHTML = `<tr><td colspan="3"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load accessories.</p>
      <button onclick="loadAccessories()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('Accessories sync failed: '+friendlyError(err),'err');
  });
}

function renderAccTable(){
  const tbody = document.getElementById('accTableBody');
  if(!isPageReady('pg_acc')){ renderTableSkeleton('accTableBody', 3, 5); ensurePageReadyTimeout('pg_acc', renderAccTable); return; }
  document.getElementById('accCount').textContent = accessories.length+' item'+(accessories.length!==1?'s':'');
  if(!accessories.length){
    tbody.innerHTML=`<tr><td colspan="3"><div class="py-12 text-center text-slate-400"><i class="fas fa-helmet-safety text-3xl opacity-25 block mb-2"></i><p class="text-sm">No accessories yet. Add one above.</p></div></td></tr>`;
    return;
  }
  const sorted=[...accessories].sort((a,b)=>{
    const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return ta-tb;
  });
  tbody.innerHTML = sorted.map(a=>`
    <tr class="border-b border-slate-100">
      <td class="px-4 py-3 text-sm font-semibold text-slate-700" data-th="Accessory">${escapeHtml(a.name)}</td>
      <td class="px-4 py-3 font-mono text-sm text-slate-700" data-th="Default Price">Rs. ${Number(a.price).toLocaleString('en-IN')}</td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'accessories','${a.id}')" aria-label="Row actions">
          <i class="fas fa-ellipsis-vertical"></i>
        </button>
      </td>
    </tr>`).join('');
}

document.getElementById('saveAccBtn').addEventListener('click', async()=>{
  const nameCheck = Validate.text(document.getElementById('aName').value, { label:'Accessory name', max:60 });
  const priceCheck = Validate.positiveNumber(document.getElementById('aPrice').value, { label:'Price' });

  if(!nameCheck.ok){ toast(nameCheck.error,'err'); return; }
  if(!priceCheck.ok){ toast(priceCheck.error,'err'); return; }
  if(!currentEditAccId && accessories.length >= MAX_ACCESSORIES){
    toast(`Accessory limit reached — capped at ${MAX_ACCESSORIES} accessories.`,'err');
    showLimitExceededModal('Accessory Limit Reached', `Accessories are capped at ${MAX_ACCESSORIES}. Remove an existing accessory first, or reach out below to have the limit raised.`);
    return;
  }
  const name = nameCheck.value, price = priceCheck.value;

  try{
    if(currentEditAccId){
      await updateDoc(doc(db,"accessories",currentEditAccId), {
        name,
        price: Number(price)
      });
      toast('Accessory updated!');
      window.cancelAccEdit();
    } else {
      await addDoc(collection(db,"accessories"), {
        name,
        price: Number(price),
        createdAt: serverTimestamp()
      });
      document.getElementById('aName').value='';
      document.getElementById('aPrice').value='';
      toast('Accessory added!');
    }
  }catch(e){
    toast('Error: '+friendlyError(e),'err');
  }
});

window.openAccFormModal = ()=>document.getElementById('accFormModal').classList.add('open');

window.closeAccFormModal = ()=>document.getElementById('accFormModal').classList.remove('open');

window._editAccessory=(id)=>{
  const a=accessories.find(x=>x.id===id); if(!a)return;
  document.getElementById('aName').value=a.name??'';
  document.getElementById('aPrice').value=a.price??'';
  currentEditAccId=id;
  const btn=document.getElementById('saveAccBtn');
  btn.innerHTML='<i class="fas fa-rotate"></i> Update Accessory';
  document.getElementById('accFormTitle').textContent='Edit Accessory';
  const cancel = document.getElementById('cancelAccBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openAccFormModal();
  toast('Accessory loaded for editing');
};

window.cancelAccEdit=()=>{
  currentEditAccId=null;
  ['aName','aPrice'].forEach(id=>document.getElementById(id).value='');
  const btn=document.getElementById('saveAccBtn');
  btn.innerHTML='<i class="fas fa-floppy-disk"></i> Save Accessory';
  document.getElementById('accFormTitle').textContent='Add Accessory';
  const cancel = document.getElementById('cancelAccBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closeAccFormModal();
};
