/* ==========================================================================
   js/chalan/chalan-modal.js
   Chalan modal — open/close, insurance/commission inputs, preview
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

let currentChalanSourceCol = 'inventory';

window.openChalanModal = (id, sourceCol='inventory')=>{
  currentChalanSourceCol = sourceCol;
  const s = (sourceCol==='hh_inventory' ? hhInvData : invData).find(x=>x.id===id);
  if(!s){ toast('Unit not found.','err'); return; }
  currentChalanUnitId = id;
  document.getElementById('chalanModelDisp').textContent = s.model || '—';
  document.getElementById('chalanChassisDisp').textContent = s.chassis || '—';
  document.getElementById('chalanEngineDisp').textContent = s.engine || '—';
  document.getElementById('chalanRegNoDisp').textContent = s.regNo || '—';

  const bike = allMasterBikes.find(b=>b.name===resolveModelName(s.model));
  if(!bike) toast(`"${s.model}" isn't in the Master Price List anymore — fill Price/Insurance in manually.`,'warn');
  document.getElementById('chalanPrice').value = bike?.price || '';
  // Make Year comes from the unit (editable on the Inventory row); a unit with
  // none recorded falls back to the current year. Still a plain number field.
  document.getElementById('chalanMfdDate').value = normalizeMakeYear(s.makeYear) || currentMakeYear();
  document.getElementById('chalanInsType').value = '1st Party';
  document.getElementById('chalanInsType')?._csSync?.();
  document.getElementById('chalanInsAmount').value = bike?.firstPartyInsurance || '';
  document.getElementById('chalanCommission').value = COMMISSION_1ST_PARTY;
  updateChalanPriceAfterCom();
  document.getElementById('chalanNo').value = '';
  document.getElementById('chalanDeliveryDate').value = new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  // If this unit was already marked Sold, the buyer's name was captured
  // then — no reason to make staff type it out a second time here.
  document.getElementById('chalanCustName').value = s.customerName || '';
  document.getElementById('chalanAddress').value = '';
  document.getElementById('chalanContact').value = '';

  const modal = document.getElementById('chalanFormModal');
  modal.classList.remove('hidden');
  modal.classList.add('flex');
};

window.closeChalanModal = ()=>{
  const modal = document.getElementById('chalanFormModal');
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  currentChalanUnitId = null;
};

function updateChalanPriceAfterCom(){
  const ins = parseFloat(document.getElementById('chalanInsAmount').value) || 0;
  const com = parseFloat(document.getElementById('chalanCommission').value) || 0;
  const net = ins - com;
  document.getElementById('chalanPriceAfterCom').value = 'Rs. '+net.toLocaleString('en-IN');
}

document.getElementById('chalanInsAmount')?.addEventListener('input', updateChalanPriceAfterCom);

document.getElementById('chalanCommission')?.addEventListener('input', updateChalanPriceAfterCom);

// Switching Insurance Type re-fills both the insurance amount (from
// whichever rate the bike model has on file) and the commission (from the
// Master-set default for that type) — both stay editable afterward, this
// is just a sensible starting point instead of blank fields every time.
document.getElementById('chalanInsType')?.addEventListener('change', (e)=>{
  const s = (currentChalanSourceCol==='hh_inventory' ? hhInvData : invData).find(x=>x.id===currentChalanUnitId);
  const bike = s ? allMasterBikes.find(b=>b.name===resolveModelName(s.model)) : null;
  const comMap = { '1st Party':COMMISSION_1ST_PARTY, '3rd Party':COMMISSION_3RD_PARTY };
  document.getElementById('chalanCommission').value = comMap[e.target.value] ?? '';
  if(bike){
    const insMap = { '1st Party':bike.firstPartyInsurance, '3rd Party':bike.thirdPartyInsurance };
    const amt = insMap[e.target.value];
    if(amt !== undefined && amt !== null) document.getElementById('chalanInsAmount').value = amt;
  }
  updateChalanPriceAfterCom();
});

let pendingChalanRecord = null; // staged by Preview, only written to Firestore once Print is actually pressed

window.previewChalan = ()=>{
  const s = (currentChalanSourceCol==='hh_inventory' ? hhInvData : invData).find(x=>x.id===currentChalanUnitId);
  if(!s){ toast('Unit not found.','err'); return; }
  const custName = document.getElementById('chalanCustName').value.trim();
  if(!custName){ toast('Customer name (Delivered To) is required.','err'); return; }
  if(chalanData.length >= MAX_CHALANS){
    showLimitExceededModal('Chalan Limit Reached', `Chalan records are capped at ${MAX_CHALANS}. Delete old ones first, or reach out below to have the limit raised.`);
    return;
  }

  const price = parseFloat(document.getElementById('chalanPrice').value) || 0;
  const insAmount = parseFloat(document.getElementById('chalanInsAmount').value) || 0;
  const commission = parseFloat(document.getElementById('chalanCommission').value) || 0;
  const priceAfterCom = insAmount - commission;
  const makeYearRaw = document.getElementById('chalanMfdDate').value.trim();
  if(makeYearRaw && !normalizeMakeYear(makeYearRaw)){ toast(makeYearHint(),'warn'); document.getElementById('chalanMfdDate').focus(); return; }
  const makeYear = String(normalizeMakeYear(makeYearRaw) || currentMakeYear());
  const insType = document.getElementById('chalanInsType').value;
  const chalanNo = document.getElementById('chalanNo').value.trim();
  const deliveryDate = document.getElementById('chalanDeliveryDate').value.trim();
  const address = document.getElementById('chalanAddress').value.trim();
  const contact = document.getElementById('chalanContact').value.trim();

  renderChalanIntoWrappers({
    model: s.model || '', chassis: s.chassis || '', engine: s.engine || '', regNo: s.regNo || '',
    makeYear, price, insAmount: priceAfterCom, insType,
    chalanNo, deliveryDate, custName, address, contact
  });

  // Staged, not saved yet — Print (below) is what actually commits this to
  // Firestore. Previewing (and re-previewing after tweaking a field) never
  // creates a record on its own, so there's no clutter from someone who
  // previewed a few times before getting the details right.
  pendingChalanRecord = {
    unitId: currentChalanUnitId, model: s.model||'', chassis: s.chassis||'', engine: s.engine||'', regNo: s.regNo||'',
    makeYear, price, insType, insAmount, commission, priceAfterCom,
    chalanNo, deliveryDate, custName, address, contact
  };

  window.closeChalanModal();
  const pModal = document.getElementById('chalanPreviewModal');
  pModal.classList.remove('hidden');
  pModal.classList.add('flex');
  window.setChalanPrintMode('top');
};
