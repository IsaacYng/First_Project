/* ==========================================================================
   js/backup/backup-restore.js
   Full backup download + restore from backup
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

window.downloadFullBackup = ()=>{
  if(currentUserRole === 'recondition'){ toast('Recondition ID can only download Recondition Stock, Exchange Stock, and Blue Book files individually — not the full backup.','err'); return; }
  const btn = document.getElementById('fullBackupBtn');
  if(btn){ btn.disabled = true; btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Preparing…'; }
  try{
    const wb = XLSX.utils.book_new();
    const addSheet = (name, rows, cols) => {
      if(!rows || !rows.length) return;
      const ws = XLSX.utils.json_to_sheet(rows);
      if(cols) ws['!cols'] = cols;
      XLSX.utils.book_append_sheet(wb, ws, name.slice(0,31)); // Excel sheet-name limit
    };
    const fmtDate = d => { if(!d) return ''; const dt = d?.toDate ? d.toDate() : new Date(d); return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('en-GB'); };

    addSheet('Inventory', invData.map(s=>({
      'S.N':s.sn||'', 'Model':s.model||'', 'Chassis':s.chassis||'', 'Engine':s.engine||'', 'RegNo':s.regNo||'',
      'Colour':s.color||'', 'Status':s.status||'', 'Customer':s.customerName||'', 'Sold From':s.soldFrom||'',
      'Sold Date':fmtDate(s.soldAt), 'Added Date':fmtDate(s.addedAt), 'HH Flag':s.hhFlag||''
    })));
    addSheet('HH Inventory', hhInvData.map(s=>({
      'S.N':s.sn||'', 'Model':s.model||'', 'Chassis':s.chassis||'', 'Engine':s.engine||'', 'RegNo':s.regNo||'',
      'Colour':s.color||'', 'Event':s.eventName||'', 'Owner':s.owner==='other'?'Other':(s.owner==='hh'?'HH':'Dealer'),
      'Owner Name':s.owner==='other'?(s.ownerName||''):'', 'Status':s.status||'', 'HH Flag':s.hhFlag||'', 'Customer':s.customerName||'',
      'Sold From':s.soldFrom||'', 'Sold Date':fmtDate(s.soldAt), 'Added Date':fmtDate(s.addedAt)
    })));
    addSheet('Exchange Stock (Mela)', exchangeData.map(s=>({
      'S.N':s.sn||'', 'Model':s.model||'', 'Make Year':s.makeYear||'', 'RegNo':s.regNo||'', 'Valuation':s.valuation||0,
      'Additional Valuation':s.additionalValuation||0, 'Payable Amount':s.payableAmount ?? ((s.valuation||0)-(s.additionalValuation||0)),
      'Blue Book':s.blueBook==='yes'?'Yes':'No', 'Key':s.key==='yes'?'Yes':'No', 'File':s.file==='yes'?'Yes':'No',
      'Ownership Transfer':s.inspectionStatus||'Pending', 'Blue Book File':documents.find(d=>d.id===s.blueBookDocId)?.fileName||'',
      'Customer':s.customerName||'', 'Contact':s.contact||'', 'Pass Area':s.passArea||'', 'Mela':s.mela||'', 'Send To':s.sendTo||'', 'Status':s.status||'', 'Remarks':s.remarks||'',
      'Added Date':fmtDate(s.addedAt)
    })));
    addSheet('Exchange Stock (Showroom)', exchangeSrData.map(s=>({
      'S.N':s.sn||'', 'Model':s.model||'', 'Make Year':s.makeYear||'', 'RegNo':s.regNo||'', 'Valuation':s.valuation||0,
      'Additional Valuation':s.additionalValuation||0, 'Payable Amount':s.payableAmount ?? ((s.valuation||0)-(s.additionalValuation||0)),
      'Blue Book':s.blueBook==='yes'?'Yes':'No', 'Key':s.key==='yes'?'Yes':'No', 'File':s.file==='yes'?'Yes':'No',
      'Ownership Transfer':s.inspectionStatus||'Pending', 'Blue Book File':documents.find(d=>d.id===s.blueBookDocId)?.fileName||'',
      'Customer':s.customerName||'', 'Contact':s.contact||'', 'Send To':s.sendTo||'', 'Status':s.status||'', 'Remarks':s.remarks||'',
      'Added Date':fmtDate(s.addedAt)
    })));
    addSheet('Price List', allMasterBikes.map(b=>({
      'Model':b.name||'', 'Category':b.category||'', 'Price':b.price||0,
      '1st Party Insurance':b.firstPartyInsurance||0, '3rd Party Insurance':b.thirdPartyInsurance||0
    })));
    addSheet('Accessories', accessories.map(a=>({ 'Name':a.name||'', 'Price':a.price||0 })));
    addSheet('Finance Schemes', financeSchemes.map(f=>({
      'Category':f.category||'', 'Down Payment %':f.downPay||'', 'Interest Rate %':f.rate||'', 'Tenures (months)':(f.tenures||[]).join(', ')
    })));
    addSheet('Finance Categories', financeCategories.map(c=>({ 'Name':c.name||'', 'Accessory Names':(c.accessoryNames||[]).join(', ') })));
    // Every field that actually exists on a saved Chalan record — the
    // earlier version of this export dropped Engine/MFD Date/Insurance
    // Amount/Commission, which is exactly the kind of silent gap a
    // "full" backup can't afford to have.
    addSheet('Chalans', chalanData.map(c=>({
      'Chalan No':c.chalanNo||'', 'Model':c.model||'', 'Chassis':c.chassis||'', 'Engine':c.engine||'', 'RegNo':c.regNo||'',
      'MFD Date':c.makeYear||'', 'Customer':c.custName||'', 'Contact':c.contact||'', 'Address':c.address||'',
      'Delivery Date':c.deliveryDate||'', 'Price':c.price||0, 'Insurance Type':c.insType||'', 'Insurance Amount':c.insAmount||0,
      'Commission':c.commission||0, 'Price After Commission':c.priceAfterCom||0
    })));
    addSheet('Customers', buildCustomerIndex().map(c=>({
      'Name':c.name, 'Contact':c.contact||'', 'Address':c.address||'',
      'Purchases':c.purchases.length, 'Chalans':c.chalans.length, 'Exchanges':c.exchanges.length,
      'Last Activity': c.lastActivity ? c.lastActivity.toLocaleDateString('en-GB') : ''
    })));
    addSheet('Important Info', importantData.map(i=>({ 'Type':i.type||'', 'Value 1':i.value1||'', 'Value 2':i.value2||'', 'Note':i.note||'' })));
    addSheet('Model Aliases', modelAliasesData.map(a=>({ 'Typed As':a.alias||'', 'Actually Means':a.canonical||'' })));
    addSheet('Events', events.map(e=>({ 'Title':e.title||'', 'Start':e.startDate||'', 'End':e.endDate||'', 'Location':e.location||'' })));
    addSheet('Storage Areas', stockAreas.map(a=>({ 'Name':a.name||'' })));

    if(!wb.SheetNames.length){ toast('Nothing to back up yet.','warn'); return; }
    XLSX.writeFile(wb, `admin_full_backup_${new Date().toISOString().slice(0,10)}.xlsx`);
    logActivity('Full Backup Downloaded', 'settings', { model: `${wb.SheetNames.length} sheet(s)` });
    toast(`Backup downloaded — ${wb.SheetNames.length} sheet(s).`);
  }catch(e){
    toast('Backup failed: '+friendlyError(e),'err');
  }finally{
    if(btn){ btn.disabled = false; btn.innerHTML = '<i class="fas fa-download"></i> Download Full Backup'; }
  }
};

/* ═══════════════════════════════════════════════════════════════════════
   RESTORE FROM BACKUP — Master-only. Reads a Full Backup .xlsx file and
   re-adds each sheet's rows into the matching Firestore collection.
   Deliberately ADDITIVE ONLY (addDoc, never a delete/overwrite pass) —
   restoring is meant for "put back what's missing after data loss," not
   for syncing/replacing what's already there, so there's no destructive
   path here at all to accidentally trigger.
   ═══════════════════════════════════════════════════════════════════════ */
