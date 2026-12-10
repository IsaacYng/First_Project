/* ==========================================================================
   js/documents/documents-state.js
   Document vault state + loaders (documents, storage/finance/system settings)
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   DOCUMENT VAULT — KYC forms, allocation forms, Namsari letters, etc.
   Stored as base64 directly in Firestore (not Firebase Storage, which
   needs the paid Blaze plan). One combined page — the list, the storage
   ring, and the record-limits grid all live in the same #secDocs section,
   and every modal is a top-level sibling of <body> rather than nested
   inside the section, to keep the structure as simple as possible.
   ═══════════════════════════════════════════════════════════════════════ */
let documents = [];

let documentsReady = false;

let docsForceReadyTimer = null;

// Same false-empty-flash problem as the Dashboard: `documents` starts as []
// before the very first Firestore snapshot arrives, and switchSec renders
// the page immediately on navigation — without this flag that showed "No
// documents uploaded yet." for a moment even when the vault is full, every
// single time someone opens the page before the listener catches up.
function renderDocumentsSkeleton(){
  const wrap = document.getElementById('docsListWrap');
  if(!wrap) return;
  const stats = document.getElementById('docStatCards');
  if(stats) stats.innerHTML = Array(4).fill('<div class="dv-stat dv-skel"><span class="skel" style="height:46px;border-radius:14px"></span><span class="skel skel-line" style="width:55%;margin-top:14px"></span></div>').join('');
  wrap.className = 'dv-list';
  wrap.innerHTML = Array(4).fill(
    '<div class="doc-card-skel" style="border:1px solid var(--border-soft);border-radius:14px;padding:16px;">'+
      '<div class="flex items-center justify-between mb-3">'+
        '<span class="skel" style="width:40px;height:40px;border-radius:10px"></span>'+
        '<span class="skel" style="width:28px;height:28px;border-radius:8px"></span>'+
      '</div>'+
      '<div class="skel skel-line" style="width:80%;margin-bottom:8px"></div>'+
      '<div class="skel skel-line" style="width:50%"></div>'+
    '</div>'
  ).join('');
}

function startDocsForceReadyTimer(){
  if(docsForceReadyTimer) return;
  docsForceReadyTimer = setTimeout(()=>{
    docsForceReadyTimer = null;
    if(documentsReady) return;
    documentsReady = true;
    if(document.getElementById('secDocs')?.classList.contains('active')) renderDocumentsPage();
  }, 8000);
}

let docTypeFilter = 'all';

let docSearchTerm = '';

window.setDocSearch = (v)=>{
  docSearchTerm = v || '';
  const clr = document.getElementById('docSearchClear');
  if(clr) clr.classList.toggle('hidden', !docSearchTerm);
  renderDocumentsPage();
};

window.clearDocSearch = ()=>{
  docSearchTerm = '';
  const inp = document.getElementById('docSearchInput'); if(inp) inp.value = '';
  const clr = document.getElementById('docSearchClear'); if(clr) clr.classList.add('hidden');
  renderDocumentsPage();
};

let docEditingId = null;

let pendingDocFile = null;

const DOC_ALLOWED_EXT = ['pdf','doc','docx','xls','xlsx','jpg','jpeg','png','mp3','mp4'];

// Master-editable (see Storage settings gear next to Document Vault).
// Files now live in Firebase Storage rather than inline in Firestore, so
// the old ~900KB ceiling (Firestore's 1MB-per-document hard limit) no
// longer applies — 10MB matches the Storage security rule.
let DOC_MAX_FILE_SIZE = 10 * 1024 * 1024;

const DOC_TYPE_GROUPS = { pdf:['pdf'], photo:['jpg','jpeg','png'], word:['doc','docx'], excel:['xls','xlsx'], audio:['mp3','wav','m4a','ogg'] };

const DOC_FILE_ICONS = { pdf:{icon:'fa-file-pdf',color:'#DC2626',label:'PDF'}, doc:{icon:'fa-file-word',color:'#2563EB',label:'DOC'}, docx:{icon:'fa-file-word',color:'#2563EB',label:'DOC'}, xls:{icon:'fa-file-excel',color:'#059669',label:'XLS'}, xlsx:{icon:'fa-file-excel',color:'#059669',label:'XLS'}, jpg:{icon:'fa-file-image',color:'#723627',label:'IMG'}, jpeg:{icon:'fa-file-image',color:'#723627',label:'IMG'}, png:{icon:'fa-file-image',color:'#723627',label:'IMG'}, mp3:{icon:'fa-file-audio',color:'#7C3AED',label:'MP3'}, mp4:{icon:'fa-file-video',color:'#DB2777',label:'MP4'}, webp:{icon:'fa-file-image',color:'#723627',label:'IMG'}, gif:{icon:'fa-file-image',color:'#723627',label:'GIF'}, heic:{icon:'fa-file-image',color:'#723627',label:'IMG'}, csv:{icon:'fa-file-csv',color:'#059669',label:'CSV'}, txt:{icon:'fa-file-lines',color:'#64748B',label:'TXT'}, zip:{icon:'fa-file-zipper',color:'#B45309',label:'ZIP'} };

