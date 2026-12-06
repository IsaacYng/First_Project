/* ==========================================================================
   js/storage/storage-limits.js
   Storage cap, system limits modals, upgrade modal
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

// Fills the form with Google's no-cost Cloud Storage allowance. Sets the
// form only — the Master still presses Save, same as the record-limits
// equivalent, so nothing changes without a deliberate confirmation.
window.applyFreeTierStorageLimits = ()=>{
  document.getElementById('storageCapValue').value = 5;
  document.getElementById('storageCapUnit').value = 'GB';
  document.getElementById('storageCapUnit')?._csSync?.();
  document.getElementById('fileSizeCapValue').value = 10;
  document.getElementById('fileSizeCapUnit').value = 'MB';
  document.getElementById('fileSizeCapUnit')?._csSync?.();
  updateStorageCapPreview();
  toast('Filled with the free-tier maximum — press Save Limits to apply.');
};

window.openStorageCapModal = ()=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can change limits.','err'); return; }
  // Both halves of the dialog get filled, since they open together.
  window.populateSystemLimitsFields();
  let unit = 'GB', value = STORAGE_CAP_BYTES / BYTE_UNITS.GB;
  if(value < 1){ unit = 'MB'; value = STORAGE_CAP_BYTES / BYTE_UNITS.MB; }
  if(value >= 1024){ unit = 'TB'; value = STORAGE_CAP_BYTES / BYTE_UNITS.TB; }
  document.getElementById('storageCapValue').value = Math.round(value*100)/100;
  document.getElementById('storageCapUnit').value = unit;
  updateStorageCapPreview();

  let fUnit = 'KB', fValue = DOC_MAX_FILE_SIZE / BYTE_UNITS.KB;
  if(fValue >= 1024){ fUnit = 'MB'; fValue = DOC_MAX_FILE_SIZE / BYTE_UNITS.MB; }
  document.getElementById('fileSizeCapValue').value = Math.round(fValue*100)/100;
  document.getElementById('fileSizeCapUnit').value = fUnit;
  updateFileSizeCapPreview();

  document.getElementById('storageCapModal').classList.remove('hidden');
  document.getElementById('storageCapModal').classList.add('flex');
};

window.closeStorageCapModal = ()=>{
  document.getElementById('storageCapModal').classList.add('hidden');
  document.getElementById('storageCapModal').classList.remove('flex');
};

function updateStorageCapPreview(){
  const value = parseFloat(document.getElementById('storageCapValue').value) || 0;
  const unit = document.getElementById('storageCapUnit').value;
  const bytes = value * (BYTE_UNITS[unit]||BYTE_UNITS.MB);
  const previewEl = document.getElementById('storageCapPreview');
  if(previewEl) previewEl.textContent = `= ${formatBytes(bytes)}. Currently using ${formatBytes(getTotalStorageUsed())}.`;
}

document.getElementById('storageCapValue')?.addEventListener('input', updateStorageCapPreview);

document.getElementById('storageCapUnit')?.addEventListener('change', updateStorageCapPreview);

function updateFileSizeCapPreview(){
  const value = parseFloat(document.getElementById('fileSizeCapValue').value) || 0;
  const unit = document.getElementById('fileSizeCapUnit').value;
  const bytes = value * (BYTE_UNITS[unit]||BYTE_UNITS.KB);
  const previewEl = document.getElementById('fileSizeCapPreview');
  if(previewEl) previewEl.textContent = `= ${formatBytes(bytes)} per upload.`;
}

document.getElementById('fileSizeCapValue')?.addEventListener('input', updateFileSizeCapPreview);

document.getElementById('fileSizeCapUnit')?.addEventListener('change', updateFileSizeCapPreview);

// Both groups save together now that they share one dialog. Storage caps
// go first: if those fail validation there's no reason to write the record
// limits either, and a half-applied save would be worse than none.
window.saveAllLimits = async ()=>{
  const capOk = await window.saveStorageCap({ silent:true, keepOpen:true });
  if(capOk === false) return;
  const limitsOk = await window.saveSystemLimits({ silent:true, keepOpen:true });
  if(limitsOk === false) return;
  toast('Limits updated.');
  window.closeStorageCapModal();
};

window.saveStorageCap = async (opts={})=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can change storage limits.','err'); return false; }
  const value = parseFloat(document.getElementById('storageCapValue').value);
  const unit = document.getElementById('storageCapUnit').value;
  if(!value || value <= 0){ toast('Enter a valid vault storage limit.','err'); return false; }
  const fValue = parseFloat(document.getElementById('fileSizeCapValue').value);
  const fUnit = document.getElementById('fileSizeCapUnit').value;
  if(!fValue || fValue <= 0){ toast('Enter a valid per-file size limit.','err'); return false; }
  const capBytes = value * (BYTE_UNITS[unit]||BYTE_UNITS.MB);
  const maxFileSizeBytes = Math.round(fValue * (BYTE_UNITS[fUnit]||BYTE_UNITS.KB));
  try{
    await setDoc(doc(db,'settings','storage'), { capBytes, capValue:value, capUnit:unit, maxFileSizeBytes, fileSizeValue:fValue, fileSizeUnit:fUnit }, { merge:true });
    logActivity('Storage Limit Changed', 'settings', { model: `Vault: ${value} ${unit}, Per-file: ${fValue} ${fUnit}` });
    if(!opts.silent) toast(`Limits saved — vault ${formatBytes(capBytes)}, per-file ${formatBytes(maxFileSizeBytes)}.`);
    if(!opts.keepOpen) closeStorageCapModal();
    return true;
  }catch(e){ toast('Error: '+friendlyError(e),'err'); return false; }
};

// Both settings groups live in one dialog now, so opening either entry
// point fills both forms and shows the same modal. Kept as two functions
// so existing callers keep working.
window.openSystemLimitsModal = ()=>{
  window.openStorageCapModal();
};

window.populateSystemLimitsFields = ()=>{
  if(currentUserRole !== 'owner') return;
  document.getElementById('limitMaxBikes').value = MAX_BIKES;
  document.getElementById('limitMaxInventory').value = MAX_TOTAL_INVENTORY_UNITS;
  document.getElementById('limitMaxExchange').value = MAX_EXCHANGE_STOCK;
  document.getElementById('limitMaxAccessories').value = MAX_ACCESSORIES;
  document.getElementById('limitMaxFinanceSchemes').value = MAX_FINANCE_SCHEMES;
  document.getElementById('limitMaxChalans').value = MAX_CHALANS;
  document.getElementById('limitMaxImportant').value = MAX_IMPORTANT_INFO;
  document.getElementById('limitMaxAliases').value = MAX_MODEL_ALIASES;
  document.getElementById('limitMaxEvents').value = MAX_EVENTS;
  document.getElementById('limitMaxFinCats').value = MAX_FINANCE_CATEGORIES;
  document.getElementById('limitMaxAreas').value = MAX_STOCK_AREAS;
  document.getElementById('limitCom1stParty').value = COMMISSION_1ST_PARTY;
  document.getElementById('limitCom3rdParty').value = COMMISSION_3RD_PARTY;
};

window.closeSystemLimitsModal = ()=>{
  window.closeStorageCapModal();
};

// Fills the form with the generous defaults rather than writing them
// straight to Firestore — the Master still reviews and presses Save, so
// nothing changes behind their back.
window.applyRecommendedLimits = ()=>{
  Object.entries(RECOMMENDED_LIMITS).forEach(([id,val])=>{
    const el = document.getElementById(id);
    if(el) el.value = val;
  });
  toast('Filled with the recommended maximums — press Save to apply.');
};

window.saveSystemLimits = async (opts={})=>{
  if(currentUserRole !== 'owner'){ toast('Only a Master ID can change record limits.','err'); return false; }
  const maxBikes = parseInt(document.getElementById('limitMaxBikes').value);
  const maxInventory = parseInt(document.getElementById('limitMaxInventory').value);
  const maxExchange = parseInt(document.getElementById('limitMaxExchange').value);
  const maxAccessories = parseInt(document.getElementById('limitMaxAccessories').value);
  const maxFinanceSchemes = parseInt(document.getElementById('limitMaxFinanceSchemes').value);
  const maxChalans = parseInt(document.getElementById('limitMaxChalans').value);
  const maxImportant = parseInt(document.getElementById('limitMaxImportant').value);
  const maxAliases = parseInt(document.getElementById('limitMaxAliases').value);
  const maxEvents = parseInt(document.getElementById('limitMaxEvents').value);
  const maxFinCats = parseInt(document.getElementById('limitMaxFinCats').value);
  const maxAreas = parseInt(document.getElementById('limitMaxAreas').value);
  const com1stParty = parseInt(document.getElementById('limitCom1stParty').value);
  const com3rdParty = parseInt(document.getElementById('limitCom3rdParty').value);
  if(![maxBikes,maxInventory,maxExchange,maxAccessories,maxFinanceSchemes,maxChalans,maxImportant,maxAliases,maxEvents,maxFinCats,maxAreas].every(v=>Number.isInteger(v) && v>0)){
    toast('Enter a valid whole number greater than 0 for each limit.','err');
    return false;
  }
  if(![com1stParty,com3rdParty].every(v=>Number.isInteger(v) && v>=0)){
    toast('Enter a valid commission amount (0 or more) for each type.','err');
    return false;
  }
  const invCount = await getAccurateTotalInventoryCount(true);
  const exCombinedCount = await getAccurateCombinedExchangeCount(true);
  const checks = [[maxBikes, allMasterBikes.length, 'models'], [maxInventory, invCount, 'inventory units'], [maxExchange, exCombinedCount, 'exchange stock units (Mela + Showroom combined)'], [maxAccessories, accessories.length, 'accessories'], [maxFinanceSchemes, financeSchemes.length, 'finance schemes'], [maxChalans, chalanData.length, 'chalan records'], [maxImportant, importantData.length, 'important info entries'], [maxAliases, modelAliasesData.length, 'model aliases'], [maxEvents, events.length, 'events'], [maxFinCats, financeCategories.length, 'finance categories'], [maxAreas, stockAreas.length, 'storage areas']];
  for(const [limit, used, label] of checks){
    if(limit < used){ toast(`Can't set the ${label} limit below the ${used} already on file.`,'err'); return false; }
  }
  try{
    await setDoc(doc(db,'settings','limits'), { maxBikes, maxTotalInventory:maxInventory, maxExchangeStock:maxExchange, maxAccessories, maxFinanceSchemes, maxChalans, maxImportantInfo:maxImportant, maxModelAliases:maxAliases, maxEvents, maxFinanceCategories:maxFinCats, maxStockAreas:maxAreas, commission1stParty:com1stParty, commission3rdParty:com3rdParty }, { merge:true });
    logActivity('Record Limits Changed', 'settings', { model: `Models:${maxBikes} Inv:${maxInventory} Exchange:${maxExchange} Acc:${maxAccessories} Fin:${maxFinanceSchemes} Chalan:${maxChalans} Info:${maxImportant} Alias:${maxAliases} Events:${maxEvents} FinCats:${maxFinCats} Areas:${maxAreas}` });
    if(!opts.silent) toast('Record limits updated.');
    if(!opts.keepOpen) closeSystemLimitsModal();
    return true;
  }catch(e){ toast('Error: '+friendlyError(e),'err'); return false; }
};

window.openDocUpgradeModal = ()=>{
  document.getElementById('docUpgradeModal').classList.remove('hidden');
  document.getElementById('docUpgradeModal').classList.add('flex');
};

window.closeDocUpgradeModal = ()=>{
  document.getElementById('docUpgradeModal').classList.add('hidden');
  document.getElementById('docUpgradeModal').classList.remove('flex');
};

window.attemptFakeSubscribe = async ()=>{
  const contentEl = document.getElementById('docUpgradeContent');
  contentEl.innerHTML = `<div class="text-center py-4"><i class="fas fa-circle-notch animate-spin text-2xl text-slate-300"></i></div>`;
  await new Promise(r=>setTimeout(r, 1100));
  let masterInfo = null;
  try{
    const snap = await getDocs(query(collection(db,'profiles'), where('role','==','owner')));
    if(!snap.empty){ const m = snap.docs[0].data(); masterInfo = { name:m.name||'the Master ID', email:m.email||'', mobile:m.mobile||'' }; }
  }catch(e){ console.error('could not fetch master ID for contact card', e); }
  contentEl.innerHTML = `
    <div class="w-12 h-12 rounded-xl bg-red-50 border border-red-100 flex items-center justify-center mb-3"><i class="fas fa-wifi text-red-500 text-lg"></i></div>
    <div class="section-title text-2xl text-slate-900 mb-1.5">Not Connected to Server</div>
    <p class="text-xs text-slate-500 mb-4 leading-relaxed">Couldn't reach the payment server right now. Please contact the account owner directly to arrange an upgrade:</p>
    <div class="border border-slate-200 rounded-xl p-4 flex flex-col gap-1.5">
      <div class="font-bold text-slate-800 text-sm">${escapeHtml(masterInfo?.name || 'Master ID')}</div>
      ${masterInfo?.mobile ? `<div class="text-xs text-slate-500"><i class="fas fa-phone text-slate-300 mr-1.5"></i>${escapeHtml(masterInfo.mobile)}</div>` : ''}
      ${masterInfo && !masterInfo.mobile ? `<div class="text-xs text-slate-400">No phone number saved — please ask them directly.</div>` : ''}
      ${!masterInfo ? `<div class="text-xs text-slate-400">Contact info not set up in Team Members yet.</div>` : ''}
    </div>
    <button onclick="closeDocUpgradeModal()" class="w-full mt-4 py-2.5 border-2 border-slate-200 text-slate-600 text-sm font-bold rounded-lg hover:border-slate-300 transition-all">Close</button>
  `;
};
