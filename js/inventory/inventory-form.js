/* ==========================================================================
   js/inventory/inventory-form.js
   Inventory form — save stock, edit inventory
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

document.getElementById('saveStockBtn').addEventListener('click',async()=>{
  if(!currentEditInvId && (await getAccurateTotalInventoryCount(true)) >= MAX_TOTAL_INVENTORY_UNITS){
    toast(`Storage full — ${MAX_TOTAL_INVENTORY_UNITS} unit limit reached.`,'err');
    showLimitExceededModal('Inventory Limit Reached', `Inventory + HH Inventory combined has reached the ${MAX_TOTAL_INVENTORY_UNITS} unit limit. Delete or clear out some units (Trash included) first, or reach out below to have the limit raised.`);
    return;
  }
  const modelTyped=document.getElementById('stockModelSelect').value.trim();
  const bikeInfo=findMasterBikeByName(modelTyped);
  if(!modelTyped||!bikeInfo){toast('Model not found in the master price list — check spelling or add it there first.','err');return;}
  const modelName = bikeInfo.name; // canonical spelling/casing from the master list

  const chassisCheck = Validate.identifierCode(document.getElementById('sChassis').value, { label:'Chassis No' });
  const engineCheck = Validate.identifierCode(document.getElementById('sEngine').value, { label:'Engine No' });
  const colorCheck = Validate.text(document.getElementById('sColor').value, { label:'Colour', max:40 });
  const regNoCheck = Validate.text(document.getElementById('sRegNo').value, { min:0, max:40, label:'Registration No' });
  const firstErr = [chassisCheck, engineCheck, colorCheck].find(c=>!c.ok);
  if(firstErr){ toast(firstErr.error,'err'); return; }
  if(!regNoCheck.ok){ toast(regNoCheck.error,'err'); return; }
  const chassis = chassisCheck.value, engine = engineCheck.value, color = colorCheck.value, regNo = regNoCheck.value;

  const dup = findDuplicateUnit(chassis, engine, currentEditInvId);
  if(dup){
    const whichField = normId(dup.chassis)===normId(chassis) ? 'Chassis No' : 'Engine No';
    const proceed = await showConfirm({
      title: 'Possible duplicate unit',
      message: `${whichField} already exists in inventory — S.N <b>${dup.sn||'—'}</b>, <b>${escapeHtml(dup.model)}</b>, ${escapeHtml(dup.color||'—')}, Chassis <b>${escapeHtml(dup.chassis||'—')}</b>, Engine <b>${escapeHtml(dup.engine||'—')}</b>.<br><br>${currentEditInvId?'Save this unit anyway?':'Add this unit anyway?'}`,
      okText: currentEditInvId?'Save Anyway':'Add Anyway',
      okColorClass: 'text-amber-600 hover:bg-amber-50',
      iconClass: 'fa-triangle-exclamation', iconColor:'#964734', iconBg:'#FBF6EA'
    });
    if(!proceed) return;
  } else {
    // Same chassis/engine can't physically be in Inventory AND HH Inventory
    // at once — warn if it's already sitting in the HH stock list.
    const hhDup = findHHCrossDuplicate(chassis, engine);
    if(hhDup){
      const whichField = normId(hhDup.chassis)===normId(chassis) ? 'Chassis No' : 'Engine No';
      const proceed = await showConfirm({
        title: 'Found in HH Inventory',
        message: `${whichField} already exists in <b>HH Inventory</b> — S.N <b>${hhDup.sn||'—'}</b>, <b>${escapeHtml(hhDup.model)}</b>, ${escapeHtml(hhDup.color||'—')}.<br><br>A unit shouldn't normally sit in both lists at once — add here anyway?`,
        okText: 'Add Anyway',
        okColorClass: 'text-amber-600 hover:bg-amber-50',
        iconClass: 'fa-triangle-exclamation', iconColor:'#964734', iconBg:'#FBF6EA'
      });
      if(!proceed) return;
    }
  }

  // Make Year: blank = current year (new unit) / keep as is (edit); otherwise must be a sane year
  const myRaw = (document.getElementById('sMakeYear')?.value || '').trim();
  const makeYear = normalizeMakeYear(myRaw);
  if(myRaw && !makeYear){ toast(makeYearHint(),'warn'); return; }

  try {
    if(currentEditInvId){
      // Status and Customer Name are editable here as well as from the row
      // menu, so a wrong entry can be corrected in one place instead of
      // needing a second trip through Mark Sold.
      const prev = invData.find(x=>x.id===currentEditInvId) || {};
      const newStatus = document.getElementById('sStatus').value || 'Available';
      const newCustomer = document.getElementById('sCustomerName').value.trim();
      const invPayload = {model:modelName,chassis,engine,regNo,color,status:newStatus,customerName:newCustomer,area:(document.getElementById('sArea').value||'Workshop')};
      if(makeYear) invPayload.makeYear = makeYear; else if(!normalizeMakeYear(prev.makeYear)) invPayload.makeYear = currentMakeYear();
      // Stamp the sale only on the transition into Sold, so re-saving an
      // already-sold unit never rewrites its original sale date.
      if(newStatus==='Sold' && prev.status!=='Sold'){ invPayload.soldAt = new Date(); invPayload.soldFrom = prev.soldFrom || 'Showroom'; }
      // Chassis-keyed unit + the chassis was edited -> the document moves to the new id (chalans re-linked).
      if(currentEditInvId === unitDocId(prev.chassis) && unitDocId(chassis) && unitDocId(chassis) !== currentEditInvId){
        await renameUnitDoc('inventory', currentEditInvId, invPayload, prev.chassis);
      } else {
        await updateDoc(doc(db,"inventory",currentEditInvId), invPayload);
      }
      logActivity('Updated', 'inventory', { model: modelName, chassis });
      toast('Unit updated!');
      window.cancelInvEdit();
    } else {
      // Auto S.N — queried fresh from Firestore (not the locally-cached
      // page) so two quick adds, or a dealership with more stock than one
      // page holds, can never both land on the same S.N.
      const nextSn = await getAccurateNextSn('inventory');
      const addStatus = document.getElementById('sStatus').value || 'Available';
      const addCustomer = document.getElementById('sCustomerName').value.trim();
      const newDoc = {sn:nextSn,model:modelName,chassis,engine,regNo,color,status:addStatus,customerName:addCustomer,area:(document.getElementById('sArea').value||'Workshop'),makeYear:(makeYear||currentMakeYear()),addedAt:new Date()};
      if(addStatus==='Sold'){ newDoc.soldAt = new Date(); newDoc.soldFrom = 'Showroom'; }
      await createUnitDoc("inventory", newDoc);
      logActivity('Added', 'inventory', { model: modelName, chassis, sn: nextSn });
      ['sRegNo','sChassis','sEngine','sColor','sCustomerName'].forEach(id=>document.getElementById(id).value='');
      document.getElementById('sStatus').value='Available';
      document.getElementById('sStatus')?._csSync?.();
      const sa=document.getElementById('sArea'); if(sa){ sa.value='Workshop'; }
      const smy=document.getElementById('sMakeYear'); if(smy) smy.value=currentMakeYear();
      document.getElementById('stockModelSelect').value='';
      toast('Unit added — S.N '+nextSn+' assigned automatically, marked Available.');
    }
  }catch(e){toast('Error: '+friendlyError(e),'err');}
});

window._editInventory=(id)=>{
  const s=invData.find(x=>x.id===id); if(!s)return;
  populateModelDropdown();
  document.getElementById('stockModelSelect').value=s.model||'';
  document.getElementById('sChassis').value=s.chassis||'';
  document.getElementById('sEngine').value=s.engine||'';
  document.getElementById('sRegNo').value=s.regNo||'';
  document.getElementById('sColor').value=s.color||'';
  const smyE=document.getElementById('sMakeYear'); if(smyE) smyE.value = normalizeMakeYear(s.makeYear) || currentMakeYear();
  document.getElementById('sStatus').value=s.status||'Available';
  document.getElementById('sStatus')?._csSync?.();
  document.getElementById('sCustomerName').value=s.customerName||'';
  populateAreaSelect(s.area || 'Workshop');
  currentEditInvId=id;
  const btn=document.getElementById('saveStockBtn');
  btn.innerHTML='<i class="fas fa-rotate"></i> Update Unit';
  document.getElementById('invFormTitle').textContent='Edit Inventory Unit';
  const cancel = document.getElementById('cancelInvBtn');
  cancel.classList.remove('hidden'); cancel.classList.add('flex');
  openInvFormModal();
  toast('Unit loaded for editing');
};
