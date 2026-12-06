/* ==========================================================================
   js/storage/file-storage.js
   Firebase Storage helpers + storage overview
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   FILE STORAGE — files live in Firebase Storage, Firestore keeps only a
   pointer (storageUrl + storagePath). Records created before this change
   still carry the whole file inline as `fileData`, so every read path
   below accepts either shape and nothing breaks mid-migration.
   ═══════════════════════════════════════════════════════════════════════ */

// A data URL's base64 payload is ~4 chars per 3 bytes; this returns the
// real byte count so storage totals reflect actual usage rather than the
// inflated length of the encoded text.
function dataUrlByteSize(dataUrl){
  const b64 = String(dataUrl||'').split(',')[1] || '';
  const padding = (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  return Math.max(0, Math.floor(b64.length * 3 / 4) - padding);
}

// Uploads a data URL and hands back the public download URL plus the
// storage path (kept so the object can be deleted later — without the
// path, deleting a Firestore record would silently orphan the file).
async function uploadFileToStorage(dataUrl, originalName, ext, onProgress){
  const safe = String(originalName||'file').replace(/[^\w.\-]+/g,'_').slice(-60);
  const path = `documents/${Date.now()}_${Math.random().toString(36).slice(2,8)}_${safe}`;
  const sRef = storageRef(storage, path);
  // Resumable upload gives real byte-by-byte progress (bytesTransferred /
  // totalBytes) — that's what feeds the "X KB of Y KB" upload bar. A plain
  // uploadString() would finish in one opaque step with no progress at all.
  const task = uploadBytesResumable(sRef, dataUrlToBlob(dataUrl), { contentType: dataUrlMime(dataUrl) });
  await new Promise((resolve, reject)=>{
    task.on('state_changed',
      snap => { if(onProgress) onProgress(snap.bytesTransferred, snap.totalBytes); },
      reject,
      resolve
    );
  });
  const url = await getDownloadURL(sRef);
  return { url, path };
}

// data: URL -> Blob, so the resumable uploader can stream real bytes and
// report progress (uploadString/data_url can't report progress).
function dataUrlToBlob(dataUrl){
  const [head, b64] = String(dataUrl).split(',');
  const mime = (head.match(/data:([^;]+)/)||[])[1] || 'application/octet-stream';
  const bin = atob(b64||'');
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for(let i=0;i<len;i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function dataUrlMime(dataUrl){
  return (String(dataUrl).match(/data:([^;]+)/)||[])[1] || 'application/octet-stream';
}

// Where to actually read a file from — new records point at Storage, old
// ones still have the bytes inline.
function docFileSrc(d){
  return d?.storageUrl || d?.fileData || '';
}

// Deleting a Firestore record must also remove the object it points at,
// or Storage fills up with files nothing references. Old inline records
// have no object to remove, and a missing object is not an error worth
// blocking a delete over.
async function deleteStorageObject(path){
  if(!path) return;
  try{ await deleteObject(storageRef(storage, path)); }
  catch(e){ console.warn('storage object delete skipped', path, e?.code || e); }
}

function getTotalStorageUsed(){
  return documents.reduce((sum,d)=>sum+(d.sizeBytes||0),0);
}

function formatBytes(bytes){
  if(!bytes) return '0 KB';
  if(bytes < 1024) return bytes+' B';
  const kb = bytes/1024;
  if(kb < 1024) return kb.toFixed(kb<10?2:1)+' KB';
  const mb = kb/1024;
  if(mb < 1024) return mb.toFixed(mb<10?2:1)+' MB';
  return (mb/1024).toFixed(2)+' GB';
}

async function updateStorageOverview(){
  const quotaCheck = document.getElementById('storageQuotaCards');
  if(!quotaCheck) return;
  const invCount = await getAccurateTotalInventoryCount();
  const exCount = await getAccurateExchangeCount();
  const exSrCount = await getAccurateExchangeSrCount();
  const used = getTotalStorageUsed();

  // Headline chips — the three things worth knowing before reading any of
  // the per-collection detail below.
  const usedPctOfCap = STORAGE_CAP_BYTES ? (used / STORAGE_CAP_BYTES) * 100 : 0;
  // Percentages are against the allowance actually set for this dealership
  // (STORAGE_CAP_BYTES), not Firebase's raw 1 GB — that allowance is the
  // number staff are working within, so it's the one worth a percentage.
  const freePct = Math.max(0, 100 - usedPctOfCap);
  const headUsed = document.getElementById('storageHeadlineUsed');
  if(headUsed) headUsed.innerHTML = `<i class="fas fa-database text-[10px]"></i> ${formatBytes(used)} of ${formatBytes(STORAGE_CAP_BYTES)} used · ${usedPctOfCap.toFixed(1)}%`;
  const headFree = document.getElementById('storageHeadlineFree');
  if(headFree){
    const cls = freePct <= 10 ? 'bg-red-50 text-red-600 border-red-100'
      : freePct <= 30 ? 'bg-amber-50 text-amber-600 border-amber-100'
      : 'bg-emerald-50 text-emerald-600 border-emerald-100';
    headFree.className = `inline-flex items-center gap-1.5 border rounded-full px-3 py-1.5 text-[11px] font-bold ${cls}`;
    headFree.innerHTML = `<i class="fas fa-battery-half text-[10px]"></i> ${freePct.toFixed(1)}% free · ${formatBytes(Math.max(0, STORAGE_CAP_BYTES - used))} left`;
  }
  const headFiles = document.getElementById('storageHeadlineFiles');
  if(headFiles) headFiles.innerHTML = `<i class="fas fa-file-lines text-[10px]"></i> ${documents.length} file${documents.length!==1?'s':''} stored`;
  const headStatus = document.getElementById('storageHeadlineStatus');
  if(headStatus){
    const near = usedPctOfCap >= 90 ? 'full' : usedPctOfCap >= 70 ? 'filling' : 'ok';
    const cfg = {
      ok:      { cls:'bg-emerald-50 text-emerald-600 border-emerald-100', icon:'fa-circle-check', text:'Plenty of room left' },
      filling: { cls:'bg-amber-50 text-amber-600 border-amber-100',       icon:'fa-triangle-exclamation', text:'Filling up — clear old files soon' },
      full:    { cls:'bg-red-50 text-red-600 border-red-100',             icon:'fa-circle-exclamation', text:'Almost full — clear space now' }
    }[near];
    headStatus.className = `inline-flex items-center gap-1.5 border rounded-full px-3 py-1.5 text-[11px] font-bold ${cfg.cls}`;
    headStatus.innerHTML = `<i class="fas ${cfg.icon} text-[10px]"></i> ${cfg.text}`;
  }

  // "At a Glance" — visible to every role, unlike the Master-only donut
  // below it, so the right column is never an empty gap for Staff. Same
  // numbers as the Document Vault quota card up top, just given room to
  // breathe with a ring + status line.
  {
    const near2 = usedPctOfCap >= 90 ? 'full' : usedPctOfCap >= 70 ? 'filling' : 'ok';
    const cfg2 = {
      ok:      { cls:'bg-emerald-50 text-emerald-600', color:'#059669', text:'Healthy — plenty of room left' },
      filling: { cls:'bg-amber-50 text-amber-600',     color:'#964734', text:'Filling up — clear old files soon' },
      full:    { cls:'bg-red-50 text-red-600',          color:'#EF4444', text:'Almost full — clear space now' }
    }[near2];
    const qRing = document.getElementById('storageQuickRing');
    if(qRing) qRing.style.background = `conic-gradient(${cfg2.color} ${Math.min(100,usedPctOfCap)*3.6}deg, #E2E8F0 ${Math.min(100,usedPctOfCap)*3.6}deg)`;
    const qPct = document.getElementById('storageQuickPct');
    if(qPct) qPct.textContent = `${usedPctOfCap < 1 ? usedPctOfCap.toFixed(1) : Math.round(usedPctOfCap)}%`;
    const qLabel = document.getElementById('storageQuickLabel');
    if(qLabel) qLabel.textContent = `${formatBytes(used)} / ${formatBytes(STORAGE_CAP_BYTES)}`;
    const qStatus = document.getElementById('storageQuickStatus');
    if(qStatus){ qStatus.className = `text-[11px] font-bold rounded-full px-3 py-1.5 inline-block mb-3 ${cfg2.cls}`; qStatus.textContent = cfg2.text; }
    const qFiles = document.getElementById('storageQuickFiles');
    if(qFiles) qFiles.textContent = `${documents.length} file${documents.length!==1?'s':''} stored · ${formatBytes(Math.max(0, STORAGE_CAP_BYTES - used))} free`;
  }

  const rows = [
    { icon:'fa-folder-open', color:'#723627', label:'Document Vault', usedBytes: used, maxBytes: STORAGE_CAP_BYTES, sec:'docs',
      sub: `${documents.length} file${documents.length!==1?'s':''} — ${formatBytes(used)} of ${formatBytes(STORAGE_CAP_BYTES)} allowed · ${Math.max(0, 100 - usedPctOfCap).toFixed(1)}% free` },
    { icon:'fa-tags', color:'#0FA4AF', label:'Master Price List (Models)', count: allMasterBikes.length, maxCount: MAX_BIKES, sec:'price',
      usedBytes: allMasterBikes.length*RECORD_SIZE_ESTIMATE.bike, maxBytes: MAX_BIKES*RECORD_SIZE_ESTIMATE.bike,
      sub: `${allMasterBikes.length} / ${MAX_BIKES} models — up to ${formatBytes(MAX_BIKES*RECORD_SIZE_ESTIMATE.bike)} at full capacity` },
    { icon:'fa-warehouse', color:'#059669', label:'All Inventory', count: invCount, maxCount: MAX_TOTAL_INVENTORY_UNITS, sec:'allinv',
      usedBytes: invCount*RECORD_SIZE_ESTIMATE.inventoryUnit, maxBytes: MAX_TOTAL_INVENTORY_UNITS*RECORD_SIZE_ESTIMATE.inventoryUnit,
      sub: `${invCount} / ${MAX_TOTAL_INVENTORY_UNITS} units — up to ${formatBytes(MAX_TOTAL_INVENTORY_UNITS*RECORD_SIZE_ESTIMATE.inventoryUnit)} at full capacity` },
    { icon:'fa-right-left', color:'#EA580C', label:'Exchange Stock (Mela + Showroom)', count: exCount+exSrCount, maxCount: MAX_EXCHANGE_STOCK, sec:'exchange',
      usedBytes: (exCount+exSrCount)*RECORD_SIZE_ESTIMATE.exchangeUnit, maxBytes: MAX_EXCHANGE_STOCK*RECORD_SIZE_ESTIMATE.exchangeUnit,
      sub: `${exCount+exSrCount} / ${MAX_EXCHANGE_STOCK} units (${exCount} Mela + ${exSrCount} Showroom) — up to ${formatBytes(MAX_EXCHANGE_STOCK*RECORD_SIZE_ESTIMATE.exchangeUnit)} at full capacity` },
    { icon:'fa-helmet-safety', color:'#7C3AED', label:'Accessories', count: accessories.length, maxCount: MAX_ACCESSORIES, sec:'acc',
      usedBytes: accessories.length*RECORD_SIZE_ESTIMATE.accessory, maxBytes: MAX_ACCESSORIES*RECORD_SIZE_ESTIMATE.accessory,
      sub: `${accessories.length} / ${MAX_ACCESSORIES} items — up to ${formatBytes(MAX_ACCESSORIES*RECORD_SIZE_ESTIMATE.accessory)} at full capacity` },
    { icon:'fa-percent', color:'#DB2777', label:'Finance Schemes', count: financeSchemes.length, maxCount: MAX_FINANCE_SCHEMES, sec:'fin',
      usedBytes: financeSchemes.length*RECORD_SIZE_ESTIMATE.financeScheme, maxBytes: MAX_FINANCE_SCHEMES*RECORD_SIZE_ESTIMATE.financeScheme,
      sub: `${financeSchemes.length} / ${MAX_FINANCE_SCHEMES} schemes — up to ${formatBytes(MAX_FINANCE_SCHEMES*RECORD_SIZE_ESTIMATE.financeScheme)} at full capacity` },
    { icon:'fa-file-invoice', color:'#0EA5E9', label:'Chalan Records', count: chalanData.length, maxCount: MAX_CHALANS, sec:'chalans',
      usedBytes: chalanData.length*RECORD_SIZE_ESTIMATE.chalan, maxBytes: MAX_CHALANS*RECORD_SIZE_ESTIMATE.chalan,
      sub: `${chalanData.length} / ${MAX_CHALANS} records — auto-clears after 1 year` },
    { icon:'fa-address-book', color:'#059669', label:'Important Info (Contacts/Links)', count: importantData.length, maxCount: MAX_IMPORTANT_INFO, sec:'important',
      usedBytes: importantData.length*RECORD_SIZE_ESTIMATE.chalan, maxBytes: MAX_IMPORTANT_INFO*RECORD_SIZE_ESTIMATE.chalan,
      sub: `${importantData.length} / ${MAX_IMPORTANT_INFO} entries` },
    { icon:'fa-code-compare', color:'#7C3AED', label:'Model Aliases', count: modelAliasesData.length, maxCount: MAX_MODEL_ALIASES, sec:'modelAliases',
      usedBytes: modelAliasesData.length*RECORD_SIZE_ESTIMATE.chalan, maxBytes: MAX_MODEL_ALIASES*RECORD_SIZE_ESTIMATE.chalan,
      sub: `${modelAliasesData.length} / ${MAX_MODEL_ALIASES} aliases` },
    { icon:'fa-calendar-days', color:'#DC2626', label:'Events', count: events.length, maxCount: MAX_EVENTS, sec:'events',
      usedBytes: events.length*RECORD_SIZE_ESTIMATE.event, maxBytes: MAX_EVENTS*RECORD_SIZE_ESTIMATE.event,
      sub: `${events.length} / ${MAX_EVENTS} events` },
    { icon:'fa-layer-group', color:'#0891B2', label:'Finance Categories', count: financeCategories.length, maxCount: MAX_FINANCE_CATEGORIES, sec:'fin',
      usedBytes: financeCategories.length*RECORD_SIZE_ESTIMATE.financeCategory, maxBytes: MAX_FINANCE_CATEGORIES*RECORD_SIZE_ESTIMATE.financeCategory,
      sub: `${financeCategories.length} / ${MAX_FINANCE_CATEGORIES} categories` },
    { icon:'fa-warehouse', color:'#65A30D', label:'Storage Areas', count: stockAreas.length, maxCount: MAX_STOCK_AREAS, sec:'stock',
      usedBytes: stockAreas.length*RECORD_SIZE_ESTIMATE.stockArea, maxBytes: MAX_STOCK_AREAS*RECORD_SIZE_ESTIMATE.stockArea,
      sub: `${stockAreas.length} / ${MAX_STOCK_AREAS} areas` }
  ];

  // Quota cards — the first four (the categories most likely to actually
  // fill up day-to-day) as colourful pastel cards; the rest as compact
  // folder tiles below. Same rows[] data either way, just two renderers.
  const QUOTA_BG = ['#DFF3F4','#FDF2F8','#F5F3FF','#FFF7ED'];
  const quotaEl = document.getElementById('storageQuotaCards');
  if(quotaEl){
    quotaEl.innerHTML = rows.slice(0,4).map((r,i)=>{
      const pct = r.maxCount ? Math.min(100, (r.count/r.maxCount)*100) : Math.min(100, (r.usedBytes/r.maxBytes)*100);
      const barColor = pct>=90 ? '#EF4444' : pct>=70 ? '#964734' : r.color;
      const countLabel = r.maxCount ? `${r.count} / ${r.maxCount}` : `${formatBytes(r.usedBytes)} / ${formatBytes(r.maxBytes)}`;
      return `<div class="quota-card" style="background:${QUOTA_BG[i%4]}">
        <div class="qc-icon"><i class="fas ${r.icon}" style="color:${r.color}"></i></div>
        <div class="qc-label">${escapeHtml(r.label.replace(/\s*\(.*\)$/,''))}</div>
        <div class="qc-count">${countLabel}</div>
        <div class="qc-bar-track"><div class="qc-bar-fill" style="width:${pct}%; background:${barColor}"></div></div>
        <div class="qc-view" onclick="window.switchSec('${r.sec}')">View <i class="fas fa-arrow-right text-[9px]"></i></div>
      </div>`;
    }).join('');
  }
  const folderEl = document.getElementById('storageFolderGrid');
  if(folderEl){
    folderEl.innerHTML = rows.slice(4).map(r=>{
      return `<div class="folder-tile" onclick="window.switchSec('${r.sec}')">
        <div class="ft-icon" style="background:${r.color}15"><i class="fas ${r.icon}" style="color:${r.color}"></i></div>
        <div class="min-w-0 flex-1">
          <div class="ft-label truncate">${escapeHtml(r.label)}</div>
          <div class="ft-count">${r.count}${r.maxCount ? ' / '+r.maxCount : ''} · ${formatBytes(r.usedBytes)}</div>
        </div>
      </div>`;
    }).join('');
  }

  const totalWrap = document.getElementById('totalStorageWrap');
  const totalLabel = document.getElementById('totalStorageLabel');
  const ring = document.getElementById('storageRing');
  const ringPct = document.getElementById('storageRingPct');
  if(totalWrap) totalWrap.classList.toggle('hidden', currentUserRole !== 'owner');
  // The Storage page reports on these collections, so make sure they're
  // actually loaded before it draws numbers from them.
  ensureSectionData('trash');
  ensureSectionData('stock');
  ensureSectionData('important');
  refreshMigrationCard();
  const restoreCard = document.getElementById('restoreBackupCard');
  if(restoreCard) restoreCard.classList.toggle('hidden', currentUserRole !== 'owner');
  // Downloading a backup is safe for any staff to do (it's read-only,
  // doesn't touch live data) — only *restoring* one back into Firestore
  // needs to be Master-only. Recondition ID is the one exception: a full
  // backup contains every collection, not just Recondition/Exchange
  // Stock, so it's outside what they're meant to have access to.
  const backupBtn = document.getElementById('fullBackupBtn');
  if(backupBtn){
    const canDownloadBackup = currentUserRole !== 'recondition';
    backupBtn.classList.toggle('hidden', !canDownloadBackup);
    backupBtn.classList.toggle('flex', canDownloadBackup);
  }
  if(totalLabel && ring && ringPct && currentUserRole === 'owner'){
    // Files and records sit in two SEPARATE Google free allowances now that
    // documents live in Cloud Storage: records count against Firestore's
    // 1 GiB, files against Cloud Storage's 5 GB. Adding them together (as
    // this did while files were stored inline) would report a single
    // number that matches neither limit. Any file still inline is counted
    // on the Firestore side, because that's genuinely where it still is.
    const inlineBytes = documents.filter(d=>d.fileData && !d.storageUrl).reduce((s,d)=>s+(d.sizeBytes||0),0);
    const cloudBytes = documents.filter(d=>d.storageUrl).reduce((s,d)=>s+(d.sizeBytes||0),0);
    const firestoreBytes = (allMasterBikes.length*RECORD_SIZE_ESTIMATE.bike)
      + (invCount*RECORD_SIZE_ESTIMATE.inventoryUnit)
      + ((exCount+exSrCount)*RECORD_SIZE_ESTIMATE.exchangeUnit)
      + (accessories.length*RECORD_SIZE_ESTIMATE.accessory)
      + (financeSchemes.length*RECORD_SIZE_ESTIMATE.financeScheme)
      + (chalanData.length*RECORD_SIZE_ESTIMATE.chalan)
      + (importantData.length*RECORD_SIZE_ESTIMATE.chalan)
      + (modelAliasesData.length*RECORD_SIZE_ESTIMATE.chalan)
      + inlineBytes
      + OTHER_COLLECTIONS_ESTIMATE;

    const FIRESTORE_FREE = 1024*1024*1024;      // 1 GiB Firestore no-cost tier
    const CLOUD_STORAGE_FREE = 5*1024*1024*1024; // 5 GB Cloud Storage no-cost tier

    // The ring tracks whichever allowance is closest to its limit — that's
    // the one that would actually start costing money first.
    const fsPct = (firestoreBytes/FIRESTORE_FREE)*100;
    const csPct = (cloudBytes/CLOUD_STORAGE_FREE)*100;
    const worst = fsPct >= csPct ? 'firestore' : 'cloud';
    const pct = Math.min(100, Math.max(fsPct, csPct));
    const ringColor = pct>=90 ? '#EF4444' : pct>=70 ? '#964734' : '#0FA4AF';
    ring.style.background = `conic-gradient(${ringColor} ${pct*3.6}deg, #E2E8F0 ${pct*3.6}deg)`;
    ringPct.textContent = `${pct < 1 ? pct.toFixed(1) : Math.round(pct)}%`;
    ringPct.className = 'text-xl font-extrabold ' + (pct>=90 ? 'text-red-500' : pct>=70 ? 'text-amber-500' : 'text-slate-800');
    totalLabel.innerHTML = worst === 'firestore'
      ? `~${formatBytes(firestoreBytes)} / ${formatBytes(FIRESTORE_FREE)} <span class="text-slate-400">database</span>`
      : `~${formatBytes(cloudBytes)} / ${formatBytes(CLOUD_STORAGE_FREE)} <span class="text-slate-400">file storage</span>`;

    const breakdown = document.getElementById('storageQuotaBreakdown');
    if(breakdown){
      breakdown.innerHTML = `
        <div class="flex items-center justify-between gap-3 py-1.5">
          <span class="text-[11px] font-bold text-slate-500 flex items-center gap-1.5"><span class="donut-legend-dot" style="background:#0FA4AF"></span>Database (records)</span>
          <span class="text-[11px] font-mono text-slate-500">${formatBytes(firestoreBytes)} / ${formatBytes(FIRESTORE_FREE)} · ${fsPct<1?fsPct.toFixed(2):fsPct.toFixed(1)}%</span>
        </div>
        <div class="flex items-center justify-between gap-3 py-1.5 border-t border-slate-100">
          <span class="text-[11px] font-bold text-slate-500 flex items-center gap-1.5"><span class="donut-legend-dot" style="background:#964734"></span>File storage (documents)</span>
          <span class="text-[11px] font-mono text-slate-500">${formatBytes(cloudBytes)} / ${formatBytes(CLOUD_STORAGE_FREE)} · ${csPct<1?csPct.toFixed(2):csPct.toFixed(1)}%</span>
        </div>`;
    }
  }
}
