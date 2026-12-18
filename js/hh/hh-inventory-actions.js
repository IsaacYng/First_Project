/* ==========================================================================
   js/hh/hh-inventory-actions.js
   HH Inventory — selection, delete, save, status/flag setters
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Multi-select + bulk delete (HH Inventory) ─── */
let selectedHHInvIds = new Set();

function updateDeleteSelectedHHBtn(){
  const btn = document.getElementById('deleteSelectedHHBtn');
  const countEl = document.getElementById('deleteSelectedHHCount');
  const cancelBtn = document.getElementById('cancelSelectHHBtn');
  const hint = document.getElementById('selectModeHintHH');
  if(!btn || !countEl) return;
  const inSelectMode = document.getElementById('hhInvTable')?.classList.contains('select-mode');
  countEl.textContent = selectedHHInvIds.size;
  if(selectedHHInvIds.size>0){ btn.classList.remove('hidden'); btn.classList.add('flex'); }
  else { btn.classList.add('hidden'); btn.classList.remove('flex'); }
  toggleBulkControls('hh', selectedHHInvIds.size);
  if(cancelBtn){
    if(inSelectMode){ cancelBtn.classList.remove('hidden'); cancelBtn.classList.add('flex'); }
    else { cancelBtn.classList.add('hidden'); cancelBtn.classList.remove('flex'); }
  }
  if(hint){
    if(inSelectMode && selectedHHInvIds.size===0){ hint.classList.remove('hidden'); hint.classList.add('flex'); }
    else { hint.classList.add('hidden'); hint.classList.remove('flex'); }
  }
  const selectAll = document.getElementById('hhInvSelectAll');
  if(selectAll){
    const visibleIds = getFilteredHHInv().map(s=>s.id);
    const allChecked = visibleIds.length>0 && visibleIds.every(id=>selectedHHInvIds.has(id));
    selectAll.checked = allChecked;
    selectAll.indeterminate = !allChecked && visibleIds.some(id=>selectedHHInvIds.has(id));
  }
}

window.toggleSelectHHInvUnit = (id, checked)=>{
  if(checked) selectedHHInvIds.add(id); else selectedHHInvIds.delete(id);
  updateDeleteSelectedHHBtn();
};

window.toggleSelectAllHHInv = (checked)=>{
  const visibleIds = getFilteredHHInv().map(s=>s.id);
  if(checked) visibleIds.forEach(id=>selectedHHInvIds.add(id));
  else visibleIds.forEach(id=>selectedHHInvIds.delete(id));
  renderHHInvTable();
};

window.deleteSelectedHHInvUnits = async ()=>{
  if(!selectedHHInvIds.size) return;
  if(isBulkOpRunning('hh-delete')){ toast('Already deleting — please wait for it to finish.','warn'); return; }
  const ids = [...selectedHHInvIds];
  const proceed = await showDangerousConfirm({
    title: `Delete ${ids.length} selected HH unit${ids.length!==1?'s':''}?`,
    message: `This will <b>permanently delete ${ids.length} selected unit${ids.length!==1?'s':''}</b> from HH Inventory. This cannot be undone.<br><br>The button unlocks in 5 seconds — please make sure this is really what you want.`,
    okText: 'Delete Selected'
  });
  if(!proceed) return;
  startBulkOp('hh-delete');
  try{
    const targets = ids.map(id=>hhInvData.find(x=>x.id===id)).filter(Boolean);
    for(let i=0;i<targets.length;i++){
      showBulkProgress('Deleting', i+1, targets.length);
      await moveToTrash('hh_inventory', targets[i].id, targets[i]);
    }
    const chunks = [];
    for(let i=0;i<ids.length;i+=400) chunks.push(ids.slice(i,i+400));
    for(const chunk of chunks){
      const batch = writeBatch(db);
      chunk.forEach(id=>batch.delete(doc(db,'hh_inventory',id)));
      await batch.commit();
    }
    logActivity('Bulk Deleted', 'hh_inventory', { model: `${targets.length} unit(s)`, sn: '' });
    toast(`${ids.length} HH unit(s) moved to Trash.`);
    selectedHHInvIds.clear();
    document.getElementById('hhInvTable')?.classList.remove('select-mode');
    updateDeleteSelectedHHBtn();
  }catch(e){ toast('Delete failed: '+friendlyError(e),'err'); }
  finally{ endBulkOp('hh-delete'); hideBulkProgress(); }
};

