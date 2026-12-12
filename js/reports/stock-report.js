/* ==========================================================================
   js/reports/stock-report.js
   Stock Report — dashboard, A4 preview, Excel + JPG export
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   STOCK REPORT — replaces the manual Excel daily-stock workflow.
   Fetches the FULL inventory collection (unpaginated, unlike the Live
   Inventory table which is capped) so counts are always accurate, groups
   it by model → colour, renders a dashboard view, and can generate a
   printable A4-landscape report using the same paper pattern as sheet.html.
   ═══════════════════════════════════════════════════════════════════════ */
let stockReportGrouped = null;

let stockReportTotalUnits = 0;

let stockReportSoldUnits = 0;

let stockReportAllUnits = [];

// Both Inventory's "Stock Report" and HH Inventory's "HH Stock Report"
// share the same preview overlay/JPG-download plumbing below — this just
// tracks which one is currently loaded so the title and downloaded
// filename match whichever report was actually opened.
let currentReportKind = 'inventory';

window.loadStockReportData = loadStockReportData;

async function loadStockReportData(forceRefresh){
  if(stockReportGrouped && !forceRefresh) { renderStockDashboard(); return; }
  const listEl = document.getElementById('stockModelList');
  listEl.innerHTML = `<div class="py-12 text-center text-slate-400"><i class="fas fa-circle-notch animate-spin text-amber-400 text-xl block mb-2"></i>Loading stock…</div>`;
  try{
    const snap = await getDocs(collection(db,"inventory"));
    const all = snap.docs.map(d=>({id:d.id,...d.data()}));
    stockReportAllUnits = all;
    // Only units still "in stock" show up here. hhFlag overrides the plain
    // Available/Sold status when set: HH Hide always excludes a unit (it's
    // really gone, just not reported to HH yet); HH Sales always includes a
    // unit (still physically ours, even though HH has been told it's sold).
    const available = all.filter(s => {
      if(s.hhFlag==='Hide') return false;
      if(s.hhFlag==='Sales') return true;
      return (s.status||'Available') !== 'Sold';
    });
    const byModel = {};
    available.forEach(s=>{
      // Resolve to the Master Price List's canonical spelling so entries that
      // differ only by spacing/casing (e.g. "PULSAR 220 F ABS FI BSVI" vs
      // "Pulsar 220 F ABS FI BS VI") group together as one model, not two.
      const m = findMasterBikeByName(s.model)?.name || s.model || 'Unassigned';
      const c = (s.color||'Unspecified').trim() || 'Unspecified';
      byModel[m] = byModel[m] || { total:0, colours:{}, chassisByColour:{} };
      byModel[m].total++;
      byModel[m].colours[c] = (byModel[m].colours[c]||0) + 1;
      byModel[m].chassisByColour[c] = byModel[m].chassisByColour[c] || [];
      const chassisTail = (s.chassis||'').toString().trim().slice(-5);
      if(chassisTail) byModel[m].chassisByColour[c].push(chassisTail);
    });
    stockReportGrouped = byModel;
    stockReportTotalUnits = available.length;
    stockReportSoldUnits = all.length - available.length;
    renderStockDashboard();
  }catch(err){
    console.error('stock report load failed', err);
    listEl.innerHTML = `<div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load stock data — check your connection.</p>
      <button onclick="loadStockReportData(true)" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div>`;
    toast('Stock report load failed: '+err.message,'err');
  }
}

