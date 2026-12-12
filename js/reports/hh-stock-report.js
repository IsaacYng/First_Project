/* ==========================================================================
   js/reports/hh-stock-report.js
   HH Stock Report
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   HH STOCK REPORT — the same daily-report idea as Inventory's Stock
   Report, adapted for HH Inventory (mela/outdoor stock): same Model x
   Colour breakdown and printable JPG, but "Area-Wise Stock" (a hand-typed
   physical-location grid that doesn't apply to mela stock) is replaced
   with "Event-Wise Stock", grouped automatically from each unit's own
   Mela/Event field — and an Owner (Dealer/HH/Other) breakdown is added,
   since that's specific to this collection.
   ═══════════════════════════════════════════════════════════════════════ */
let hhStockReportGrouped = null;

let hhStockReportTotalUnits = 0;

let hhStockReportSoldUnits = 0;

let hhStockReportAllUnits = [];

window.loadHHStockReportData = loadHHStockReportData;

async function loadHHStockReportData(forceRefresh){
  if(hhStockReportGrouped && !forceRefresh) { renderHHStockDashboard(); return; }
  const listEl = document.getElementById('hhStockModelList');
  if(listEl) listEl.innerHTML = `<div class="py-12 text-center text-slate-400"><i class="fas fa-circle-notch animate-spin text-amber-400 text-xl block mb-2"></i>Loading stock…</div>`;
  try{
    const snap = await getDocs(collection(db,"hh_inventory"));
    const all = snap.docs.map(d=>({id:d.id,...d.data()}));
    hhStockReportAllUnits = all;
    // Same "available" rule as Inventory's own report — HH Hide always
    // excludes (really gone), HH Sales always includes (still physically
    // ours), otherwise anything not Sold counts.
    const available = all.filter(s => {
      if(s.hhFlag==='Hide') return false;
      if(s.hhFlag==='Sales') return true;
      return (s.status||'Available') !== 'Sold';
    });
    const byModel = {};
    available.forEach(s=>{
      const m = findMasterBikeByName(s.model)?.name || s.model || 'Unassigned';
      const c = (s.color||'Unspecified').trim() || 'Unspecified';
      byModel[m] = byModel[m] || { total:0, colours:{}, chassisByColour:{} };
      byModel[m].total++;
      byModel[m].colours[c] = (byModel[m].colours[c]||0) + 1;
      byModel[m].chassisByColour[c] = byModel[m].chassisByColour[c] || [];
      const chassisTail = (s.chassis||'').toString().trim().slice(-5);
      if(chassisTail) byModel[m].chassisByColour[c].push(chassisTail);
    });
    hhStockReportGrouped = byModel;
    hhStockReportTotalUnits = available.length;
    hhStockReportSoldUnits = all.length - available.length;
    renderHHStockDashboard();
  }catch(err){
    console.error('HH stock report load failed', err);
    if(listEl) listEl.innerHTML = `<div class="py-12 text-center text-slate-400">
      <i class="fas fa-triangle-exclamation text-3xl text-red-300 block mb-2"></i>
      <p class="text-sm mb-3">Couldn't load stock data — check your connection.</p>
      <button onclick="loadHHStockReportData(true)" class="cta-secondary !py-2 !px-4 !text-xs">Retry</button>
    </div>`;
    toast('HH stock report load failed: '+err.message,'err');
  }
}

function hhReportAvailableUnits(){
  return hhStockReportAllUnits.filter(s => {
    if(s.hhFlag==='Hide') return false;
    if(s.hhFlag==='Sales') return true;
    return (s.status||'Available') !== 'Sold';
  });
}

