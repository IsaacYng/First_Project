/* ==========================================================================
   js/hh/hh-inventory-form.js
   HH Inventory form modal
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

window.openHHInvFormModal = ()=>{
  populateEventNameDatalist();
  document.getElementById('hhInvFormModal').classList.add('open');
};

window.closeHHInvFormModal = ()=>{
  document.getElementById('hhInvFormModal').classList.remove('open');
};

window._editHHInv = (id)=>{
  const s = hhInvData.find(x=>x.id===id); if(!s) return;
  document.getElementById('hhModelInput').value = s.model||'';
  document.getElementById('hhChassis').value = s.chassis||'';
  document.getElementById('hhEngine').value = s.engine||'';
  document.getElementById('hhRegNo').value = s.regNo||'';
  document.getElementById('hhColor').value = s.color||'';
  const hmyE = document.getElementById('hhMakeYear'); if(hmyE) hmyE.value = normalizeMakeYear(s.makeYear) || currentMakeYear();
  document.getElementById('hhEventName').value = s.eventName||'';
  document.getElementById('hhOwnerSelect').value = ['dealer','hh','other'].includes(s.owner) ? s.owner : 'dealer';
  document.getElementById('hhOwnerName').value = s.ownerName||'';
  document.getElementById('hhOwnerNameWrap').style.display = s.owner==='other' ? 'flex' : 'none';
  document.getElementById('hhStatus').value = s.status||'Available';
  document.getElementById('hhStatus')?._csSync?.();
  document.getElementById('hhCustomerName').value = s.customerName||'';
  document.getElementById('hhSoldFrom').value = s.soldFrom||'';
  currentEditHHInvId = id;
  const btn = document.getElementById('saveHHInvBtn');
  btn.innerHTML = '<i class="fas fa-rotate"></i> Update Unit';
  document.getElementById('hhInvFormTitle').textContent = 'Edit HH Inventory Unit';
  const cancel = document.getElementById('cancelHHInvBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openHHInvFormModal();
  toast('Unit loaded for editing');
};

window.cancelHHInvEdit = ()=>{
  currentEditHHInvId = null;
  ['hhChassis','hhEngine','hhRegNo','hhColor','hhEventName','hhOwnerName'].forEach(id=>document.getElementById(id).value='');
  const hmyC = document.getElementById('hhMakeYear'); if(hmyC) hmyC.value = currentMakeYear();
  document.getElementById('hhModelInput').value='';
  document.getElementById('hhOwnerSelect').value='hh';
  document.getElementById('hhOwnerNameWrap').style.display='none';
  const btn = document.getElementById('saveHHInvBtn');
  btn.innerHTML = '<i class="fas fa-floppy-disk"></i> Save Unit';
  document.getElementById('hhInvFormTitle').textContent = 'Add HH Inventory Unit';
  const cancel = document.getElementById('cancelHHInvBtn');
  cancel.classList.add('hidden'); cancel.classList.remove('flex');
  closeHHInvFormModal();
};