function renderStockDashboard(){
  const byModel = stockReportGrouped || {};
  const models = Object.keys(byModel);
  const allColours = new Set();
  models.forEach(m=>Object.keys(byModel[m].colours).forEach(c=>allColours.add(c)));

  document.getElementById('stkTotalUnits').textContent = stockReportTotalUnits;
  // Booked units are part of In Stock (still physically here) but not
  // 'Available' — showing both makes the report reconcile with the
  // Inventory page's own Available pill instead of silently disagreeing.
  const stkBookedCount = stockReportAllUnits.filter(s=>s.status==='Booked' && s.hhFlag!=='Hide').length;
  document.getElementById('stkBooked').textContent = stkBookedCount;
  document.getElementById('stkAvailable').textContent = Math.max(0, stockReportTotalUnits - stkBookedCount);
  document.getElementById('stkModels').textContent = models.length;
  document.getElementById('stkColours').textContent = allColours.size;
  document.getElementById('stkSold').textContent = stockReportSoldUnits;
  document.getElementById('stkDate').textContent = new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});

  let bikeTotal = 0, scooterTotal = 0;
  models.forEach(m=>{
    const cat = getModelCategory(m);
    if(cat==='Scooter') scooterTotal += byModel[m].total; else bikeTotal += byModel[m].total;
  });
  document.getElementById('stkCatBike').textContent = bikeTotal;
  document.getElementById('stkCatScooter').textContent = scooterTotal;

  renderAreaStockTable();

  const listEl = document.getElementById('stockModelList');
  if(!models.length){
    listEl.innerHTML = `<div class="py-12 text-center text-slate-400"><i class="fas fa-boxes-stacked text-3xl opacity-25 block mb-2"></i><p class="text-sm">No inventory yet.</p></div>`;
    return;
  }
  const sorted = models.sort((a,b)=>byModel[b].total-byModel[a].total);
  listEl.innerHTML = sorted.map(m=>{
    const info = byModel[m];
    const chips = Object.entries(info.colours).sort((a,b)=>b[1]-a[1])
      .map(([c,n])=>`<span class="colour-chip"><span class="dot" style="background:${colourHex(c)}"></span>${c} <span class="text-slate-400 font-mono">×${n}</span></span>`)
      .join('');
    return `<div class="model-row">
      <div class="font-bold text-slate-800 text-sm w-44 flex-shrink-0 truncate">${m}</div>
      <div class="flex flex-wrap gap-1.5 flex-1">${chips}</div>
      <div class="badge badge-blue flex-shrink-0">${info.total} unit${info.total!==1?'s':''}</div>
    </div>`;
  }).join('');
}

function getModelCategory(model){
  // Was a brittle exact string match (allMasterBikes.find(x=>x.name===model)),
  // so any inventory unit whose typed model name didn't match the Price
  // List's canonical name to the letter — different spacing, an alias not
  // yet applied, a stray space — silently fell back to the 'Bike' default
  // with no visible error. That's exactly how Chetak (a Scooter) units
  // ended up counted under "Bike", with the Scooter tile showing 0 despite
  // Chetak clearly appearing in the Stock By Model list right below it.
  // Same three-tier resolution the rest of the app already uses for this
  // exact problem: exact match, then alias-resolved, then normalized fuzzy.
  if(!model) return 'Bike';
  let b = allMasterBikes.find(x=>x.name===model);
  if(!b){
    const resolved = resolveModelName(model);
    if(resolved!==model) b = allMasterBikes.find(x=>x.name===resolved);
  }
  if(!b){
    const norm = normModelName(model);
    b = allMasterBikes.find(x=>normModelName(x.name)===norm);
  }
  return b ? (b.category||'Bike') : 'Bike';
}