function renderHHStockDashboard(){
  const byModel = hhStockReportGrouped || {};
  const models = Object.keys(byModel);
  const allColours = new Set();
  models.forEach(m=>Object.keys(byModel[m].colours).forEach(c=>allColours.add(c)));

  document.getElementById('hhstkTotalUnits').textContent = hhStockReportTotalUnits;
  const hhstkBookedCount = hhStockReportAllUnits.filter(s=>s.status==='Booked' && s.hhFlag!=='Hide').length;
  document.getElementById('hhstkBooked').textContent = hhstkBookedCount;
  document.getElementById('hhstkAvailable').textContent = Math.max(0, hhStockReportTotalUnits - hhstkBookedCount);
  document.getElementById('hhstkModels').textContent = models.length;
  document.getElementById('hhstkColours').textContent = allColours.size;
  document.getElementById('hhstkSold').textContent = hhStockReportSoldUnits;
  document.getElementById('hhstkDate').textContent = new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});

  let bikeTotal = 0, scooterTotal = 0;
  models.forEach(m=>{
    const cat = getModelCategory(m);
    if(cat==='Scooter') scooterTotal += byModel[m].total; else bikeTotal += byModel[m].total;
  });
  document.getElementById('hhstkCatBike').textContent = bikeTotal;
  document.getElementById('hhstkCatScooter').textContent = scooterTotal;

  const avail = hhReportAvailableUnits();
  const ownerCounts = { dealer:0, hh:0, other:0 };
  avail.forEach(s=>{
    const o = s.owner==='hh' ? 'hh' : (s.owner==='other' ? 'other' : 'dealer');
    ownerCounts[o]++;
  });
  document.getElementById('hhstkOwnerDealer').textContent = ownerCounts.dealer;
  document.getElementById('hhstkOwnerHH').textContent = ownerCounts.hh;
  document.getElementById('hhstkOwnerOther').textContent = ownerCounts.other;

  renderHHEventStockTable();

  const listEl = document.getElementById('hhStockModelList');
  if(!models.length){
    listEl.innerHTML = `<div class="py-12 text-center text-slate-400"><i class="fas fa-boxes-stacked text-3xl opacity-25 block mb-2"></i><p class="text-sm">No HH inventory yet.</p></div>`;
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

// Event-Wise Stock — a read-only table, auto-grouped from eventName,
// unlike Inventory's hand-edited Area-Wise grid. No manual entry, no
// separate "areas" collection needed — the source data already has this.
function renderHHEventStockTable(){
  const body = document.getElementById('hhEventStockBody');
  if(!body) return;
  const avail = hhReportAvailableUnits();
  const byEvent = {};
  avail.forEach(s=>{
    const ev = (s.eventName||'').trim() || 'No Event Set';
    byEvent[ev] = byEvent[ev] || { total:0, models:{} };
    byEvent[ev].total++;
    byEvent[ev].models[s.model||'Unassigned'] = (byEvent[ev].models[s.model||'Unassigned']||0)+1;
  });
  const events = Object.keys(byEvent).sort((a,b)=>byEvent[b].total-byEvent[a].total);
  if(!events.length){
    body.innerHTML = `<div class="py-12 text-center text-slate-400"><i class="fas fa-calendar-days text-3xl opacity-25 block mb-2"></i><p class="text-sm">No HH inventory yet.</p></div>`;
    return;
  }
  body.innerHTML = `<div class="overflow-x-auto"><table class="w-full border-collapse responsive-table">
    <thead><tr class="bg-slate-50">
      <th class="px-4 py-3 text-left text-[11px] font-extrabold text-slate-400 uppercase tracking-wider border-b border-slate-200">Event / Mela</th>
      <th class="px-4 py-3 text-left text-[11px] font-extrabold text-slate-400 uppercase tracking-wider border-b border-slate-200">Models</th>
      <th class="px-4 py-3 text-left text-[11px] font-extrabold text-slate-400 uppercase tracking-wider border-b border-slate-200">Units</th>
    </tr></thead>
    <tbody>
      ${events.map(ev=>{
        const info = byEvent[ev];
        const modelChips = Object.entries(info.models).sort((a,b)=>b[1]-a[1])
          .map(([m,n])=>`<span class="badge badge-neutral">${escapeHtml(m)} ×${n}</span>`).join(' ');
        return `<tr class="border-b border-slate-100">
          <td class="px-4 py-3 font-bold text-slate-800 text-sm" data-th="Event">${escapeHtml(ev)}</td>
          <td class="px-4 py-3" data-th="Models"><div class="flex flex-wrap gap-1">${modelChips}</div></td>
          <td class="px-4 py-3" data-th="Units"><span class="badge badge-blue">${info.total} unit${info.total!==1?'s':''}</span></td>
        </tr>`;
      }).join('')}
      <tr class="bg-slate-50 font-bold">
        <td class="px-4 py-3" colspan="2">TOTAL</td>
        <td class="px-4 py-3">${hhStockReportTotalUnits}</td>
      </tr>
    </tbody>
  </table></div>`;
}

function buildHHStockReportPage(){
  const byModel = hhStockReportGrouped || {};
  const models = Object.keys(byModel).sort((a,b)=>byModel[b].total-byModel[a].total);
  const today = new Date().toLocaleDateString('en-GB',{weekday:'long',day:'2-digit',month:'long',year:'numeric'});
  let sn = 0, bikeTotal = 0, scooterTotal = 0;

  const rows = models.map(m=>{
    const info = byModel[m];
    const cat = getModelCategory(m);
    if(cat==='Scooter') scooterTotal += info.total; else bikeTotal += info.total;
    return Object.entries(info.colours).sort((a,b)=>b[1]-a[1]).map(([c,available])=>{
      sn++;
      const chassisTails = (info.chassisByColour && info.chassisByColour[c]) || [];
      const chassisLine = chassisTails.length
        ? `<div style="font-size:11px;color:#475569;font-weight:700;margin-top:3px;letter-spacing:.02em">Chassis: ${chassisTails.join(', ')}</div>`
        : '';
      return `<tr><td>${sn}</td><td>${m} <span style="font-weight:700;color:#0FA4AF">— ${c}</span>${chassisLine}</td><td>${cat}</td><td>${c}</td><td style="font-weight:800;text-align:center">${available}</td></tr>`;
    }).join('');
  }).join('');

  // Event-wise section — same shape as Inventory's Area-Wise grid in the
  // printed report, just sourced from eventName instead of a manual entry.
  const avail = hhReportAvailableUnits();
  const byEvent = {};
  avail.forEach(s=>{
    const ev = (s.eventName||'').trim() || 'No Event Set';
    byEvent[ev] = (byEvent[ev]||0) + 1;
  });
  const eventKeys = Object.keys(byEvent).sort((a,b)=>byEvent[b]-byEvent[a]);
  const EVENT_PALETTE = [
    {bg:'#DFF3F4',fg:'#0FA4AF'}, {bg:'#F3E3DE',fg:'#0FA4AF'}, {bg:'#EAF7F0',fg:'#137A4B'},
    {bg:'#F3EAFB',fg:'#7C3AED'}, {bg:'#FDEDED',fg:'#C6382E'}, {bg:'#F1F2F5',fg:'#4B5262'}
  ];
  const eventChips = eventKeys.map((ev,i)=>{ const p=EVENT_PALETTE[i%EVENT_PALETTE.length]; return `<div class="jrp-cat-chip" style="background:${p.bg};color:${p.fg}">${escapeHtml(ev)}: ${byEvent[ev]}</div>`; }).join('');
  const eventSection = eventKeys.length ? `
    <div class="jrp-area-title">Event-Wise Distribution</div>
    <div class="jrp-cat-summary">${eventChips}</div>` : '';

  // Owner breakdown chip row
  const ownerCounts = { dealer:0, hh:0, other:0 };
  avail.forEach(s=>{ const o = s.owner==='hh'?'hh':(s.owner==='other'?'other':'dealer'); ownerCounts[o]++; });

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
  const bookedList = hhStockReportAllUnits.filter(s=>s.status==='Booked');
  const hhSalesList = hhStockReportAllUnits.filter(s=>s.hhFlag==='Sales');
  const hhHideList = hhStockReportAllUnits.filter(s=>s.hhFlag==='Hide');
  const detailSections = [
    buildDetailSection('Booked Units', bookedList, '#F3E3DE', '#0FA4AF'),
    buildDetailSection('HH Sales (Reported, Still In Our Stock)', hhSalesList, '#DFF3F4', '#0FA4AF'),
    buildDetailSection('HH Hide (Sold, Held Back From HH Report)', hhHideList, '#F1F2F5', '#4B5262'),
  ].join('');

  return `
    <div class="jrp-head">
      <div class="brand">SAMRIDDHI AND BROTHERS</div>
      <div class="sub">Bajaj Authorized Dealer · Phidim, Nepal — HH (Mela/Outdoor) Stock Report</div>
    </div>
    <div class="jrp-cat-summary">
      <div class="jrp-cat-chip">Bike: ${bikeTotal}</div>
      <div class="jrp-cat-chip">Scooter: ${scooterTotal}</div>
      <div class="jrp-cat-chip" style="background:#F3E3DE;color:#0FA4AF">Total Available: ${hhStockReportTotalUnits}</div>
      <div class="jrp-cat-chip" style="background:#DFF3F4;color:#0FA4AF">Dealer: ${ownerCounts.dealer}</div>
      <div class="jrp-cat-chip" style="background:#F3EAFB;color:#7C3AED">HH: ${ownerCounts.hh}</div>
      <div class="jrp-cat-chip" style="background:#F1F2F5;color:#4B5262">Other: ${ownerCounts.other}</div>
    </div>
    <table class="jrp-table">
      <thead><tr><th style="width:6%">S.N</th><th>Model</th><th style="width:14%">Category</th><th style="width:20%">Colour</th><th style="width:10%;text-align:center">Qty</th></tr></thead>
      <tbody>
        ${rows}
        <tr class="grand-total"><td colspan="4">GRAND TOTAL (IN STOCK)</td><td style="text-align:center">${hhStockReportTotalUnits}</td></tr>
      </tbody>
    </table>
    ${eventSection}
    ${detailSections}
    <div class="jrp-footer">Generated: ${today}</div>`;
}

window.openHHStockPreview = async function(){
  currentReportKind = 'hh';
  await loadHHStockReportData(true);
  if(!Object.keys(hhStockReportGrouped||{}).length){ toast('No available HH inventory to report yet.','warn'); return; }
  document.getElementById('spvTitle').textContent = 'HH Stock Report Preview';
  document.getElementById('spvSubtitle').textContent = hhStockReportTotalUnits+' available units across '+Object.keys(hhStockReportGrouped).length+' models';
  document.getElementById('spvPage').innerHTML = `<div class="jpg-report-paper">${buildHHStockReportPage()}</div>`;
  const tabsBar = document.getElementById('spvTabs'); if(tabsBar) tabsBar.style.display = 'none';
  document.getElementById('stockPreviewOverlay').classList.add('open');
  document.body.style.overflow = 'hidden';
};