let restoreParsedWorkbook = null;

document.getElementById('restoreFileInput')?.addEventListener('change', function(e){
  const file = e.target.files[0];
  const btn = document.getElementById('restoreBackupBtn');
  const label = document.getElementById('restoreFileLabel');
  const summary = document.getElementById('restoreSummary');
  summary.classList.add('hidden');
  restoreParsedWorkbook = null;
  btn.disabled = true;
  if(!file){ label.textContent = 'Click to choose a backup .xlsx file…'; return; }
  label.textContent = file.name;
  const reader = new FileReader();
  reader.onload = function(evt){
    try{
      const data = new Uint8Array(evt.target.result);
      const wb = XLSX.read(data, {type:'array'});
      if(!wb.SheetNames.length){ toast('File appears empty.','err'); return; }
      restoreParsedWorkbook = wb;
      btn.disabled = false;
      toast(`${wb.SheetNames.length} sheet(s) detected. Review & click Restore.`);
    }catch(err){
      toast('Could not read file: '+err.message,'err');
    }
  };
  reader.readAsArrayBuffer(file);
});

document.getElementById('restoreBackupBtn')?.addEventListener('click', async ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can restore a backup.','err'); return; }
  if(!restoreParsedWorkbook) return;
  const btn = document.getElementById('restoreBackupBtn');
  const btnText = document.getElementById('restoreBackupBtnText');
  btn.disabled = true;
  btnText.textContent = 'Restoring…';

  const wb = restoreParsedWorkbook;
  const sheetRows = (name) => {
    const ws = wb.Sheets[name];
    return ws ? XLSX.utils.sheet_to_json(ws, {defval:''}) : [];
  };
  const results = []; // {sheet, added, failed}
  const yn = v => String(v||'').trim().toLowerCase()==='yes' ? 'yes' : 'no';

  // S.N-bearing collections need a running counter seeded from Firestore
  // (not the local cache) so a restore never collides with S.N already
  // in use — same reasoning as every other bulk-import in this app.
  async function importSnCollection(sheetName, colName, mapRow, limitCheck){
    const rows = sheetRows(sheetName);
    if(!rows.length) return;
    let nextSn = await getAccurateNextSn(colName);
    let added = 0, failed = 0;
    for(const row of rows){
      if(limitCheck && !limitCheck()){ failed += rows.length - added - failed; break; }
      try{
        await addDoc(collection(db, colName), {...mapRow(row), sn: nextSn, addedAt: new Date()});
        nextSn++; added++;
      }catch(e){ failed++; }
    }
    results.push({ sheet: sheetName, added, failed });
  }
  async function importPlainCollection(sheetName, colName, mapRow, limitCheck){
    const rows = sheetRows(sheetName);
    if(!rows.length) return;
    let added = 0, failed = 0;
    for(const row of rows){
      if(limitCheck && !limitCheck()){ failed += rows.length - added - failed; break; }
      try{ await addDoc(collection(db, colName), mapRow(row)); added++; }
      catch(e){ failed++; }
    }
    results.push({ sheet: sheetName, added, failed });
  }

  try{
    await importSnCollection('Inventory', 'inventory', r => ({
      model:String(r['Model']||''), chassis:String(r['Chassis']||''), engine:String(r['Engine']||''), regNo:String(r['RegNo']||''),
      color:String(r['Colour']||''), status:String(r['Status']||'Available'), customerName:String(r['Customer']||''),
      soldFrom:String(r['Sold From']||''), hhFlag: (r['HH Flag']==='Sales'||r['HH Flag']==='Hide') ? r['HH Flag'] : null
    }), ()=>invData.length < MAX_TOTAL_INVENTORY_UNITS);

    await importSnCollection('HH Inventory', 'hh_inventory', r => ({
      model:String(r['Model']||''), chassis:String(r['Chassis']||''), engine:String(r['Engine']||''), regNo:String(r['RegNo']||''),
      color:String(r['Colour']||''), eventName:String(r['Event']||''),
      owner: String(r['Owner']||'').toLowerCase()==='hh' ? 'hh' : (String(r['Owner']||'').toLowerCase()==='other' ? 'other' : 'dealer'),
      ownerName:String(r['Owner Name']||''), status:String(r['Status']||'Available'),
      hhFlag: (r['HH Flag']==='Sales'||r['HH Flag']==='Hide') ? r['HH Flag'] : null,
      customerName:String(r['Customer']||''), soldFrom:String(r['Sold From']||'')
    }), ()=>hhInvData.length < MAX_TOTAL_INVENTORY_UNITS);

    await importSnCollection('Exchange Stock (Mela)', 'exchange_stock', r => ({
      model:String(r['Model']||''), makeYear:String(r['Make Year']||''), regNo:String(r['RegNo']||''), valuation:Number(r['Valuation'])||0, additionalValuation:Number(r['Additional Valuation'])||0, payableAmount:(Number(r['Valuation'])||0)-(Number(r['Additional Valuation'])||0),
      blueBook:yn(r['Blue Book']), key:yn(r['Key']), file:yn(r['File']), inspectionStatus: (r['Ownership Transfer']===undefined ? r['Inspection'] : r['Ownership Transfer'])==='Pass' ? 'Pass' : 'Pending', customerName:String(r['Customer']||''), contact:String(r['Contact']||''), passArea:String(r['Pass Area']||''), mela:String(r['Mela']||''),
      sendTo:String(r['Send To']||'Bikers Phidim'), status:String(r['Status']||'In Stock'), remarks:String(r['Remarks']||'')
    }), ()=>(exchangeData.length + exchangeSrData.length) < MAX_EXCHANGE_STOCK);

    await importSnCollection('Exchange Stock (Showroom)', 'exchange_stock_showroom', r => ({
      model:String(r['Model']||''), makeYear:String(r['Make Year']||''), regNo:String(r['RegNo']||''), valuation:Number(r['Valuation'])||0, additionalValuation:Number(r['Additional Valuation'])||0, payableAmount:(Number(r['Valuation'])||0)-(Number(r['Additional Valuation'])||0),
      blueBook:yn(r['Blue Book']), key:yn(r['Key']), file:yn(r['File']), inspectionStatus: (r['Ownership Transfer']===undefined ? r['Inspection'] : r['Ownership Transfer'])==='Pass' ? 'Pass' : 'Pending', customerName:String(r['Customer']||''), contact:String(r['Contact']||''),
      sendTo:String(r['Send To']||'Bikers Phidim'), status:String(r['Status']||'In Stock'), remarks:String(r['Remarks']||'')
    }), ()=>(exchangeData.length + exchangeSrData.length) < MAX_EXCHANGE_STOCK);

    // Backward compatibility — older backup files exported before the
    // Showroom/Mela split still say plain "Exchange Stock"; treat that as
    // Mela (the original meaning) so an old backup still restores cleanly.
    await importSnCollection('Exchange Stock', 'exchange_stock', r => ({
      model:String(r['Model']||''), makeYear:String(r['Make Year']||''), regNo:String(r['RegNo']||''), valuation:Number(r['Valuation'])||0, additionalValuation:Number(r['Additional Valuation'])||0, payableAmount:(Number(r['Valuation'])||0)-(Number(r['Additional Valuation'])||0),
      blueBook:yn(r['Blue Book']), key:yn(r['Key']), file:yn(r['File']), inspectionStatus: (r['Ownership Transfer']===undefined ? r['Inspection'] : r['Ownership Transfer'])==='Pass' ? 'Pass' : 'Pending', customerName:String(r['Customer']||''), contact:String(r['Contact']||''), passArea:String(r['Pass Area']||''), mela:String(r['Mela']||''),
      sendTo:String(r['Send To']||'Bikers Phidim'), status:String(r['Status']||'In Stock'), remarks:String(r['Remarks']||'')
    }), ()=>(exchangeData.length + exchangeSrData.length) < MAX_EXCHANGE_STOCK);

    await importPlainCollection('Price List', 'bikes', r => ({
      name:String(r['Model']||''), category:String(r['Category']||''), price:Number(r['Price'])||0,
      firstPartyInsurance:Number(r['1st Party Insurance'])||0, thirdPartyInsurance:Number(r['3rd Party Insurance'])||0
    }), ()=>allMasterBikes.length < MAX_BIKES);
    await importPlainCollection('Accessories', 'accessories', r => ({ name:String(r['Name']||''), price:Number(r['Price'])||0, createdAt:new Date() }), ()=>accessories.length < MAX_ACCESSORIES);
    await importPlainCollection('Finance Schemes', 'finance_schemes', r => ({
      category:String(r['Category']||''), downPay:String(r['Down Payment %']||''), rate:String(r['Interest Rate %']||''),
      tenures:String(r['Tenures (months)']||'').split(',').map(s=>s.trim()).filter(Boolean)
    }), ()=>financeSchemes.length < MAX_FINANCE_SCHEMES);
    await importPlainCollection('Finance Categories', 'finance_categories', r => ({
      name:String(r['Name']||''), accessoryNames:String(r['Accessory Names']||'').split(',').map(s=>s.trim()).filter(Boolean)
    }), ()=>financeCategories.length < MAX_FINANCE_CATEGORIES);
    await importPlainCollection('Chalans', 'chalans', r => ({
      chalanNo:String(r['Chalan No']||''), model:String(r['Model']||''), chassis:String(r['Chassis']||''), engine:String(r['Engine']||''),
      regNo:String(r['RegNo']||''), makeYear:String(r['MFD Date']||''), custName:String(r['Customer']||''), contact:String(r['Contact']||''),
      address:String(r['Address']||''), deliveryDate:String(r['Delivery Date']||''), price:Number(r['Price'])||0,
      insType:String(r['Insurance Type']||''), insAmount:Number(r['Insurance Amount'])||0, commission:Number(r['Commission'])||0,
      priceAfterCom:Number(r['Price After Commission'])||0, createdAt:new Date()
    }), ()=>chalanData.length < MAX_CHALANS);
    await importPlainCollection('Important Info', 'important_info', r => ({
      type:String(r['Type']||''), value1:String(r['Value 1']||''), value2:String(r['Value 2']||''), note:String(r['Note']||'')
    }), ()=>importantData.length < MAX_IMPORTANT_INFO);
    await importPlainCollection('Model Aliases', 'model_aliases', r => ({
      alias:String(r['Typed As']||''), canonical:String(r['Actually Means']||''), createdAt:new Date()
    }), ()=>modelAliasesData.length < MAX_MODEL_ALIASES);
    await importPlainCollection('Events', 'events', r => ({
      title:String(r['Title']||''), startDate:String(r['Start']||''), endDate:String(r['End']||''), location:String(r['Location']||'')
    }), ()=>events.length < MAX_EVENTS);
    await importPlainCollection('Storage Areas', 'stock_areas', r => ({ name:String(r['Name']||'') }), ()=>stockAreas.length < MAX_STOCK_AREAS);

    const summary = document.getElementById('restoreSummary');
    const head = document.getElementById('restoreSummaryHead');
    const body = document.getElementById('restoreSummaryBody');
    const totalAdded = results.reduce((s,r)=>s+r.added,0);
    const totalFailed = results.reduce((s,r)=>s+r.failed,0);
    head.innerHTML = `<span class="text-emerald-600"><i class="fas fa-circle-check"></i> ${totalAdded} record(s) restored</span>` +
      (totalFailed ? ` &nbsp;·&nbsp; <span class="text-red-500"><i class="fas fa-circle-xmark"></i> ${totalFailed} failed</span>` : '');
    body.innerHTML = results.length ? results.map(r=>`
      <div class="px-4 py-2 flex items-center justify-between gap-3">
        <span class="text-slate-600">${escapeHtml(r.sheet)}</span>
        <span class="font-medium whitespace-nowrap">${r.added} added${r.failed?`, <span class="text-red-500">${r.failed} failed</span>`:''}</span>
      </div>`).join('') : `<div class="px-4 py-3 text-slate-400">No recognized sheets found in this file.</div>`;
    summary.classList.remove('hidden');

    logActivity('Backup Restored', 'settings', { model: `${totalAdded} record(s) across ${results.length} sheet(s)` });
    toast(`Restore done: ${totalAdded} added${totalFailed?`, ${totalFailed} failed`:''}.`, totalFailed ? 'err' : 'ok');
  }catch(e){
    toast('Restore failed: '+friendlyError(e),'err');
  }finally{
    btn.disabled = true;
    btnText.textContent = 'Restore';
    restoreParsedWorkbook = null;
    document.getElementById('restoreFileInput').value = '';
    document.getElementById('restoreFileLabel').textContent = 'Click to choose a backup .xlsx file…';
  }
});