function buildStockReportPage(){
  const byModel = stockReportGrouped || {};
  const models = Object.keys(byModel).sort((a,b)=>byModel[b].total-byModel[a].total);
  const today = new Date().toLocaleDateString('en-GB',{weekday:'long',day:'2-digit',month:'long',year:'numeric'});
  const workshopArea = findWorkshopArea();
  let sn = 0, bikeTotal = 0, scooterTotal = 0;
  const areaTotals = {};    // areaName -> running total (workshop = computed leftover)
  const areaGridRows = [];  // one row per model+colour, same shape as the on-screen editable grid
  stockAreas.forEach(a=>{ areaTotals[a.name]=0; });

  const rows = models.map(m=>{
    const info = byModel[m];
    const cat = getModelCategory(m);
    if(cat==='Scooter') scooterTotal += info.total; else bikeTotal += info.total;
    // Each colour gets its own row — easier to read at a glance than a combined string.
    return Object.entries(info.colours).sort((a,b)=>b[1]-a[1]).map(([c,available])=>{
      sn++;
      // Per-unit area counts: count in-stock units of this model+colour in
      // each area directly from their own `area` field — this is the fix, so
      // selling from one area only reduces that area (no manual entry).
      const perArea = stockAreas.map(a=>{
        const qtyHere = invData.filter(s =>
          (s.model||'')===m && (s.color||'')===c &&
          (s.status||'Available')!=='Sold' && s.hhFlag!=='Hide' &&
          (s.area||'Workshop')===a.name
        ).length;
        areaTotals[a.name] += qtyHere;
        return qtyHere;
      });
      areaGridRows.push({ model:m, color:c, perArea, total:available });
      const chassisTails = (info.chassisByColour && info.chassisByColour[c]) || [];
      const chassisLine = chassisTails.length
        ? `<div style="font-size:11px;color:#475569;font-weight:700;margin-top:3px;letter-spacing:.02em">Chassis: ${chassisTails.join(', ')}</div>`
        : '';
      return `<tr><td>${sn}</td><td>${m} <span style="font-weight:700;color:#0FA4AF">— ${c}</span>${chassisLine}</td><td>${cat}</td><td>${c}</td><td style="font-weight:800;text-align:center">${available}</td></tr>`;
    }).join('');
  }).join('');

  const AREA_PALETTE = [
    {bg:'#DFF3F4',fg:'#0FA4AF'}, {bg:'#F3E3DE',fg:'#0FA4AF'}, {bg:'#EAF7F0',fg:'#137A4B'},
    {bg:'#F3EAFB',fg:'#7C3AED'}, {bg:'#FDEDED',fg:'#C6382E'}, {bg:'#F1F2F5',fg:'#4B5262'}
  ];
  const areaChips = stockAreas.length
    ? stockAreas.map((a,i)=>{ const p=AREA_PALETTE[i%AREA_PALETTE.length]; return `<div class="jrp-cat-chip" style="background:${p.bg};color:${p.fg}">${escapeHtml(a.name)}: ${areaTotals[a.name]||0}</div>`; }).join('')
    : '';

  // Area-wise grid — same Model / Colour / [Area columns] / Total shape as the
  // live editable table in-app, so the report matches what staff already see.
  const areaGridSection = stockAreas.length ? `
    <div class="jrp-area-title">Area-Wise Distribution (By Colour)</div>
    <div class="jrp-cat-summary">${areaChips}</div>
    <table class="jrp-table jrp-area-grid">
      <thead><tr>
        <th style="text-align:left">Model</th>
        <th style="width:18%;text-align:left">Colour</th>
        ${stockAreas.map(a=>`<th style="width:${Math.floor(40/stockAreas.length)}%">${escapeHtml(a.name)}</th>`).join('')}
        <th style="width:10%">Total</th>
      </tr></thead>
      <tbody>
        ${areaGridRows.map(r=>`<tr>
          <td class="left">${escapeHtml(r.model)}</td>
          <td class="left">${escapeHtml(r.color)}</td>
          ${r.perArea.map(v=>`<td style="font-weight:${v>0?'800':'400'};color:${v>0?'#000':'#B8BEC9'}">${v}</td>`).join('')}
          <td style="font-weight:800;background:#F1F5F9">${r.total}</td>
        </tr>`).join('')}
        <tr class="grand-total">
          <td colspan="2">AREA TOTALS</td>
          ${stockAreas.map(a=>`<td>${areaTotals[a.name]||0}</td>`).join('')}
          <td>${stockReportTotalUnits}</td>
        </tr>
      </tbody>
    </table>` : '';

  // Simple area-only summary — just each area's running total, no model or
  // colour breakdown, for a quick glance without wading through every row.
  const areaSummarySection = stockAreas.length ? `
    <table class="jrp-table" style="max-width:420px">
      <thead><tr><th style="text-align:left">Area</th><th style="width:30%;text-align:center">Total Units</th></tr></thead>
      <tbody>
        ${stockAreas.map((a,i)=>{ const p=AREA_PALETTE[i%AREA_PALETTE.length]; return `<tr><td class="left" style="font-weight:700"><span class="colour-chip"><span class="dot" style="background:${p.fg}"></span>${escapeHtml(a.name)}</span></td><td style="text-align:center;font-weight:800">${areaTotals[a.name]||0}</td></tr>`; }).join('')}
        <tr class="grand-total"><td>GRAND TOTAL</td><td style="text-align:center">${stockReportTotalUnits}</td></tr>
      </tbody>
    </table>` : '<div class="py-12 text-center text-slate-400">No stock areas set up yet.</div>';

  // Extra sections: full detail (model, colour, chassis, reg no) for every
  // unit that's Booked, Sold, or carries an HH flag — so the report is a
  // complete daily picture, not just what's counted as "in stock".
  function buildDetailSection(title, list, chipBg, chipFg){
    if(!list.length) return '';
    const bodyRows = list.map((s,i)=>`<tr>
      <td>${i+1}</td>
      <td class="left">${escapeHtml(findMasterBikeByName(s.model)?.name || s.model || '—')}</td>
      <td class="left">${escapeHtml(s.color||'—')}</td>
      <td class="left">${escapeHtml(String(normalizeMakeYear(s.makeYear)||'—'))}</td>
      <td class="left" style="font-family:'JetBrains Mono',monospace;font-size:10.5px">${escapeHtml(s.chassis||'—')}</td>
      <td class="left">${escapeHtml(s.regNo||'—')}</td>
      <td class="left">${escapeHtml(s.customerName||'—')}</td>
    </tr>`).join('');
    return `
      <div class="jrp-area-title" style="border-top-color:${chipBg}">${title} <span class="jrp-cat-chip" style="background:${chipBg};color:${chipFg};margin-left:8px">${list.length} unit${list.length!==1?'s':''}</span></div>
      <table class="jrp-table">
        <thead><tr><th style="width:5%">S.N</th><th>Model</th><th style="width:15%">Colour</th><th style="width:9%">Make Year</th><th style="width:17%">Chassis No</th><th style="width:15%">Reg. No</th><th style="width:18%">Customer</th></tr></thead>
        <tbody>${bodyRows}</tbody>
      </table>`;
  }
  const bookedList = stockReportAllUnits.filter(s=>s.status==='Booked');
  const hhSalesList = stockReportAllUnits.filter(s=>s.hhFlag==='Sales');
  const hhHideList = stockReportAllUnits.filter(s=>s.hhFlag==='Hide');
  const detailSections = [
    buildDetailSection('Booked Units', bookedList, '#F3E3DE', '#0FA4AF'),
    buildDetailSection('HH Sales (Reported, Still In Our Stock)', hhSalesList, '#DFF3F4', '#0FA4AF'),
    buildDetailSection('HH Hide (Sold, Held Back From HH Report)', hhHideList, '#F1F2F5', '#4B5262'),
  ].join('');

  const head = `
    <div class="jrp-head">
      <div class="brand">SAMRIDDHI AND BROTHERS</div>
      <div class="sub">Bajaj Authorized Dealer · Phidim, Nepal — Daily Stock Report</div>
    </div>
    <div class="jrp-cat-summary">
      <div class="jrp-cat-chip">Bike: ${bikeTotal}</div>
      <div class="jrp-cat-chip">Scooter: ${scooterTotal}</div>
      <div class="jrp-cat-chip" style="background:#F3E3DE;color:#0FA4AF">Total Available: ${stockReportTotalUnits}</div>
    </div>`;
  const footer = `<div class="jrp-footer">Generated: ${today}</div>`;

  // Three independently downloadable tabs. Only one is visible (display)
  // at a time — switchStockReportTab() toggles which, and
  // downloadStockReportJPG() only captures the currently-visible one, so
  // each can be shared or saved on its own instead of one giant combined image.
  return `
    <div id="spvTab_colour" class="spv-tab-panel">
      ${head}
      <table class="jrp-table">
        <thead><tr><th style="width:6%">S.N</th><th>Model</th><th style="width:14%">Category</th><th style="width:20%">Colour</th><th style="width:10%;text-align:center">Qty</th></tr></thead>
        <tbody>
          ${rows}
          <tr class="grand-total"><td colspan="4">GRAND TOTAL (IN STOCK)</td><td style="text-align:center">${stockReportTotalUnits}</td></tr>
        </tbody>
      </table>
      ${detailSections}
      ${footer}
    </div>
    <div id="spvTab_area" class="spv-tab-panel" style="display:none">
      ${head}
      ${areaGridSection}
      ${footer}
    </div>
    <div id="spvTab_areaSummary" class="spv-tab-panel" style="display:none">
      ${head}
      ${areaSummarySection}
      ${footer}
    </div>`;
}