document.getElementById('hhOwnerSelect')?.addEventListener('change', function(){
  const wrap = document.getElementById('hhOwnerNameWrap');
  if(this.value==='other'){ wrap.style.display='flex'; } else { wrap.style.display='none'; document.getElementById('hhOwnerName').value=''; }
});

document.getElementById('saveHHInvBtn').addEventListener('click', async()=>{
  if(!currentEditHHInvId && (await getAccurateTotalInventoryCount(true)) >= MAX_TOTAL_INVENTORY_UNITS){
    toast(`Storage full — ${MAX_TOTAL_INVENTORY_UNITS} unit limit reached.`,'err');
    showLimitExceededModal('Inventory Limit Reached', `Inventory + HH Inventory combined has reached the ${MAX_TOTAL_INVENTORY_UNITS} unit limit. Delete or clear out some units (Trash included) first, or reach out below to have the limit raised.`);
    return;
  }
  const modelTyped = document.getElementById('hhModelInput').value.trim();
  const bikeInfo = findMasterBikeByName(modelTyped);
  if(!modelTyped || !bikeInfo){ toast('Model not found in the master price list — check spelling or add it there first.','err'); return; }
  const modelName = bikeInfo.name;

  const chassisCheck = Validate.identifierCode(document.getElementById('hhChassis').value, { label:'Chassis No' });
  const engineCheck = Validate.identifierCode(document.getElementById('hhEngine').value, { label:'Engine No' });
  const colorCheck = Validate.text(document.getElementById('hhColor').value, { label:'Colour', max:40 });
  const regNoCheck = Validate.text(document.getElementById('hhRegNo').value, { min:0, max:40, label:'Registration No' });
  const eventCheck = Validate.text(document.getElementById('hhEventName').value, { label:'Mela/Event name', max:60 });
  const firstErr = [chassisCheck, engineCheck, colorCheck, eventCheck].find(c=>!c.ok);
  if(firstErr){ toast(firstErr.error,'err'); return; }
  if(!regNoCheck.ok){ toast(regNoCheck.error,'err'); return; }
  const chassis = chassisCheck.value, engine = engineCheck.value, color = colorCheck.value, regNo = regNoCheck.value, eventName = eventCheck.value;
  const hhMyRaw = (document.getElementById('hhMakeYear')?.value || '').trim();
  const hhMakeYear = normalizeMakeYear(hhMyRaw);
  if(hhMyRaw && !hhMakeYear){ toast(makeYearHint(),'warn'); return; }
  const owner = ['dealer','hh','other'].includes(document.getElementById('hhOwnerSelect').value) ? document.getElementById('hhOwnerSelect').value : 'dealer';
  const ownerName = owner==='other' ? document.getElementById('hhOwnerName').value.trim() : '';
  if(owner==='other' && !ownerName){ toast('Enter the owner\'s name for an "Other" unit.','err'); return; }

  const dup = hhInvData.find(x=>x.id!==currentEditHHInvId && (normId(x.chassis)===normId(chassis) || normId(x.engine)===normId(engine)));
  if(dup){
    const proceed = await showConfirm({
      title:'Possible duplicate unit',
      message:`Chassis/Engine already exists in HH Inventory — S.N <b>${dup.sn||'—'}</b>, <b>${escapeHtml(dup.model)}</b>, ${escapeHtml(dup.color||'—')}.<br><br>Save anyway?`,
      okText:'Save Anyway', okColorClass:'text-amber-600 hover:bg-amber-50',
      iconClass:'fa-triangle-exclamation', iconColor:'#964734', iconBg:'#FBF6EA'
    });
    if(!proceed) return;
  } else {
    // Same chassis/engine can't physically be in both stock lists at once —
    // warn if it's already sitting in the main Inventory.
    const invDup = findInvCrossDuplicate(chassis, engine);
    if(invDup){
      const whichField = normId(invDup.chassis)===normId(chassis) ? 'Chassis No' : 'Engine No';
      const proceed = await showConfirm({
        title: 'Found in main Inventory',
        message: `${whichField} already exists in the main <b>Inventory</b> — S.N <b>${invDup.sn||'—'}</b>, <b>${escapeHtml(invDup.model)}</b>, ${escapeHtml(invDup.color||'—')}.<br><br>A unit shouldn't normally sit in both lists at once — add here anyway?`,
        okText: 'Add Anyway',
        okColorClass: 'text-amber-600 hover:bg-amber-50',
        iconClass: 'fa-triangle-exclamation', iconColor:'#964734', iconBg:'#FBF6EA'
      });
      if(!proceed) return;
    }
  }

  try{
    if(currentEditHHInvId){
      const prevHH = hhInvData.find(x=>x.id===currentEditHHInvId) || {};
      const hhNewStatus = document.getElementById('hhStatus').value || 'Available';
      const hhNewCustomer = document.getElementById('hhCustomerName').value.trim();
      const hhNewSoldFrom = document.getElementById('hhSoldFrom').value.trim();
      const hhPayload = {model:modelName,chassis,engine,regNo,color,eventName,owner,ownerName,status:hhNewStatus,customerName:hhNewCustomer};
      if(hhMakeYear) hhPayload.makeYear = hhMakeYear; else if(!normalizeMakeYear(prevHH.makeYear)) hhPayload.makeYear = currentMakeYear();
      // Sold From is only meaningful on a sold unit; stamp the date only on
      // the transition into Sold so re-saving never rewrites the original.
      if(hhNewStatus==='Sold'){
        hhPayload.soldFrom = hhNewSoldFrom || prevHH.soldFrom || 'Mela/Event';
        if(prevHH.status!=='Sold') hhPayload.soldAt = new Date();
      }
      if(currentEditHHInvId === unitDocId(prevHH.chassis) && unitDocId(chassis) && unitDocId(chassis) !== currentEditHHInvId){
        await renameUnitDoc('hh_inventory', currentEditHHInvId, hhPayload, prevHH.chassis);
      } else {
        await updateDoc(doc(db,"hh_inventory",currentEditHHInvId), hhPayload);
      }
      logActivity('Updated', 'hh_inventory', { model: modelName, chassis });
      toast('HH unit updated!');
      window.cancelHHInvEdit();
    } else {
      const nextSn = await getAccurateNextSn('hh_inventory');
      const hhAddStatus = document.getElementById('hhStatus').value || 'Available';
      const hhAddCustomer = document.getElementById('hhCustomerName').value.trim();
      const hhAddSoldFrom = document.getElementById('hhSoldFrom').value.trim();
      const hhNewDoc = {sn:nextSn,model:modelName,chassis,engine,regNo,color,eventName,owner,ownerName,status:hhAddStatus,customerName:hhAddCustomer,makeYear:(hhMakeYear||currentMakeYear()),addedAt:new Date()};
      if(hhAddStatus==='Sold'){ hhNewDoc.soldAt = new Date(); hhNewDoc.soldFrom = hhAddSoldFrom || 'Mela/Event'; }
      await createUnitDoc("hh_inventory", hhNewDoc);
      logActivity('Added', 'hh_inventory', { model: modelName, chassis, sn: nextSn });
      ['hhChassis','hhEngine','hhRegNo','hhColor','hhOwnerName','hhCustomerName','hhSoldFrom'].forEach(id=>document.getElementById(id).value='');
      const evField = document.getElementById('hhEventName');
      if(evField) evField.value = getActiveMelaEventName();
      document.getElementById('hhStatus').value='Available';
      const hmy=document.getElementById('hhMakeYear'); if(hmy) hmy.value=currentMakeYear();
      document.getElementById('hhStatus')?._csSync?.();
      document.getElementById('hhModelInput').value='';
      document.getElementById('hhOwnerSelect').value='hh';
      document.getElementById('hhOwnerNameWrap').style.display='none';
      toast('HH unit added — S.N '+nextSn+' assigned, marked Available.');
    }
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
});

window._setHHInvStatus = async (id, status) => {
  const s = hhInvData.find(x=>x.id===id);
  const modelLabel = s ? `${escapeHtml(s.model)} — ${escapeHtml(s.color||'')}`.trim() : 'this unit';
  const needsCustomer = (status==='Booked' || status==='Sold');
  const existingName = escapeHtml(s?.customerName||'');
  const existingSoldFrom = s?.soldFrom || 'Mela/Event';
  const isKnownSoldFrom = existingSoldFrom==='Showroom' || existingSoldFrom==='Mela/Event';
  // Others + a manual box — a mela unit doesn't only ever sell at the
  // mela or the showroom; it could go out through some other channel
  // entirely (another dealer's stall, a referral, etc.), so this isn't
  // locked to just two options.
  const soldFromField = status==='Sold' ? `<br><br>
       <label style="font-size:10.5px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:5px;">Sold From</label>
       <select id="confirmSoldFromInput" onchange="document.getElementById('confirmSoldFromOtherWrap').style.display=this.value==='Other'?'block':'none'" style="width:100%;padding:9px 12px;border:2px solid #E2E8F0;border-radius:8px;font-size:13.5px;font-weight:600;color:#1F2430;box-sizing:border-box;outline:none;">
         <option value="Showroom" ${existingSoldFrom==='Showroom'?'selected':''}>Showroom</option>
         <option value="Mela/Event" ${existingSoldFrom==='Mela/Event'?'selected':''}>Mela / Event</option>
         <option value="Other" ${!isKnownSoldFrom?'selected':''}>Other</option>
       </select>
       <div id="confirmSoldFromOtherWrap" style="${isKnownSoldFrom?'display:none;':'display:block;'}margin-top:8px;">
         <input id="confirmSoldFromOtherInput" type="text" value="${!isKnownSoldFrom?escapeHtml(existingSoldFrom):''}" placeholder="e.g. Another dealer's stall"
           style="width:100%;padding:9px 12px;border:2px solid #E2E8F0;border-radius:8px;font-size:13.5px;font-weight:600;color:#1F2430;box-sizing:border-box;outline:none;">
       </div>` : '';
  const message = needsCustomer
    ? `<b>${modelLabel}</b> will be marked <b>${status}</b>.<br><br>
       <label style="font-size:10.5px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:5px;">Customer Name (optional)</label>
       <input id="confirmCustomerNameInput_hhStatus" type="text" value="${existingName}" placeholder="e.g. Santosh Gahatraj Kami"
         style="width:100%;padding:9px 12px;border:2px solid #E2E8F0;border-radius:8px;font-size:13.5px;font-weight:600;color:#1F2430;box-sizing:border-box;outline:none;">${soldFromField}`
    : `<b>${modelLabel}</b> will be marked <b>${status}</b>. Confirm?`;
  // The confirm modal's HTML (including the select above) is inserted
  // synchronously by showConfirm() before it returns its pending Promise,
  // so scheduling this for the very next tick is enough to catch it
  // already in the DOM and give it the same smooth dropdown styling used
  // everywhere else in the app, instead of the bare native <select> look.
  if(status==='Sold') setTimeout(()=>enhanceNativeSelect(document.getElementById('confirmSoldFromInput'), { placeholder:'Sold From' }), 0);
  const proceed = await showConfirm({
    title:'Mark as '+status+'?', message, okText:'Confirm',
    okColorClass:'text-bajaj-blue hover:bg-blue-50',
    iconClass:'fa-rotate', iconColor:'#0FA4AF', iconBg:'#DFF3F4'
  });
  if(!proceed) return;
  const customerName = needsCustomer ? (document.getElementById('confirmCustomerNameInput_hhStatus')?.value.trim() || '') : '';
  let soldFrom;
  if(status==='Sold'){
    const picked = document.getElementById('confirmSoldFromInput')?.value || 'Mela/Event';
    soldFrom = picked==='Other' ? (document.getElementById('confirmSoldFromOtherInput')?.value.trim() || 'Other') : picked;
  }
  try{
    const payload = {status, customerName};
    if(status==='Sold'){ payload.soldAt = new Date(); payload.soldFrom = soldFrom; }
    await updateDoc(doc(db,"hh_inventory",id),payload);
    logActivity(status==='Sold' ? 'Marked Sold' : 'Status: '+status, 'hh_inventory', {...s, customerName});
    if(status==='Sold'){
      await maybePromptChalan(id, 'hh_inventory');
      // Stays in HH Inventory (Sold tab). Use the row menu's "Transfer to Inventory" if you ever want it moved by hand.
      toast(`Unit marked as Sold${customerName?' — '+customerName:''} — it stays in HH Inventory.`);
    } else {
      toast('Unit marked as '+status+(customerName?' — '+customerName:'')+'.');
    }
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};

// On Hold — mechanically the same as Inventory's own HH Sales/HH Hide
// flag: a standalone boolean sitting alongside status, toggled
// independently, rather than a status value of its own. Used for
// multi-day melas where a unit shouldn't show as on-display today but
// will again tomorrow.
// Same flag, same meaning, same UI as Inventory's own _setHHFlag — on
// request, one consistent HH Sales/HH Hide system across both
// collections instead of a separate "Hold" concept that needed its own
// explanation.
window._setHHInvFlag = async (id, hhFlag) => {
  const s = hhInvData.find(x=>x.id===id);
  const modelLabel = s ? `${escapeHtml(s.model)} — ${escapeHtml(s.color||'')}`.trim() : 'this unit';
  const existingName = escapeHtml(s?.customerName||'');
  const customerField = `<br><br>
    <label style="font-size:10.5px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:.05em;display:block;margin-bottom:5px;">Customer Name (optional)</label>
    <input id="confirmCustomerNameInput_hhFlag" type="text" value="${existingName}" placeholder="e.g. Santosh Gahatraj Kami"
      style="width:100%;padding:9px 12px;border:2px solid #E2E8F0;border-radius:8px;font-size:13.5px;font-weight:600;color:#1F2430;box-sizing:border-box;outline:none;">`;
  let title, message;
  if(hhFlag==='Sales'){
    title = 'Mark as HH Sales?';
    message = `<b>${modelLabel}</b> will be counted in our stock and reported to HH as sold. Confirm?`;
  } else if(hhFlag==='Hide'){
    title = 'Mark as HH Hide?';
    // HH Hide means the bike is really sold — capture who it went to, same as Mark Sold does.
    message = `<b>${modelLabel}</b> will be removed from our stock count and held back from HH's report.${customerField}`;
  } else {
    title = 'Undo HH flag?';
    message = `Remove the HH flag from <b>${modelLabel}</b> and go back to normal status-based counting. Confirm?`;
  }
  const proceed = await showConfirm({
    title, message, okText:'Confirm',
    okColorClass:'text-bajaj-blue hover:bg-blue-50',
    iconClass:'fa-bullseye', iconColor:'#0FA4AF', iconBg:'#DFF3F4'
  });
  if(!proceed) return;
  const customerName = hhFlag==='Hide' ? (document.getElementById('confirmCustomerNameInput_hhFlag')?.value.trim() || '') : undefined;
  try{
    const payload = { hhFlag: hhFlag || null };
    if(customerName !== undefined) payload.customerName = customerName;
    await updateDoc(doc(db,"hh_inventory",id), payload);
    logActivity(hhFlag==='Sales' ? 'HH Sales' : (hhFlag==='Hide' ? 'HH Hide (Sold)' : 'HH Flag Undone'), 'hh_inventory', {...s, customerName: customerName!==undefined?customerName:s?.customerName});
    if(hhFlag==='Sales') toast('Marked as HH Sales — counted in our stock, reported to HH.');
    else if(hhFlag==='Hide') toast('Marked as HH Hide'+(customerName?' — '+customerName:'')+' — NOT counted in our stock, held back from HH\'s report.');
    else toast('HH flag cleared.');
    if(hhFlag==='Hide') maybePromptChalan(id, 'hh_inventory');
  }catch(e){ toast('Error: '+friendlyError(e),'err'); }
};