// Files live in Firebase Storage now, which on the Blaze plan is billed by
// usage rather than capped at Firestore's 1 GiB. This is therefore a
// self-imposed budget ceiling, not a technical limit — it exists so a
// runaway upload can't quietly run up a bill. Configurable by a Master ID
// from the gear icon.
let STORAGE_CAP_BYTES = 5 * 1024 * 1024 * 1024;

const BYTE_UNITS = { KB:1024, MB:1024**2, GB:1024**3, TB:1024**4 };

const RECORD_SIZE_ESTIMATE = { bike: 500, inventoryUnit: 1200, accessory: 100, financeScheme: 300, chalan: 500, event: 800, financeCategory: 100, stockArea: 80 };

const OTHER_COLLECTIONS_ESTIMATE = 5 * 1024 * 1024; // rough allowance for activity log / trash / events / team photos

function loadDocuments(){
  if(documentsUnsub) documentsUnsub();
  documentsUnsub = onSnapshot(collection(db,"documents"), snap=>{
    documents = snap.docs.map(d=>({id:d.id,...d.data()}));
    documentsReady = true;
    renderDocumentsPage();
    updateStorageOverview();
    maybePromptStorageMigration();
  }, err=>console.error('documents listener failed', err));
}

function loadStorageSettings(){  onSnapshot(doc(db,'settings','storage'), snap=>{
    if(snap.exists()){
      const d = snap.data();
      if(d.capBytes) STORAGE_CAP_BYTES = d.capBytes;
      if(d.maxFileSizeBytes) DOC_MAX_FILE_SIZE = d.maxFileSizeBytes;
    }
    updateStorageOverview();
    const gearBtn = document.getElementById('docStorageSettingsBtn');
    if(gearBtn){ const show = currentUserRole === 'owner'; gearBtn.classList.toggle('hidden', !show); gearBtn.classList.toggle('flex', show); }
  }, err=>console.error('storage settings listener failed', err));
}

function loadFinanceSettings(){
  // Service charge (percent of loan). Defaults to 1% ON even before any doc
  // exists, per the current Bajaj rule. Master can change % or switch off.
  onSnapshot(doc(db,'settings','finance'), snap=>{
    if(snap.exists()){
      const d = snap.data();
      window.serviceChargeCfg = {
        percent: (d.scPercent!==undefined && d.scPercent!==null) ? (parseFloat(d.scPercent)||0) : 1,
        on: d.scOn!==undefined ? !!d.scOn : true
      };
    } else {
      window.serviceChargeCfg = { percent: 1, on: true };
    }
    if(typeof syncServiceChargeUI==='function') syncServiceChargeUI();
    if(typeof recalcAll==='function') recalcAll();
  }, err=>console.error('finance settings listener failed', err));
}

function loadSystemLimits(){
  onSnapshot(doc(db,'settings','limits'), snap=>{
    if(snap.exists()){
      const d = snap.data();
      if(d.maxBikes) MAX_BIKES = d.maxBikes;
      if(d.maxTotalInventory) MAX_TOTAL_INVENTORY_UNITS = d.maxTotalInventory;
      if(d.maxEvents) MAX_EVENTS = d.maxEvents;
      if(d.maxFinanceCategories) MAX_FINANCE_CATEGORIES = d.maxFinanceCategories;
      if(d.maxStockAreas) MAX_STOCK_AREAS = d.maxStockAreas;
      if(d.maxAccessories) MAX_ACCESSORIES = d.maxAccessories;
      if(d.maxFinanceSchemes) MAX_FINANCE_SCHEMES = d.maxFinanceSchemes;
      if(d.maxChalans) MAX_CHALANS = d.maxChalans;
      if(d.maxImportantInfo) MAX_IMPORTANT_INFO = d.maxImportantInfo;
      if(d.maxModelAliases) MAX_MODEL_ALIASES = d.maxModelAliases;
      if(d.commission1stParty !== undefined) COMMISSION_1ST_PARTY = d.commission1stParty;
      if(d.commission3rdParty !== undefined) COMMISSION_3RD_PARTY = d.commission3rdParty;
    }
    updateStorageOverview();
  }, err=>console.error('system limits listener failed', err));
}