// Switches which of the 3 report tabs is visible, and updates the tab
// button highlighting. downloadStockReportJPG() always targets whichever
// panel is currently visible.
window.switchStockReportTab = function(tab){
  document.querySelectorAll('#spvTabs .spv-tab').forEach(b=>b.classList.toggle('active', b.dataset.tab===tab));
  document.querySelectorAll('.spv-tab-panel').forEach(p=>{ p.style.display = (p.id === 'spvTab_'+tab) ? '' : 'none'; });
};

window.openStockPreview = async function(){
  currentReportKind = 'inventory';
  await loadStockReportData(true); // always fresh — never show a stale/cached report
  if(!Object.keys(stockReportGrouped||{}).length){ toast('No available inventory to report yet.','warn'); return; }
  document.getElementById('spvTitle').textContent = 'Daily Stock Report Preview';
  document.getElementById('spvSubtitle').textContent = stockReportTotalUnits+' available units across '+Object.keys(stockReportGrouped).length+' models';
  document.getElementById('spvPage').innerHTML = `<div class="jpg-report-paper">${buildStockReportPage()}</div>`;
  const tabsBar = document.getElementById('spvTabs'); if(tabsBar) tabsBar.style.display = '';
  const excelBtn = document.getElementById('spvExcelBtn'); if(excelBtn) excelBtn.style.display = '';
  window.switchStockReportTab('colour');
  document.getElementById('stockPreviewOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
};

window.closeStockPreview = function(){
  document.getElementById('stockPreviewOverlay').classList.remove('open');
  document.body.style.overflow = '';
};

window.exportStockReportExcel = function(){
  if(typeof XLSX==='undefined'){ toast('Excel library not loaded — try refreshing the page.','err'); return; }
  const wb = XLSX.utils.book_new();
  const today = new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});

  if(currentReportKind==='hh'){
    // HH's report isn't split into tabs (yet) — export what's on it as one sheet.
    const byModel = hhStockReportGrouped || {};
    const aoa = [['Model','Colour','Chassis','Qty']];
    Object.keys(byModel).forEach(m=>{
      const info = byModel[m];
      Object.entries(info.colours||{}).forEach(([c,qty])=>{
        const chassisList = (info.chassisByColour && info.chassisByColour[c]) || [];
        aoa.push([m, c, chassisList.join(', '), qty]);
      });
    });
    aoa.push(['','','Total',hhStockReportTotalUnits]);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'HH Stock');
    XLSX.writeFile(wb, `HH-Stock-Report-${today}.xlsx`);
    return;
  }

  // --- Sheet 1: By Colour ---
  const byModel = stockReportGrouped || {};
  const colourAoa = [['S.N','Model','Category','Colour','Chassis','Qty']];
  let sn = 0;
  Object.keys(byModel).sort((a,b)=>byModel[b].total-byModel[a].total).forEach(m=>{
    const info = byModel[m];
    const cat = getModelCategory(m);
    Object.entries(info.colours).sort((a,b)=>b[1]-a[1]).forEach(([c,qty])=>{
      sn++;
      const chassisList = (info.chassisByColour && info.chassisByColour[c]) || [];
      colourAoa.push([sn, m, cat, c, chassisList.join(', '), qty]);
    });
  });
  colourAoa.push(['','','','','Total',stockReportTotalUnits]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(colourAoa), 'By Colour');

  // --- Sheet 2: By Area + Colour, and Sheet 3: Area Summary (shared computation) ---
  const areaTotals = {};
  stockAreas.forEach(a=>{ areaTotals[a.name]=0; });
  const areaAoa = [['Model','Colour', ...stockAreas.map(a=>a.name), 'Total']];
  Object.keys(byModel).sort((a,b)=>byModel[b].total-byModel[a].total).forEach(m=>{
    const info = byModel[m];
    Object.entries(info.colours).sort((a,b)=>b[1]-a[1]).forEach(([c,available])=>{
      const perArea = stockAreas.map(a=>{
        const qtyHere = invData.filter(s =>
          (s.model||'')===m && (s.color||'')===c &&
          (s.status||'Available')!=='Sold' && s.hhFlag!=='Hide' &&
          (s.area||'Workshop')===a.name
        ).length;
        areaTotals[a.name] += qtyHere;
        return qtyHere;
      });
      areaAoa.push([m, c, ...perArea, available]);
    });
  });
  areaAoa.push(['AREA TOTALS','', ...stockAreas.map(a=>areaTotals[a.name]||0), stockReportTotalUnits]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(areaAoa), 'By Area + Colour');

  const summaryAoa = [['Area','Total Units'], ...stockAreas.map(a=>[a.name, areaTotals[a.name]||0]), ['GRAND TOTAL', stockReportTotalUnits]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryAoa), 'Area Summary');

  XLSX.writeFile(wb, `Stock-Report-${today}.xlsx`);
};

