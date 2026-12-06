/* ==========================================================================
   js/finance/finance-schemes.js
   Finance schemes — load, table, save, edit
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

function loadFinanceSchemes(){
  if(finSchemesUnsub) finSchemesUnsub();
  finSchemesUnsub = onSnapshot(collection(db,"finance_schemes"), snap => {
    financeSchemes = snap.docs.map(d=>({id:d.id,...d.data()}));
    markPageReady('pg_schemes');
    renderFinTable();
    if(typeof updateStorageOverview === 'function') updateStorageOverview();
  }, err => {
    console.error('finance_schemes listener failed', err);
    document.getElementById('finTableBody').innerHTML = `<tr><td colspan="5"><div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load finance schemes.</p>
      <button onclick="loadFinanceSchemes()" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div></td></tr>`;
    toast('Finance sync failed: '+err.message,'err');
  });
}

function renderFinTable(){
  const tbody = document.getElementById('finTableBody');
  if(!isPageReady('pg_schemes')){ renderTableSkeleton('finTableBody', 5, 5); ensurePageReadyTimeout('pg_schemes', renderFinTable); return; }
  document.getElementById('finCount').textContent = financeSchemes.length+' scheme'+(financeSchemes.length!==1?'s':'');
  if(!financeSchemes.length){
    tbody.innerHTML=`<tr><td colspan="5"><div class="py-12 text-center text-slate-400"><i class="fas fa-percent text-3xl opacity-25 block mb-2"></i><p class="text-sm">No schemes yet. Add one above.</p></div></td></tr>`;
    return;
  }
  const sorted=[...financeSchemes].sort((a,b)=>{
    const ca=(a.category||''), cb=(b.category||'');
    if(ca!==cb) return ca.localeCompare(cb);
    const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return ta-tb;
  });
  tbody.innerHTML = sorted.map(f=>`
    <tr class="border-b border-slate-100">
      <td class="px-4 py-3" data-th="Category"><span class="badge badge-blue">${escapeHtml(f.category||'—')}</span></td>
      <td class="px-4 py-3 font-mono text-sm font-semibold text-slate-700" data-th="Down Payment">${f.downPay}%</td>
      <td class="px-4 py-3 font-mono text-sm font-semibold text-slate-700" data-th="Interest Rate">${f.rate}%</td>
      <td class="px-4 py-3 font-mono text-sm text-slate-500 whitespace-nowrap" data-th="Tenure">${(f.tenures||[]).join(', ')} mo</td>
      <td class="px-4 py-3" data-th="Actions">
        <button type="button" class="kebab-btn" onclick="window._toggleKebab(this,'finance_schemes','${f.id}')" aria-label="Row actions">
          <i class="fas fa-ellipsis-vertical"></i>
        </button>
      </td>
    </tr>`).join('');
}

document.getElementById('saveFinBtn').addEventListener('click', async()=>{
  const category = document.getElementById('fCategory').value;
  if(!category){ toast('Add a category above first (Bike/Scooter/...).','err'); return; }

  const downPayCheck = Validate.positiveNumber(document.getElementById('fDownPay').value, { label:'Down payment', allowZero:true, max:100 });
  const rateCheck = Validate.positiveNumber(document.getElementById('fRate').value, { label:'Interest rate', allowZero:true, max:100 });
  const tenureRaw = document.getElementById('fTenure').value.trim();

  if(!downPayCheck.ok){ toast(downPayCheck.error,'err'); return; }
  if(!rateCheck.ok){ toast(rateCheck.error,'err'); return; }
  if(!tenureRaw){ toast('Enter at least one tenure in months.','err'); return; }

  const tenures = [...new Set(tenureRaw.split(',').map(t=>Number(t.trim())).filter(t=>t>0 && t<=360))].sort((a,b)=>a-b);
  if(!tenures.length){
    toast('Enter valid month(s), e.g. 12, 24, 36','err');
    return;
  }
  if(!currentEditFinId && financeSchemes.length >= MAX_FINANCE_SCHEMES){
    toast(`Finance scheme limit reached — capped at ${MAX_FINANCE_SCHEMES} schemes.`,'err');
    showLimitExceededModal('Finance Scheme Limit Reached', `Finance Schemes are capped at ${MAX_FINANCE_SCHEMES}. Remove an existing scheme first, or reach out below to have the limit raised.`);
    return;
  }
  const downPay = downPayCheck.value, rate = rateCheck.value;

  try{
    if(currentEditFinId){
      await updateDoc(doc(db,"finance_schemes",currentEditFinId), {
        category, downPay: Number(downPay), rate: Number(rate), tenures
      });
      toast('Finance scheme updated!');
      window.cancelFinEdit();
    } else {
      await addDoc(collection(db,"finance_schemes"), {
        category, downPay: Number(downPay), rate: Number(rate), tenures,
        createdAt: serverTimestamp()
      });
      document.getElementById('fDownPay').value='';
      document.getElementById('fRate').value='';
      document.getElementById('fTenure').value='';
      toast('Finance scheme added!');
    }
  }catch(e){
    toast('Error: '+friendlyError(e),'err');
  }
});

window.openFinFormModal = ()=>document.getElementById('finFormModal').classList.add('open');

window.closeFinFormModal = ()=>document.getElementById('finFormModal').classList.remove('open');

window._editFinance=(id)=>{
  const f=financeSchemes.find(x=>x.id===id); if(!f)return;
  renderFinCategorySelect();
  if(f.category) document.getElementById('fCategory').value=f.category;
  document.getElementById('fDownPay').value=f.downPay??'';
  document.getElementById('fRate').value=f.rate??'';
  document.getElementById('fTenure').value=(f.tenures||[]).join(', ');
  currentEditFinId=id;
  const btn=document.getElementById('saveFinBtn');
  btn.innerHTML='<i class="fas fa-rotate"></i> Update Scheme';
  document.getElementById('finFormTitle').textContent='Edit Finance Scheme';
  const cancel = document.getElementById('cancelFinBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openFinFormModal();
  toast('Scheme loaded for editing');
};

window.cancelFinEdit=()=>{
  currentEditFinId=null;
  ['fDownPay','fRate','fTenure'].forEach(id=>document.getElementById(id).value='');
  const btn=document.getElementById('saveFinBtn');
  btn.innerHTML='<i class="fas fa-floppy-disk"></i> Save Scheme';
  document.getElementById('finFormTitle').textContent='Add Finance Scheme';
  const cancel = document.getElementById('cancelFinBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closeFinFormModal();
};

/* ═══════════════════════════════════════════════════════════════════════
   EXCHANGE STOCK — old bikes taken in trade from customers. Tracked
   separately from Inventory/HH Inventory since these aren't Bajaj/master-
   price-list models and carry their own paperwork status (Blue Book/Key/
   File) that matters for resale readiness.
   ═══════════════════════════════════════════════════════════════════════ */
let exchangeData = [];

let exchangeUnsub = null;

let currentEditExchangeId = null;

let exchangeStatusFilter = 'all';

let exchangeSendToFilter = 'all';

let exchangeModelFilter = 'all';

let exchangeMelaFilter = 'all';
