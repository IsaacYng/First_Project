/* ==========================================================================
   js/pricing/master-price-list.js
   Master price list — table, form modal, save model, scheduled prices
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Master Price List ─── */
// Scheduled price change feature was removed. This now only cleans up any
// records still carrying scheduledPrice/scheduledPriceDate from before —
// it applies whatever was scheduled and clears the fields, silently.
let applyingScheduledPrices = false;

async function applyScheduledPrices(bikes){
  if(applyingScheduledPrices) return;
  const leftover = bikes.filter(b => b.scheduledPriceDate || b.scheduledPrice!=null);
  if(!leftover.length) return;
  applyingScheduledPrices = true;
  try{
    const batch = writeBatch(db);
    leftover.forEach(b => batch.update(doc(db,"bikes",b.id), {
      // if a price was queued, honour it; otherwise just clear the stale fields
      price: (b.scheduledPrice!=null ? b.scheduledPrice : b.price),
      scheduledPrice: null, scheduledPriceDate: null
    }));
    await batch.commit();
  }catch(e){
    console.error('scheduled-price cleanup failed', e);
  }finally{
    applyingScheduledPrices = false;
  }
}

function loadMasterPriceList() {
  if(bikesUnsub) bikesUnsub();
  bikesUnsub = onSnapshot(collection(db,"bikes"), snap => {
    allMasterBikes = snap.docs.map(d=>({id:d.id,...d.data()}));
    markDashReady('bikes');
    markPageReady('pg_bikes');
    renderMasterTable(); updatePriceStats(); populateModelDropdown();
    // Category rows show "N models using this category" — keep that fresh too.
    if(typeof renderFinCategoryChips === 'function') renderFinCategoryChips();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
    if(document.getElementById('secDashboard')?.classList.contains('active')) renderDashboard();
    applyScheduledPrices(allMasterBikes);
  }, err => {
    console.error('bikes listener failed', err);
    document.getElementById('masterTableBody').innerHTML = `<tr><td colspan="10"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load the price list — check your connection.</p>
      <button onclick="loadMasterPriceList()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('Price list sync failed: '+err.message,'err');
  });
}

function renderMasterTable() {
  const tbody = document.getElementById('masterTableBody');
  if(!isPageReady('pg_bikes')){ renderTableSkeleton('masterTableBody', 10, 6); ensurePageReadyTimeout('pg_bikes', renderMasterTable); return; }
  document.getElementById('priceCount').textContent = allMasterBikes.length+' model'+(allMasterBikes.length!==1?'s':'');
  if (!allMasterBikes.length) {
    tbody.innerHTML=`<tr><td colspan="10"><div class="py-12 text-center text-slate-400"><i class="fas fa-motorcycle text-3xl opacity-25 block mb-2"></i><p class="text-sm">No models yet. Add your first bike above.</p></div></td></tr>`;
    return;
  }
  const sorted=[...allMasterBikes].sort((a,b)=>(Number(a.sn)||9999)-(Number(b.sn)||9999));
  tbody.innerHTML = sorted.map(b=>{
    const category=b.category||'Bike';
    const catBadge=`<span class="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-semibold border border-slate-200">${escapeHtml(category)}</span>`;
    return `
    <tr class="border-b border-slate-100" data-label="${escapeHtml(b.name)}">
      <td class="px-4 py-3" data-th="S.N">
        <input class="sn-input" type="number" value="${b.sn||''}" min="1" placeholder="—"
          onblur="window._saveSn('bikes','${b.id}',this.value)"
          onkeydown="if(event.key==='Enter')this.blur()"/>
      </td>
      <td class="px-4 py-3" data-th="Image">
        ${b.img
          ? `<img src="${escapeHtml(b.img)}" onerror="this.style.display='none'" alt="" class="w-11 h-8 object-cover rounded-lg border border-slate-200">`
          : `<div class="w-11 h-8 rounded-lg bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 text-xs"><i class="fas fa-image"></i></div>`}
      </td>
      <td class="px-4 py-3 font-bold text-slate-800 text-sm whitespace-nowrap" data-th="Model">${escapeHtml(b.name)}</td>
      <td class="px-4 py-3" data-th="Category">${catBadge}</td>
      <td class="px-4 py-3 font-mono text-sm font-semibold text-slate-700" data-th="Price">
        Rs ${Number(b.price).toLocaleString('en-IN')}
      </td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500" data-th="Insurance">Rs ${Number(b.Insurance||0).toLocaleString('en-IN')}</td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500" data-th="Finance Ins.">Rs ${Number(b.financeInsurance||0).toLocaleString('en-IN')}</td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500" data-th="1st Party Ins.">Rs ${Number(b.firstPartyInsurance||0).toLocaleString('en-IN')}</td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500" data-th="3rd Party Ins.">Rs ${Number(b.thirdPartyInsurance||0).toLocaleString('en-IN')}</td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'bikes','${b.id}')" aria-label="Row actions">
          <i class="fas fa-ellipsis-vertical"></i>
        </button>
      </td>
    </tr>`;
  }).join('');
}

function updatePriceStats() {
  const n=allMasterBikes.length;
  document.getElementById('statModels').textContent=n;
  document.getElementById('statAvg').textContent=n?'Rs '+Math.round(allMasterBikes.reduce((s,x)=>s+Number(x.price),0)/n).toLocaleString('en-IN'):'—';
  document.getElementById('statIns').textContent=allMasterBikes.filter(x=>Number(x.Insurance||0)>0).length;
  document.getElementById('statFin').textContent=allMasterBikes.filter(x=>Number(x.financeInsurance||0)>0).length;
}

function populateModelDropdown() {
  const list=document.getElementById('modelDatalist');
  const validBikes = allMasterBikes.filter(b => b.name && b.name.trim() && b.name.trim() !== '—' && b.name.trim() !== '-');
  list.innerHTML = validBikes.map(b=>`<option value="${escapeHtml(b.name)}">`).join('');
}

window.openMasterFormModal = ()=>document.getElementById('masterFormModal').classList.add('open');

window.closeMasterFormModal = ()=>document.getElementById('masterFormModal').classList.remove('open');

window.openCategoryModal = ()=>document.getElementById('categoryFormModal').classList.add('open');

window.closeCategoryModal = ()=>{
  document.getElementById('categoryFormModal').classList.remove('open');
  // Closing the modal should also tidy up any open accessories popover.
  document.querySelectorAll('.cat-acc-menu').forEach(m=>m.remove());
  categoryAccMenuOpenId = null;
};

window._editMaster=(id)=>{
  const b=allMasterBikes.find(x=>x.id===id); if(!b)return;
  document.getElementById('mSn').value=b.sn||'';
  document.getElementById('mName').value=b.name;
  document.getElementById('mCategory').value=b.category||'Bike';
  document.getElementById('mPrice').value=b.price;
  document.getElementById('mNormalIns').value=b.Insurance||0;
  document.getElementById('mFinanceIns').value=b.financeInsurance||0;
  document.getElementById('mFirstPartyIns').value=b.firstPartyInsurance||0;
  document.getElementById('mThirdPartyIns').value=b.thirdPartyInsurance||0;
  document.getElementById('mImg').value=b.img||'';
  currentEditId=id;
  const btn=document.getElementById('saveModelBtn');
  btn.innerHTML='<i class="fas fa-rotate"></i> Update Model Info';
  document.getElementById('masterFormTitle').textContent='Edit Bike Model';
  const cancel = document.getElementById('cancelMasterBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openMasterFormModal();
  toast('Model loaded for editing');
};

window.cancelMasterEdit=()=>{
  currentEditId=null; clearMasterForm();
  const btn=document.getElementById('saveModelBtn');
  btn.innerHTML='<i class="fas fa-floppy-disk"></i> Save to Master List';
  document.getElementById('masterFormTitle').textContent='Add New Bike Model';
  const cancel = document.getElementById('cancelMasterBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closeMasterFormModal();
};

// When a new/edited bike is saved at an S.N that's already taken, push every
// bike from that position onward up by one — like inserting a row in a list —
// so numbering always stays contiguous with no manual renumbering needed.
async function shiftMasterSnUp(fromSn, excludeId=null){
  const toShift = allMasterBikes.filter(b => Number(b.sn)>=fromSn && b.id!==excludeId);
  if(!toShift.length) return;
  const batch = writeBatch(db);
  toShift.forEach(b => batch.update(doc(db,"bikes",b.id), { sn: Number(b.sn)+1 }));
  await batch.commit();
}

document.getElementById('saveModelBtn').addEventListener('click',async()=>{
  const category=document.getElementById('mCategory').value;
  const checks = [
    Validate.positiveNumber(document.getElementById('mSn').value, { label:'S.N' }),
    Validate.text(document.getElementById('mName').value, { label:'Model name', max:80 }),
    Validate.positiveNumber(document.getElementById('mPrice').value, { label:'Price' }),
    Validate.positiveNumber(document.getElementById('mNormalIns').value, { label:'Insurance', allowZero:true }),
    Validate.positiveNumber(document.getElementById('mFinanceIns').value, { label:'Finance insurance', allowZero:true }),
    Validate.positiveNumber(document.getElementById('mFirstPartyIns').value||0, { label:'1st party insurance', allowZero:true }),
    Validate.positiveNumber(document.getElementById('mThirdPartyIns').value||0, { label:'3rd party insurance', allowZero:true }),
  ];
  const firstError = checks.find(c=>!c.ok);
  if(firstError){ toast(firstError.error,'err'); return; }
  if(!currentEditId && allMasterBikes.length >= MAX_BIKES){
    toast(`Model limit reached — capped at ${MAX_BIKES} models.`,'err');
    showLimitExceededModal('Model Limit Reached', `The Master Price List is capped at ${MAX_BIKES} models. Remove an existing model first, or reach out below to have the limit raised.`);
    return;
  }
  const [sn, name, price, ins, fin, firstPartyIns, thirdPartyIns] = checks.map(c=>c.value);
  const imgRaw = document.getElementById('mImg').value.trim();
  if(imgRaw && !/^https?:\/\/.+/i.test(imgRaw)){ toast('Image URL must start with http:// or https://','err'); return; }
  const data={
    sn,name,category,price,Insurance:ins,financeInsurance:fin,firstPartyInsurance:firstPartyIns,thirdPartyInsurance:thirdPartyIns,img:imgRaw,
    // Scheduled price change feature was removed — always clear these so any
    // model saved from before that still carries them gets cleaned up.
    scheduledPrice: null,
    scheduledPriceDate: null,
  };
  try {
    // If this S.N is already taken by a different model, bump that model
    // (and everything after it) up by one first, so the new/edited entry
    // slots in cleanly instead of overwriting or erroring out.
    const collision = allMasterBikes.some(b => Number(b.sn)===sn && b.id!==currentEditId);
    if(collision) await shiftMasterSnUp(sn, currentEditId);

    if(currentEditId){
      await updateDoc(doc(db,"bikes",currentEditId),data);
      logActivity('Model Updated', 'bikes', { model: name, sn });
      toast('Model updated!'+(collision?' S.N renumbered automatically.':''));
    }else{
      await addDoc(collection(db,"bikes"),data);
      logActivity('Model Added', 'bikes', { model: name, sn });
      toast('Model added!'+(collision?' S.N renumbered automatically.':''));
    }
    window.cancelMasterEdit();
  }catch(e){toast('Error: '+friendlyError(e),'err');}
});

function clearMasterForm(){
  ['mSn','mName','mPrice','mNormalIns','mFinanceIns','mFirstPartyIns','mThirdPartyIns','mImg'].forEach(id=>document.getElementById(id).value='');
  const catSel = document.getElementById('mCategory');
  // "Bike" is the sensible default for a fresh Add Model form — fall back to
  // whatever category happens to exist first only if Bike isn't set up.
  if(financeCategories.some(c=>c.name==='Bike')) catSel.value = 'Bike';
  else if(financeCategories.length) catSel.value = financeCategories[0].name;
  if(typeof syncCustomSelectUI==='function') syncCustomSelectUI('mCategory');
  mCategoryUserTouched = false;
}

// The Category field always defaulted to "Bike" with no name-based hint, so
// forgetting to manually switch it for a Chetak (Bajaj's electric scooter
// line) silently miscategorized it — no error, just a wrong count showing
// up later on the Scooter stat tile. This only ever switches TO Scooter,
// and only while the person hasn't touched the Category field themselves
// yet this time around, so it can never override a deliberate choice.
let mCategoryUserTouched = false;

window.autoDetectModelCategory = function(name){
  if(mCategoryUserTouched) return;
  const catSel = document.getElementById('mCategory');
  if(!catSel || !financeCategories.some(c=>c.name==='Scooter')) return;
  if(/\bchetak\b/i.test(name||'') && catSel.value!=='Scooter'){
    catSel.value = 'Scooter';
    if(typeof syncCustomSelectUI==='function') syncCustomSelectUI('mCategory');
  }
};