window.downloadStockReportJPG = async function(){
  const target = document.querySelector('#spvPage .jpg-report-paper');
  if(!target){ toast('Report not ready yet.','err'); return; }
  if(typeof html2canvas !== 'function'){ toast('Image library is still loading — try again in a moment.','warn'); return; }
  const btn = document.getElementById('spvDownloadBtn');
  const origHtml = btn.innerHTML;
  btn.innerHTML = '<i class="fas fa-circle-notch fa-spin"></i> Generating…';
  btn.disabled = true;

  // Let the browser actually paint the "Generating…" state before the heavy
  // work starts — html2canvas blocks the main thread, and without this the
  // page looked completely frozen (no spinner, no response) on phones.
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  await new Promise(r=>setTimeout(r, 40));

  // html2canvas clones the ENTIRE document by default — for this app that
  // means every hidden section and every inventory/chalan table row too,
  // which is what froze the tab on mobile. Skip everything that isn't the
  // report itself, one of its ancestors (needed for layout/styles), or
  // <head> (stylesheets).
  const keep = new Set();
  for(let n=target; n; n=n.parentElement) keep.add(n);
  const ignoreEverythingElse = (el)=>{
    if(target.contains(el) || keep.has(el)) return false;
    if(el.tagName==='HEAD' || (el.closest && el.closest('head'))) return false;
    return true;
  };

  // Cap the canvas by device: a phone can't comfortably hold a 2x render of a
  // tall report, so scale down until it fits a sane pixel budget (never below
  // 1x, never above the old 2x). Mobile's budget was cut further (6M -> 3.5M)
  // — html2canvas blocks the main thread for the entire render, so a smaller
  // canvas is directly less time spent looking frozen on a weaker phone.
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.matchMedia('(max-width: 900px)').matches;
  const w = target.scrollWidth || target.offsetWidth || 900, h = target.scrollHeight || 1200;
  const maxPixels = isMobile ? 3500000 : 16000000;
  const pickScale = ()=> Math.max(1, Math.min(2, Math.sqrt(maxPixels/(w*h))));

  const render = (scale)=> html2canvas(target, {
    scale, backgroundColor:'#ffffff', useCORS:true, logging:false,
    imageTimeout:0, removeContainer:true, scrollX:0, scrollY:0,
    ignoreElements: ignoreEverythingElse
  });

  // A genuinely stuck render (very old/weak device, huge report) used to
  // leave the tab looking permanently frozen with no way out but force-
  // closing the app. This races the render against a timeout so there's
  // always a recoverable error instead of an indefinite hang.
  const withTimeout = (promise, ms, label)=> Promise.race([
    promise,
    new Promise((_,reject)=>setTimeout(()=>reject(new Error(label+' timed out')), ms))
  ]);

  // toBlob encodes off the critical path and avoids building a multi-MB
  // base64 string in memory the way toDataURL did.
  const canvasToBlob = (canvas)=> new Promise((resolve,reject)=>{
    if(canvas.toBlob){
      canvas.toBlob(b=> b ? resolve(b) : reject(new Error('Could not encode the image')), 'image/jpeg', 0.92);
    }else{
      try{
        const bin = atob(canvas.toDataURL('image/jpeg',0.92).split(',')[1]);
        const arr = new Uint8Array(bin.length);
        for(let i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
        resolve(new Blob([arr],{type:'image/jpeg'}));
      }catch(e){ reject(e); }
    }
  });

  try{
    let canvas;
    try{
      canvas = await withTimeout(render(pickScale()), 20000, 'Report render');
    }catch(firstErr){
      // Out of memory / canvas too large / timed out on the first try — one
      // more attempt at plain 1x before giving up.
      console.warn('JPG export failed at first scale, retrying at 1x', firstErr);
      canvas = await withTimeout(render(1), 20000, 'Report render');
    }
    const blob = await canvasToBlob(canvas);
    // Release the big bitmap right away — phones hold onto it otherwise.
    canvas.width = 0; canvas.height = 0;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const namePrefix = currentReportKind==='hh' ? 'HH-Stock-Report-' : 'Stock-Report-';
    link.download = namePrefix+new Date().toISOString().slice(0,10)+'.jpg';
    link.href = url;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 30000);
    toast((currentReportKind==='hh' ? 'HH stock' : 'Stock')+' report downloaded as JPG!');
  }catch(e){
    console.error('JPG export failed', e);
    toast('Could not generate image: '+friendlyError(e),'err');
  }finally{
    btn.innerHTML = origHtml;
    btn.disabled = false;
  }
};
