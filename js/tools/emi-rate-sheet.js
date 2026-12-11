/* ==========================================================================
   js/tools/emi-rate-sheet.js
   EMI Rate Sheet tool (self-contained IIFE)
   Bajaj DOS — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ═══════════════════════════════════════════════════════════════════════
   EMI RATE SHEET — the former standalone page, now a native section.
   Wrapped in an IIFE inside this module: its declarations stay private,
   and it inherits the panel's existing Firestore connection. Only the
   handlers its own markup calls are published to window.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
  const onSheetReady = fn => (document.readyState === 'loading')
    ? document.addEventListener('DOMContentLoaded', fn)
    : fn();

/* Intro overlay is hidden unconditionally on this page (see #sheetLoader
   CSS) — no need to wait out the old 2.3s animation timer before marking
   the page ready. */
onSheetReady(() => {
  document.body.classList.add('site-loaded');
});

/* ══════════ Hamburger ══════════ */
/* Old top-nav hamburger removed — the sidebar shell owns navigation now. */

/* ══════════ Bike catalogue — loaded live from Firebase only. No hardcoded fallback:
   if the connection fails, the sheet stays blank rather than showing stale prices. ══════════ */
let BIKES=[];
let financeCategories=[]; // {id,name,accessoryNames:[...]} — managed from admin's Model Categories

/* ══════════ Multi-model print selection ══════════
   Sheet Tool has its own separate module scope from the admin panel's
   Inventory pages, so it needs its own light inventory listener rather
   than reaching into another page's data — this is intentionally minimal:
   just enough to know which model NAMES currently have an available unit,
   nothing else about the inventory gets touched or rendered here. */
let sheetInStockModels = new Set();
let selectedPrintModels = new Set(); // empty = "no filter yet" (falls back to all)
let selectedPrintTenures = new Set(); // empty = "no filter yet" (falls back to all tenures of the current DP)
let _sheetStockSubbed = false;
onAuthStateChanged(auth, u=>{
  // inventory/hh_inventory require a login to read, so only subscribe once
  // the user is signed in — subscribing at page load hit the rules and failed.
  if(!u || _sheetStockSubbed) return;
  _sheetStockSubbed = true;
  onSnapshot(collection(db,"inventory"), snap=>{
    updateSheetStockModels(snap.docs.map(d=>d.data()), 'inventory');
  });
  onSnapshot(collection(db,"hh_inventory"), snap=>{
    updateSheetStockModels(snap.docs.map(d=>d.data()), 'hh_inventory');
  });
});
let _sheetInvSnapshots = { inventory:[], hh_inventory:[] };
function updateSheetStockModels(docs, source){
  _sheetInvSnapshots[source] = docs;
  const all = [..._sheetInvSnapshots.inventory, ..._sheetInvSnapshots.hh_inventory];
  // Same alias mismatch problem as DP Allocation's chassis search — an
  // inventory unit's model name is typed by hand and won't always match
  // the Master Price List string exactly, so resolve it the same way.
  sheetInStockModels = new Set(
    all.filter(d=>d.status!=='Sold' && d.model)
       .map(d=> (typeof resolveModelName==='function') ? resolveModelName(d.model) : d.model)
  );
  if(typeof renderModelPrintSelector==='function') renderModelPrintSelector();
}

/* ══════════ Finance schemes (admin-controlled: Down Payment % / Interest Rate / Tenure)
   Mirrors the same finance_schemes collection & lookup logic used in finance.html,
   so both pages always agree with what's set in the DOS. ══════════ */
let financeSchemes=[];

function buildFinanceSchemeMap(){
  // This map drives the DP%/Tenure PICKER only — it unions tenures across every
  // category at the same Down Payment % so a valid Bike tenure (e.g. 60mo) is
  // never hidden from the dropdown just because a Scooter scheme shares that DP%.
  // The interest-rate badge shown for a DP% still reflects whichever scheme was
  // saved most recently at that DP% (categories can carry different rates —
  // each row below is priced with ITS OWN category's rate, not this badge).
  const sorted=[...financeSchemes].sort((a,b)=>{
    const ta=a.createdAt?.toMillis?a.createdAt.toMillis():0;
    const tb=b.createdAt?.toMillis?b.createdAt.toMillis():0;
    return ta-tb;
  });
  const map=new Map();
  sorted.forEach(f=>{
    const dp=Number(f.downPay);
    if(!Number.isFinite(dp)) return;
    const tenures=Array.isArray(f.tenures)?f.tenures.map(Number).filter(t=>t>0):[];
    const existing=map.get(dp);
    if(existing){
      existing.tenures=[...new Set([...existing.tenures,...tenures])].sort((a,b)=>a-b);
      existing.rate=Number(f.rate)||existing.rate;
    }else{
      map.set(dp,{ rate:Number(f.rate)||0, tenures:[...new Set(tenures)].sort((a,b)=>a-b) });
    }
  });
  return map;
}

function buildFinanceSchemeMapByCategory(){
  // Per-category map (Bike / Scooter / ...) — this is what actually prices each
  // row, so a Scooter scheme never borrows a Bike's rate or tenure list (or
  // vice-versa) even when both share the same Down Payment %.
  const sorted=[...financeSchemes].sort((a,b)=>{
    const ta=a.createdAt?.toMillis?a.createdAt.toMillis():0;
    const tb=b.createdAt?.toMillis?b.createdAt.toMillis():0;
    return ta-tb;
  });
  const byCat={};
  sorted.forEach(f=>{
    const dp=Number(f.downPay);
    if(!Number.isFinite(dp)) return;
    const cat=f.category||'Bike';
    if(!byCat[cat]) byCat[cat]=new Map();
    const tenures=Array.isArray(f.tenures)?f.tenures.map(Number).filter(t=>t>0):[];
    byCat[cat].set(dp,{ rate:Number(f.rate)||0, tenures:[...new Set(tenures)].sort((a,b)=>a-b) });
  });
  return byCat;
}

function financeEntryFor(category,dp){
  const byCat=buildFinanceSchemeMapByCategory();
  const map=byCat[category]||byCat['Bike'];
  const dpNum=Number(dp);
  if(!map||!map.size) return {rate:0,tenures:[]};
  if(map.has(dpNum)) return map.get(dpNum);
  const dps=[...map.keys()].sort((a,b)=>a-b);
  let nearest=dps.filter(d=>d<=dpNum).pop();
  if(nearest===undefined) nearest=dps[0];
  return map.get(nearest);
}

function rateForDp(dp){
  const map=buildFinanceSchemeMap();
  const dpNum=Number(dp);
  if(map.has(dpNum)) return map.get(dpNum).rate;
  if(map.size){
    const dps=[...map.keys()].sort((a,b)=>a-b);
    let nearest=dps.filter(d=>d<=dpNum).pop();
    if(nearest===undefined) nearest=dps[0];
    return map.get(nearest).rate;
  }
  return 0; // no schemes configured yet in DOS
}

function renderTenureOptionsForDp(dp,mapOverride){
  const map=mapOverride||buildFinanceSchemeMap();
  const tenureSelect=document.getElementById('tenure');
  if(!tenureSelect) return;
  const scheme=map.get(Number(dp));
  const tenures=(scheme&&scheme.tenures.length)?scheme.tenures:[12];
  const prevTenure=Number(tenureSelect.value)||null;
  tenureSelect.innerHTML=tenures.map(t=>`<option value="${t}">${t} Months</option>`).join('');
  // default to 60 months when this scheme offers it, otherwise the longest tenure
  const targetTenure=tenures.includes(prevTenure)?prevTenure:(tenures.includes(60)?60:Math.max(...tenures));
  tenureSelect.value=String(targetTenure);
  buildCustomSelect('tenure');
}

function currentSchemeTenures(dp){
  const scheme=buildFinanceSchemeMap().get(Number(dp));
  return (scheme&&scheme.tenures.length)?scheme.tenures:[12];
}

function renderFinanceSchemeUI(){
  const map=buildFinanceSchemeMap();
  const dpValues=[...map.keys()].sort((a,b)=>a-b);
  const dpSelect=document.getElementById('dpPercent');
  if(!dpSelect||!dpValues.length) return; // no schemes yet in Firestore — keep "Loading…" state

  const prevSelectedDp=Number(dpSelect.value)||null;
  dpSelect.innerHTML=dpValues.map(dp=>`<option value="${dp}">${dp}%</option>`).join('');
  const targetDp=dpValues.includes(prevSelectedDp)?prevSelectedDp:(dpValues.includes(50)?50:dpValues[0]);
  dpSelect.value=String(targetDp);
  buildCustomSelect('dpPercent');

  renderTenureOptionsForDp(targetDp,map);
  recalcAll();
}

/* ══════════ Indoor / Outdoor mode ══════════
   Indoor  = current default sheet: Insurance + Accessories + Namsari, unchanged.
   Outdoor = matches the printed office sheet format: Insurance + Finance Insurance
             columns, no Accessories column/amount at all. */
let sheetMode='indoor';

function setMode(mode){
  sheetMode=mode;
  document.getElementById('modeIndoorBtn').classList.toggle('active',mode==='indoor');
  document.getElementById('modeOutdoorBtn').classList.toggle('active',mode==='outdoor');
  document.getElementById('modeIndoorBtn').setAttribute('aria-selected',mode==='indoor');
  document.getElementById('modeOutdoorBtn').setAttribute('aria-selected',mode==='outdoor');
  document.getElementById('accessoriesCard').style.display=mode==='indoor'?'block':'none';
  document.getElementById('outdoorHint').style.display=mode==='outdoor'?'block':'none';
  document.getElementById('sumAccPill').style.display=mode==='indoor'?'flex':'none';
  document.getElementById('sumMode').textContent=mode==='indoor'?'Indoor':'Outdoor';
  recalcAll();
}
document.getElementById('modeIndoorBtn').addEventListener('click',()=>setMode('indoor'));
document.getElementById('modeOutdoorBtn').addEventListener('click',()=>setMode('outdoor'));

/* ══════════ Custom dropdowns ══════════ */
const CUSTOM_SELECT_IDS=['dpPercent','tenure'];
function buildCustomSelect(selectId){
  const real=document.getElementById(selectId);
  const panel=document.getElementById(selectId+'Panel');
  if(!real||!panel) return;
  panel.innerHTML='';
  Array.from(real.options).forEach((opt,i)=>{
    const item=document.createElement('div');
    item.className='cst-option'+(opt.selected?' selected':'');
    item.setAttribute('role','option'); item.dataset.index=i;
    item.innerHTML=`<span class="cst-dot"></span><span>${escapeHtml(opt.text)}</span>`;
    item.addEventListener('click',()=>{
      real.selectedIndex=i;
      real.dispatchEvent(new Event('input',{bubbles:true}));
      syncCustomSelectUI(selectId); closeCustomSelect(selectId);
    });
    panel.appendChild(item);
  });
  syncCustomSelectUI(selectId);
}
function syncCustomSelectUI(selectId){
  const real=document.getElementById(selectId);
  const triggerText=document.getElementById(selectId+'TriggerText');
  const panel=document.getElementById(selectId+'Panel');
  if(!real||!triggerText) return;
  const opt=real.options[real.selectedIndex];
  triggerText.textContent=opt?opt.text:'Select';
  panel?.querySelectorAll('.cst-option').forEach(el=>el.classList.toggle('selected',Number(el.dataset.index)===real.selectedIndex));
}
function openCustomSelect(id){
  document.getElementById(id+'Panel')?.classList.add('open');
  document.getElementById(id+'Trigger')?.classList.add('open');
  document.getElementById(id+'Trigger')?.setAttribute('aria-expanded','true');
  document.getElementById(id+'Wrap')?.closest('.calc-card')?.classList.add('dropdown-open');
}
function closeCustomSelect(id){
  document.getElementById(id+'Panel')?.classList.remove('open');
  document.getElementById(id+'Trigger')?.classList.remove('open');
  document.getElementById(id+'Trigger')?.setAttribute('aria-expanded','false');
  document.getElementById(id+'Wrap')?.closest('.calc-card')?.classList.remove('dropdown-open');
}
function closeAllCustomSelects(except){CUSTOM_SELECT_IDS.forEach(id=>{if(id!==except) closeCustomSelect(id);});}
CUSTOM_SELECT_IDS.forEach(id=>{
  document.getElementById(id+'Trigger')?.addEventListener('click',e=>{
    e.stopPropagation();
    const panel=document.getElementById(id+'Panel');
    const wasOpen=panel?.classList.contains('open');
    closeAllCustomSelects();
    if(!wasOpen) openCustomSelect(id);
  });
});
document.addEventListener('click',e=>{
  CUSTOM_SELECT_IDS.forEach(id=>{const wrap=document.getElementById(id+'Wrap'); if(wrap&&!wrap.contains(e.target)) closeCustomSelect(id);});
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeAllCustomSelects();closePreview();}});

/* ══════════ Accessories: custom add/remove rows (Indoor only) ══════════ */
let customAccessories=[]; // {id,name,amount}
let customAccSeq=0;
function addCustomAccessory(name,amount){
  const id='ca'+(++customAccSeq);
  customAccessories.push({id,name:name||'',amount:amount||0});
  renderCustomAccessories();
  recalcAll();
}
function removeCustomAccessory(id){
  customAccessories=customAccessories.filter(a=>a.id!==id);
  renderCustomAccessories();
  recalcAll();
}
function renderCustomAccessories(){
  const box=document.getElementById('customAccList');
  box.innerHTML='';
  customAccessories.forEach(item=>{
    const row=document.createElement('div');
    row.className='acc-row-custom';
    row.innerHTML=`
      <input class="name" type="text" placeholder="Item name" value="${escAttrSheet(item.name)}">
      <input class="amt" type="number" placeholder="0" value="${item.amount}">
      <button class="acc-remove" title="Remove"><i class="fa-solid fa-xmark"></i></button>`;
    row.querySelector('.name').addEventListener('input',e=>{item.name=e.target.value;});
    row.querySelector('.amt').addEventListener('input',e=>{item.amount=parseFloat(e.target.value)||0;recalcAll();});
    row.querySelector('.acc-remove').addEventListener('click',()=>removeCustomAccessory(item.id));
    box.appendChild(row);
  });
}
function normalizeAccName(s){ return (s||'').toLowerCase().replace(/[^a-z]/g,''); }
function categoryAllowsAccessory(bike, accessoryName){
  const cat = financeCategories.find(c => c.name === (bike?.category || 'Bike'));
  if(!cat) return true; // category doesn't exist at all — harmless fallback
  if(!Array.isArray(cat.accessoryNames) || !cat.accessoryNames.length) return true; // nothing configured for this category = show all accessories
  const target = normalizeAccName(accessoryName);
  // Normalized match — the Accessories Inventory item may be saved as
  // "Legguard" (one word) while this code refers to it as "Leg Guard".
  return cat.accessoryNames.some(n => normalizeAccName(n) === target);
}
let accessoriesCatalog=[]; // [{name, price}] excluding Namsari — from Firestore "accessories" collection, admin-managed
function slugifyAccName(s){ return (s||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/(^-|-$)/g,'') || 'item'; }
function escAttrSheet(s){ return (s||'').toString().replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/'/g,'&#39;'); }
// These fields are global (one price per accessory, shared across every row
// in the table) — which rows actually ADD that price is decided per-bike in
// accessoriesTotal() below via each row's own category.
function renderAccessoryFields(){
  const grid=document.getElementById('accDynamicGrid');
  if(!grid) return;
  grid.innerHTML = accessoriesCatalog.map(item=>{
    const id='acc_'+slugifyAccName(item.name);
    return `<div class="acc-field"><label><i class="fa-solid fa-circle-dot"></i> ${escAttrSheet(item.name)}</label><input type="number" id="${id}" data-acc-name="${escAttrSheet(item.name)}" value="${item.price}" inputmode="numeric"></div>`;
  }).join('') || `<div style="font-size:12px;color:var(--ink4)">No accessories in the catalog yet.</div>`;
}
function accessoriesTotal(bike){
  // Every accessory configured for this bike's category (admin's Model
  // Categories → Accessories checklist) applies to every bike in that
  // category — no per-bike exceptions.
  const base=Array.from(document.querySelectorAll('#accDynamicGrid input[data-acc-name]')).reduce((sum,el)=>{
    const name=el.dataset.accName;
    if(!categoryAllowsAccessory(bike,name)) return sum;
    return sum+(parseFloat(el.value)||0);
  },0) + (parseFloat(document.getElementById('accOthers')?.value)||0);
  const custom=customAccessories.reduce((s,a)=>s+(parseFloat(a.amount)||0),0);
  return base+custom;
}

/* ══════════ Core row calculation (mirrors finance.html EMI/rounding logic) ══════════
   mode='indoor'  -> insurance-like cost = bike.insurance + accessories total
   mode='outdoor' -> insurance-like cost = this bike's own financeInsurance ONLY
                     (displayed as the "Insurance" column; raw Insurance is not shown
                     or added here — avoids double counting) */
// ── Service Charge (percentage of loan amount) ───────────────────────
// Bajaj rule: a flat percent of the loan amount, the same for every bike.
// Master can change the percent or switch it off from HFL Finance; synced
// to all devices via settings/finance. When the percent is 0 the column
// hides and totals are unchanged.
// Deliberately window.X (not let/const): Sheet Tool and Finance Tool live in
// two separate sibling IIFEs, and Finance Tool's syncAllToA4() reads this
// directly (serviceChargeCfg.percent) with no function-call indirection —
// a block-scoped `let` here made it invisible outside this IIFE. This whole
// app runs inside <script type="module">, which is always strict mode, so a
// bare assignment (no window.) throws "serviceChargeCfg is not defined"
// instead of silently creating a global — and since that throw happened at
// top-level module execution (not inside a function), it aborted the rest
// of the module outright, which is why every nav button stopped responding
// (window.switchSec, defined further down, never even got assigned).
window.serviceChargeCfg = { percent: 1, on: true };  // default: 1% of loan, ON
function computeServiceCharge(loanAmt){
  if(!serviceChargeCfg || !serviceChargeCfg.on) return 0;
  const p = parseFloat(serviceChargeCfg.percent)||0;
  if(p<=0) return 0;
  // Deliberately NOT rounded: Hulas Finserv's own loan-review process
  // recalculates this independently and expects it to match their exact
  // 1%-of-loan figure to the paisa. Rounding this to a clean rupee (as an
  // earlier version of this function did, purely for a tidier on-screen
  // Advance EMI) created a real mismatch against Hulas's own math and got
  // a live application rejected with "advance emi doesnot match with
  // allocation paper." Matching their number exactly matters more here
  // than a round Advance EMI does.
  return (parseFloat(loanAmt)||0) * (p/100);
}
function serviceChargeOn(){
  return serviceChargeCfg && serviceChargeCfg.on && (parseFloat(serviceChargeCfg.percent)||0)>0;
}
function serviceChargeLabel(){
  const p = parseFloat(serviceChargeCfg.percent)||0;
  return `Service Charge (${(Math.round(p*100)/100)}%)`;
}

function computeRow(bike,dpPct,tenure,namsari,accTotal,mode){
  const dpAmt=bike.price*(dpPct/100);
  const loanAmt=bike.price-dpAmt;
  const entry=financeEntryFor(bike.category||'Bike',dpPct);
  const rate=entry.rate;
  // If this bike's own category has no scheme configured yet, don't block it —
  // only flag when the category DOES have tenures defined and this one isn't in them
  // (e.g. Scooter capped at 36mo, sheet-wide tenure set to 48mo).
  const tenureOk=entry.tenures.length ? entry.tenures.includes(Number(tenure)) : true;
  const monthlyRate=(rate/12)/100;
  const emi=(tenureOk && loanAmt>0)
    ? (monthlyRate>0
        ? (loanAmt*monthlyRate*Math.pow(1+monthlyRate,tenure))/(Math.pow(1+monthlyRate,tenure)-1)
        : loanAmt/tenure)
    : 0;
  const financeInsurance=parseFloat(bike.financeInsurance)||0;
  const serviceCharge=(typeof computeServiceCharge==='function')?computeServiceCharge(loanAmt):0;
  const rawTotal=mode==='indoor'
    ? dpAmt+namsari+bike.insurance+emi+accTotal+serviceCharge
    : dpAmt+namsari+financeInsurance+emi+serviceCharge;
  const lastThree=rawTotal%1000;
  const autoRounding=lastThree>0 ? (1000-lastThree) : 0;
  const advanceEmi=emi+autoRounding;
  const total=rawTotal+autoRounding;
  return {dpAmt,loanAmt,insurance:bike.insurance,financeInsurance,emi,advanceEmi,total,rate,tenureOk,serviceCharge};
}
const fmt=n=>Math.round(n).toLocaleString('en-IN');
const fmtDec=n=>Number(n).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});

/* ══════════ Table headers per mode ══════════ */
function renderSheetHead(s){
  const head=document.getElementById('sheetHead');
  const scTh = serviceChargeOn() ? `<th>${serviceChargeLabel()}</th>` : '';
  if(s.mode==='indoor'){
    head.innerHTML=`<tr>
      <th>S.N</th><th>Model</th><th>Price</th>
      <th>DP Amount <span class="badge">${s.dp}%</span></th>
      <th>Loan Amount</th><th>Insurance</th>
      <th>Monthly EMI <span class="badge">${s.rate.toFixed(2)}%</span></th>
      <th>Advance EMI <span class="badge">${s.tenure} mo</span></th>
      <th>Accessories</th>${scTh}<th>Namsari</th><th>Total Downpayment</th>
    </tr>`;
  }else{
    head.innerHTML=`<tr>
      <th>S.N</th><th>Model</th><th>Price</th>
      <th>DP Amount <span class="badge">${s.dp}%</span></th>
      <th>Loan Amount</th><th>Insurance</th>
      <th>Monthly EMI <span class="badge">${s.rate.toFixed(2)}%</span></th>
      <th>Advance EMI <span class="badge">${s.tenure} mo</span></th>
      ${scTh}<th>Namsari</th><th>Total Downpayment</th>
    </tr>`;
  }
}

/* ══════════ Render main sheet ══════════ */
function currentSettings(){
  const dp=parseFloat(document.getElementById('dpPercent').value)||0;
  const tenure=parseFloat(document.getElementById('tenure').value)||12;
  const namsari=parseFloat(document.getElementById('namsariInput').value)||0;
  const acc=accessoriesTotal();
  const rate=rateForDp(dp);
  const mode=sheetMode;
  return {dp,tenure,namsari,acc,rate,mode};
}
// ── Service Charge settings UI (HFL Finance) ─────────────────────────
function syncServiceChargeUI(){
  const onSel=document.getElementById('scOnSelect'); if(!onSel) return;
  onSel.value = serviceChargeCfg.on ? 'on' : 'off';
  document.getElementById('scPercentInput').value = serviceChargeCfg.percent;
  const chip=document.getElementById('scStatusChip');
  if(serviceChargeOn()){ chip.textContent=(Math.round(serviceChargeCfg.percent*100)/100)+'% of Loan'; chip.style.background='#4C7A2A'; }
  else { chip.textContent='Off'; chip.style.background='#94a3b8'; }
  const isOwner = currentUserRole==='owner';
  ['scOnSelect','scPercentInput'].forEach(id=>{ const el=document.getElementById(id); if(el) el.disabled=!isOwner; });
  const note=document.getElementById('scOwnerNote'); if(note) note.style.display=isOwner?'none':'block';
  const btn=document.querySelector('#serviceChargeCard .cta-primary'); if(btn) btn.style.display=isOwner?'':'none';
}
window.saveServiceCharge = async function(){
  if(currentUserRole!=='owner'){ toast('Only the Master account can change the service charge.','err'); return; }
  const on = document.getElementById('scOnSelect').value==='on';
  const percent = parseFloat(document.getElementById('scPercentInput').value)||0;
  if(on && percent<=0){ toast('Enter a percent greater than 0 (or set it Off).','err'); return; }
  if(percent>100){ toast('Percent looks too high (over 100%). Please check.','err'); return; }
  try{
    await setDoc(doc(db,'settings','finance'), { scPercent:percent, scOn:on }, { merge:true });
    window.serviceChargeCfg = { percent, on };
    syncServiceChargeUI(); recalcAll();
    toast('Service charge saved — applied to all sheets.','ok');
  }catch(e){ toast('Could not save: '+friendlyError(e),'err'); }
};

function recalcAll(){
  const s=currentSettings();
  const schemesReady=financeSchemes.length>0 && s.dp>0;
  if(typeof renderTenurePrintSelector==='function') renderTenurePrintSelector();

  document.getElementById('rateDisplay').textContent=schemesReady?s.rate.toFixed(2):'--';
  document.getElementById('accTotalChip').textContent='Rs. '+fmt(s.acc);

  document.getElementById('sumDp').textContent=schemesReady?(s.dp+'%'):'--';
  document.getElementById('sumRate').textContent=schemesReady?(s.rate.toFixed(2)+'%'):'--';
  document.getElementById('sumTenure').textContent=schemesReady?(s.tenure+' mo'):'--';
  document.getElementById('sumAcc').textContent='Rs. '+fmt(s.acc);
  document.getElementById('sumNamsari').textContent='Rs. '+fmt(s.namsari);

  const body=document.getElementById('sheetBody');

  if(!schemesReady){
    document.getElementById('sheetHead').innerHTML='';
    body.innerHTML=`<tr><td colspan="${serviceChargeOn()?12:11}" style="text-align:center;padding:24px;color:var(--ink4)">
      <i class="fa-solid fa-circle-notch fa-spin"></i> Waiting for finance schemes from DOS…
    </td></tr>`;
    return;
  }

  renderSheetHead(s);
  body.innerHTML='';
  // Models whose category doesn't offer the currently-selected tenure at this DP%
  // (e.g. Chetak/Scooter capped at 36mo while the sheet is set to 48mo) are left
  // out of the sheet entirely, rather than shown with N/A cells.
  let shown=0;
  BIKES.forEach((bike)=>{
    const bikeAcc=accessoriesTotal(bike);
    const r=computeRow(bike,s.dp,s.tenure,s.namsari,bikeAcc,s.mode);
    if(!r.tenureOk) return;
    shown++;
    const tr=document.createElement('tr');
    const scTd = serviceChargeOn() ? `<td>${fmtDec(r.serviceCharge)}</td>` : '';
    if(s.mode==='indoor'){
      tr.innerHTML=`
        <td>${shown}</td>
        <td class="model-cell">${escAttrSheet(bike.name)}</td>
        <td>${fmt(bike.price)}</td>
        <td>${fmt(r.dpAmt)}</td>
        <td>${fmt(r.loanAmt)}</td>
        <td>${fmt(r.insurance)}</td>
        <td>${fmtDec(r.emi)}</td>
        <td>${fmtDec(r.advanceEmi)}</td>
        <td>${fmt(bikeAcc)}</td>${scTd}
        <td>${fmt(s.namsari)}</td>
        <td class="total-cell">${fmt(r.total)}</td>`;
    }else{
      tr.innerHTML=`
        <td>${shown}</td>
        <td class="model-cell">${escAttrSheet(bike.name)}</td>
        <td>${fmt(bike.price)}</td>
        <td>${fmt(r.dpAmt)}</td>
        <td>${fmt(r.loanAmt)}</td>
        <td>${fmt(r.financeInsurance)}</td>
        <td>${fmtDec(r.emi)}</td>
        <td>${fmtDec(r.advanceEmi)}</td>${scTd}
        <td>${fmt(s.namsari)}</td>
        <td class="total-cell">${fmt(r.total)}</td>`;
    }
    body.appendChild(tr);
  });
  document.getElementById('sumCount').textContent=shown;
  if(!shown){
    document.getElementById('sheetHead').innerHTML='';
    body.innerHTML=`<tr><td colspan="${serviceChargeOn()?12:11}" style="text-align:center;padding:24px;color:var(--ink4)">
      No models offer ${s.tenure} months at ${s.dp}% Down Payment — pick a different tenure.
    </td></tr>`;
  }
}

/* ══════════ Print-preview modal: one A4-landscape page per tenure (of the current DP's scheme) ══════════ */
/* ══════════ Multi-model print/export selector ══════════ */
function renderModelPrintSelector(){
  const wrap = document.getElementById('modelPrintCheckList');
  const countChip = document.getElementById('modelPrintCountChip');
  if(!wrap) return;
  if(!BIKES.length){
    wrap.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:var(--ink4);font-size:12px;padding:12px">No models yet.</p>`;
    countChip.textContent = '0 selected';
    return;
  }
  // First time this renders (nothing chosen yet), default to whatever's
  // actually in stock — that's the common case (don't print models you
  // have zero of) — everything is still one click away via Select All.
  if(selectedPrintModels.size===0 && !window._modelPrintSelectionTouched){
    BIKES.forEach(b=>{ if(sheetInStockModels.has(b.name)) selectedPrintModels.add(b.name); });
    if(!selectedPrintModels.size) BIKES.forEach(b=>selectedPrintModels.add(b.name)); // nothing in stock yet — fall back to all, rather than an empty list
  }
  wrap.innerHTML = BIKES.map(b=>{
    const inStock = sheetInStockModels.has(b.name);
    const checked = selectedPrintModels.has(b.name);
    return `<label style="display:flex;align-items:center;gap:7px;font-size:12.5px;color:var(--ink2);padding:5px 7px;border-radius:8px;cursor:pointer;background:${checked?'var(--blueLt)':'transparent'}" onmouseover="this.style.background='var(--bgSoft)'" onmouseout="this.style.background='${checked?'var(--blueLt)':'transparent'}'">
      <input type="checkbox" data-model="${escAttrSheet(b.name)}" ${checked?'checked':''} onchange="toggleModelPrintSelection('${escAttrSheet(b.name).replace(/'/g,"\\'")}',this.checked)" style="accent-color:var(--blue)">
      <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escAttrSheet(b.name)}</span>
      ${inStock ? '' : `<span style="font-size:9.5px;font-weight:700;color:var(--ink4);background:var(--bgSoft);border:1px solid var(--line);border-radius:5px;padding:1px 5px;flex-shrink:0">no stock</span>`}
    </label>`;
  }).join('');
  countChip.textContent = selectedPrintModels.size + ' selected';
}
window.toggleModelPrintSelection = (name, checked)=>{
  window._modelPrintSelectionTouched = true;
  if(checked) selectedPrintModels.add(name); else selectedPrintModels.delete(name);
  renderModelPrintSelector();
};
window.setModelPrintSelection = (mode)=>{
  window._modelPrintSelectionTouched = true;
  if(mode==='all') selectedPrintModels = new Set(BIKES.map(b=>b.name));
  else if(mode==='stock') selectedPrintModels = new Set(BIKES.filter(b=>sheetInStockModels.has(b.name)).map(b=>b.name));
  else selectedPrintModels = new Set();
  renderModelPrintSelector();
};

/* ══════════ Tenure selection (same pattern as models) ══════════
   Tenures depend on which DP% is currently picked — re-rendered whenever
   the DP dropdown changes, since a different DP can offer a different set
   of tenures (e.g. Scooter capped at 36mo). */
function renderTenurePrintSelector(){
  const wrap = document.getElementById('tenurePrintCheckList');
  const chip = document.getElementById('tenurePrintCountChip');
  if(!wrap) return;
  const s = currentSettings();
  const tenures = (financeSchemes.length && s.dp) ? currentSchemeTenures(s.dp) : [];
  if(!tenures.length){
    wrap.innerHTML = `<p style="color:var(--ink4);font-size:12px">Pick a Downpayment % above first.</p>`;
    chip.textContent = '0 selected';
    return;
  }
  // Default to everything selected the first time (or whenever the DP
  // changes and brings in tenures we haven't seen selections for yet).
  if(!window._tenurePrintSelectionTouched || ![...selectedPrintTenures].some(t=>tenures.includes(t))){
    selectedPrintTenures = new Set(tenures);
  }
  wrap.innerHTML = tenures.map(t=>{
    const checked = selectedPrintTenures.has(t);
    return `<label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ink2);padding:6px 10px;border-radius:999px;cursor:pointer;border:1.5px solid ${checked?'var(--blue)':'var(--line)'};background:${checked?'var(--blueLt)':'var(--bg-surface)'}">
      <input type="checkbox" data-tenure="${t}" ${checked?'checked':''} onchange="toggleTenurePrintSelection(${t},this.checked)" style="accent-color:var(--blue)">
      ${t} mo
    </label>`;
  }).join('');
  chip.textContent = selectedPrintTenures.size + ' selected';
}
window.toggleTenurePrintSelection = (t, checked)=>{
  window._tenurePrintSelectionTouched = true;
  if(checked) selectedPrintTenures.add(t); else selectedPrintTenures.delete(t);
  renderTenurePrintSelector();
};
window.setTenurePrintSelection = (mode)=>{
  window._tenurePrintSelectionTouched = true;
  const s = currentSettings();
  const tenures = (financeSchemes.length && s.dp) ? currentSchemeTenures(s.dp) : [];
  selectedPrintTenures = mode==='all' ? new Set(tenures) : new Set();
  renderTenurePrintSelector();
};

/* ══════════ Excel export — same rows the sheet/print already compute,
   one workbook sheet per tenure in the current DP's scheme, respecting
   the same model selection as Print. Uses the XLSX library already
   loaded for Inventory's own import/export features. ══════════ */
window.exportSheetToExcel = ()=>{
  if(typeof XLSX==='undefined'){ toast('Excel library not loaded — try refreshing the page.','err'); return; }
  const s=currentSettings();
  if(!financeSchemes.length || !s.dp){ toast('Finance schemes are still loading — try again in a moment.','warn'); return; }
  const modelsToInclude = selectedPrintModels.size ? BIKES.filter(b=>selectedPrintModels.has(b.name)) : BIKES;
  if(!modelsToInclude.length){ toast('No models selected — pick at least one above.','err'); return; }
  const allTenures=currentSchemeTenures(s.dp);
  const tenures = selectedPrintTenures.size ? allTenures.filter(t=>selectedPrintTenures.has(t)) : allTenures;
  if(!tenures.length){ toast('No tenures selected — pick at least one above.','err'); return; }
  const wb = XLSX.utils.book_new();
  tenures.forEach(t=>{
    const rate=rateForDp(s.dp);
    const scLbl = serviceChargeOn() ? serviceChargeLabel() : null;
    const header = s.mode==='indoor'
      ? ['S.N','Model','Price','DP Amount','Loan Amount','Insurance','Monthly EMI','Advance EMI','Accessories',...(scLbl?[scLbl]:[]),'Namsari','Total Downpayment']
      : ['S.N','Model','Price','DP Amount','Loan Amount','Insurance','Monthly EMI','Advance EMI',...(scLbl?[scLbl]:[]),'Namsari','Total Downpayment'];
    const rows=[header];
    let n=0;
    modelsToInclude.forEach(bike=>{
      const bikeAcc=accessoriesTotal(bike);
      const r=computeRow(bike,s.dp,t,s.namsari,bikeAcc,s.mode);
      if(!r.tenureOk) return;
      n++;
      rows.push(s.mode==='indoor'
        ? [n,bike.name,bike.price,r.dpAmt,r.loanAmt,r.insurance,r.emi,r.advanceEmi,bikeAcc,...(scLbl?[r.serviceCharge]:[]),s.namsari,r.total]
        : [n,bike.name,bike.price,r.dpAmt,r.loanAmt,r.financeInsurance,r.emi,r.advanceEmi,...(scLbl?[r.serviceCharge]:[]),s.namsari,r.total]);
    });
    if(rows.length<2) return; // nothing valid at this tenure (e.g. capped category) — skip the sheet entirely
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = header.map(()=>({wch:16}));
    // Sheet names can't exceed 31 chars or contain [ ] : * ? / \ — tenure-only names are always safe.
    XLSX.utils.book_append_sheet(wb, ws, `${t} Months (${rate.toFixed(2)}% @ ${s.dp}% DP)`.slice(0,31));
  });
  if(!wb.SheetNames.length){ toast('Nothing to export at this Downpayment %.','err'); return; }
  const today=new Date().toISOString().slice(0,10);
  XLSX.writeFile(wb, `EMI-Rate-Sheet_${s.dp}pct-DP_${today}.xlsx`);
  toast(`Excel exported — ${wb.SheetNames.length} tenure sheet${wb.SheetNames.length>1?'s':''}, ${modelsToInclude.length} model${modelsToInclude.length>1?'s':''}.`);
};

function buildTenurePage(dp,tenure,namsari,acc,mode,modelsOverride){
  const rate=rateForDp(dp);
  let rows='';
  let n=0;
  // Print/Preview respects the same "Models to Include" checklist as the
  // Excel export — empty selection (nothing touched yet) falls back to
  // showing everything, same as before this feature existed. Callers that
  // need the unfiltered full list (the "Full Sheet" print/export) pass
  // modelsOverride explicitly instead.
  const modelsToInclude = modelsOverride || (selectedPrintModels.size ? BIKES.filter(b=>selectedPrintModels.has(b.name)) : BIKES);
  modelsToInclude.forEach((bike)=>{
    const bikeAcc=accessoriesTotal(bike);
    const r=computeRow(bike,dp,tenure,namsari,bikeAcc,mode);
    if(!r.tenureOk) return;
    n++;
    const scTd = serviceChargeOn() ? `<td>${fmtDec(r.serviceCharge)}</td>` : '';
    if(mode==='indoor'){
      rows+=`<tr>
        <td>${n}</td><td>${escAttrSheet(bike.name)}</td><td>${fmt(bike.price)}</td>
        <td>${fmt(r.dpAmt)}</td><td>${fmt(r.loanAmt)}</td><td>${fmt(r.insurance)}</td>
        <td>${fmtDec(r.emi)}</td><td>${fmtDec(r.advanceEmi)}</td>
        <td>${fmt(bikeAcc)}</td>${scTd}<td>${fmt(namsari)}</td>
        <td class="total-cell">${fmt(r.total)}</td></tr>`;
    }else{
      rows+=`<tr>
        <td>${n}</td><td>${escAttrSheet(bike.name)}</td><td>${fmt(bike.price)}</td>
        <td>${fmt(r.dpAmt)}</td><td>${fmt(r.loanAmt)}</td>
        <td>${fmt(r.financeInsurance)}</td>
        <td>${fmtDec(r.emi)}</td><td>${fmtDec(r.advanceEmi)}</td>${scTd}
        <td>${fmt(namsari)}</td>
        <td class="total-cell">${fmt(r.total)}</td></tr>`;
    }
  });
  const today=new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',year:'numeric'});
  const scTh = serviceChargeOn() ? `<th>${serviceChargeLabel()}</th>` : '';
  const headCells=mode==='indoor'
    ? `<th>S.N</th><th>Model</th><th>Price</th><th>DP Amt</th><th>Loan Amt</th><th>Insurance</th>
       <th>Monthly EMI</th><th>Advance EMI</th><th>Accessories</th>${scTh}<th>Namsari</th><th>Total</th>`
    : `<th>S.N</th><th>Model</th><th>Price</th><th>DP Amt</th><th>Loan Amt</th><th>Insurance</th>
       <th>Monthly EMI</th><th>Advance EMI</th>${scTh}<th>Namsari</th><th>Total</th>`;
  const modeLabel=mode==='indoor'?'Indoor':'Outdoor';
  return `
    <div class="pv-titlebar">Samriddhi And Brothers — Bajaj Finance Sheet (${modeLabel}) &nbsp;|&nbsp; DP ${dp}% &nbsp;|&nbsp; Interest ${rate}% &nbsp;|&nbsp; Tenure ${tenure} Months</div>
    <div class="pv-tablewrap">
      <table class="pv-table">
        <thead><tr>${headCells}</tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <div class="pv-datebar">${today}</div>`;
}

function openPreview(){
  const s=currentSettings();
  if(!financeSchemes.length || !s.dp){ return; } // nothing to preview until schemes load
  document.getElementById('pvSubtitle').textContent=(s.mode==='indoor'?'Indoor · ':'Outdoor · ')+s.dp+'% Downpayment · '+s.rate.toFixed(2)+'% Interest';

  const allTenures=currentSchemeTenures(s.dp);
  const tenures = selectedPrintTenures.size ? allTenures.filter(t=>selectedPrintTenures.has(t)) : allTenures;
  if(!tenures.length){ toast('No tenures selected — pick at least one in "Tenures to Include".','err'); return; }
  const tabs=document.getElementById('pvTabs');
  const body=document.getElementById('pvBody');
  tabs.innerHTML=''; body.innerHTML='';
  tenures.forEach(t=>{
    const tabBtn=document.createElement('button');
    tabBtn.className='ptab'+(t===s.tenure?' active':'');
    tabBtn.textContent=t+' Months';
    tabBtn.onclick=()=>switchPvTab(t);
    tabBtn.dataset.tenure=t;
    tabs.appendChild(tabBtn);

    const page=document.createElement('div');
    page.className='pv-page'+(t===s.tenure?' active':'');
    page.id='pvPage'+t;
    page.innerHTML=`<div class="a4l-paper">${buildTenurePage(s.dp,t,s.namsari,s.acc,s.mode)}</div>`;
    body.appendChild(page);
  });
  if(!tenures.includes(s.tenure) && tenures.length){
    switchPvTab(tenures[0]);
  }

  document.getElementById('previewOverlay').classList.add('open');
  document.body.style.overflow='hidden';
  fitPreviewPages();
}
/* Scales the A4-landscape preview page down to fit the screen so it is fully
   visible and centered — never overflows sideways on a phone. Print output is
   untouched since @media print bypasses this and uses #print-wrapper instead. */
function fitPreviewPages(){
  const body=document.getElementById('pvBody');
  if(!body) return;
  const naturalWidthPx=1122; // 297mm at 96dpi
  const available=body.clientWidth-4;
  const scale=Math.min(1,available/naturalWidthPx);
  document.querySelectorAll('.a4l-paper').forEach(el=>{
    el.style.zoom=scale;
  });
}
window.addEventListener('resize',()=>{ if(document.getElementById('previewOverlay').classList.contains('open')) fitPreviewPages(); });
function switchPvTab(t){
  document.querySelectorAll('.ptab').forEach(b=>b.classList.toggle('active',Number(b.dataset.tenure)===t));
  document.querySelectorAll('.pv-page').forEach(p=>p.classList.toggle('active',p.id==='pvPage'+t));
  fitPreviewPages();
}
function closePreview(){
  document.getElementById('previewOverlay').classList.remove('open');
  document.body.style.overflow='';
}

/* ══════════ Print all tenures (of the current DP's scheme) at once ══════════ */
function printAllTenures(){
  const s=currentSettings();
  if(!financeSchemes.length || !s.dp) return;
  const allTenures=currentSchemeTenures(s.dp);
  const tenures = selectedPrintTenures.size ? allTenures.filter(t=>selectedPrintTenures.has(t)) : allTenures;
  if(!tenures.length){ toast('No tenures selected — pick at least one in "Tenures to Include".','err'); return; }
  const wrapper=document.getElementById('print-wrapper');
  wrapper.innerHTML=tenures.map(t=>`<div class="print-page a4l-paper">${buildTenurePage(s.dp,t,s.namsari,s.acc,s.mode)}</div>`).join('');
  setPrintPageOrientation('landscape');
  window.print();
}

/* ══════════ "Full Sheet" — the old, comprehensive version: every DP%,
   every tenure that DP% offers, every model, no selection/filtering at
   all. Kept as a fully separate button/function from the new selectable
   Print/Export above, rather than folding one into the other, since
   they're answering different questions ("what I picked" vs "everything
   the price list has"). ══════════ */
window.printFullSheet = ()=>{
  const s=currentSettings();
  if(!financeSchemes.length){ toast('Finance schemes are still loading — try again in a moment.','warn'); return; }
  const map=buildFinanceSchemeMap();
  const dpValues=[...map.keys()].sort((a,b)=>a-b);
  if(!dpValues.length){ toast('No finance schemes configured yet.','err'); return; }
  const wrapper=document.getElementById('print-wrapper');
  let pages='';
  dpValues.forEach(dp=>{
    const tenures=(map.get(dp)?.tenures)||[];
    tenures.forEach(t=>{
      pages+=`<div class="print-page a4l-paper">${buildTenurePage(dp,t,s.namsari,s.acc,s.mode,BIKES)}</div>`;
    });
  });
  if(!pages){ toast('Nothing to print — no DP%/tenure combinations found.','err'); return; }
  wrapper.innerHTML=pages;
  setPrintPageOrientation('landscape');
  window.print();
};

/* ══════════ Full Excel export — mirrors the dealership's original manual
   spreadsheet layout: grouped by Month (tenure), with a DP%/interest-rate
   header line, an Insurance/Monthly EMI/Advance EMI/Namsari column header,
   then one row per model — repeated for every DP% the price list has, one
   workbook sheet per DP%. Every model, every tenure, no selection applied. ══════════ */
window.exportFullSheetToExcel = ()=>{
  if(typeof XLSX==='undefined'){ toast('Excel library not loaded — try refreshing the page.','err'); return; }
  if(!financeSchemes.length){ toast('Finance schemes are still loading — try again in a moment.','warn'); return; }
  if(!BIKES.length){ toast('No models in the price list yet.','err'); return; }
  const s=currentSettings();
  const map=buildFinanceSchemeMap();
  const dpValues=[...map.keys()].sort((a,b)=>a-b);
  if(!dpValues.length){ toast('No finance schemes configured yet.','err'); return; }
  const wb = XLSX.utils.book_new();
  dpValues.forEach(dp=>{
    const tenures=(map.get(dp)?.tenures)||[];
    if(!tenures.length) return;
    const rows=[];
    const colCount = s.mode==='indoor' ? 7 : 6; // Model..Total width, for blank-row padding
    tenures.forEach(t=>{
      const rate=rateForDp(dp);
      rows.push(['Month', t, '', `dp -${dp}%`, '', 'int rate -', rate.toFixed(2)+'%']);
      rows.push(['', '', '', '', 'Insurance', 'Monthly EMI', 'Advance EMI', 'Namsari', 'Total Downpayment']);
      BIKES.forEach(bike=>{
        const bikeAcc=accessoriesTotal(bike);
        const r=computeRow(bike,dp,t,s.namsari,bikeAcc,s.mode);
        if(!r.tenureOk) return;
        const ins = s.mode==='indoor' ? r.insurance : r.financeInsurance;
        rows.push(['', bike.name, bike.price, r.dpAmt, ins, r.emi, r.advanceEmi, s.namsari, r.total]);
      });
      rows.push([]); // blank spacer row between Month blocks, matching the original layout
    });
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = Array(10).fill({wch:14});
    XLSX.utils.book_append_sheet(wb, ws, `DP ${dp}%`.slice(0,31));
  });
  if(!wb.SheetNames.length){ toast('Nothing to export.','err'); return; }
  const today=new Date().toISOString().slice(0,10);
  XLSX.writeFile(wb, `EMI-Rate-Sheet_FULL_${today}.xlsx`);
  toast(`Full Excel exported — ${wb.SheetNames.length} DP% sheet${wb.SheetNames.length>1?'s':''}, all models & tenures.`);
};

/* ══════════ Wire up recalculation ══════════ */
document.addEventListener('input',e=>{
  if(e.target.dataset && e.target.dataset.accName !== undefined){ recalcAll(); return; }
  if(['accOthers','namsariInput'].includes(e.target.id)){
    recalcAll();
  }
});
// DP change must rebuild the tenure list for that scheme BEFORE recalculating —
// a listener bound directly on the element runs before the document's bubbled
// listener above, so this ordering is safe.
document.getElementById('dpPercent').addEventListener('input',()=>{
  syncCustomSelectUI('dpPercent');
  renderTenureOptionsForDp(document.getElementById('dpPercent').value);
  recalcAll();
});
document.getElementById('tenure').addEventListener('input',()=>{syncCustomSelectUI('tenure');recalcAll();});

recalcAll();

function sortBySn(bikes){
  return [...bikes].sort((a,b)=>{
    const snA=(a.sn!==undefined&&a.sn!==null&&a.sn!=='')?Number(a.sn):9999;
    const snB=(b.sn!==undefined&&b.sn!==null&&b.sn!=='')?Number(b.sn):9999;
    return snA-snB;
  });
}

/* Bikes: live listener (same as finance_schemes/accessories below) so a category
   or "fits legguard/seatcover" change saved in DOS shows up here right
   away, without needing to reload this page. */
onSnapshot(collection(db,"bikes"), snap=>{
  const docs=snap.docs.map(d=>({id:d.id,...d.data()}));
  const sorted=sortBySn(docs);
  BIKES=sorted
    .filter(b=>b.name && b.price!==undefined)
    .map(b=>({
      name:b.name,
      price:parseFloat(b.price)||0,
      insurance:parseFloat(b.Insurance!==undefined?b.Insurance:b.insurance)||0,
      financeInsurance:parseFloat(b.financeInsurance)||0,
      category:b.category||'Bike'
    }));
  recalcAll();
  renderModelPrintSelector();
  document.querySelectorAll('#secSheetTool .skel').forEach(el=>el.classList.remove('skel'));
}, err=>{
  console.error("Sheet: bikes listener failed.",err);
  BIKES=[]; // stay blank rather than showing stale/hardcoded prices
  recalcAll();
  renderModelPrintSelector();
  document.querySelectorAll('#secSheetTool .skel').forEach(el=>el.classList.remove('skel'));
});

/* Categories: drives which accessories actually apply per bike category
   (admin's Model Categories → Accessories checklist). If a category hasn't
   been configured yet (no accessoryNames saved), everything still applies —
   only an explicitly-saved, non-empty list restricts what's included. */
onSnapshot(collection(db,"finance_categories"), snap=>{
  financeCategories=snap.docs.map(d=>({id:d.id,...d.data()}));
  recalcAll();
}, err=>{
  console.error("Sheet: finance_categories listener failed.",err);
});

/* Finance schemes: live listener (same collection & shape as Admin Panel /
   finance.html) so DP%, Interest Rate, and Tenure options always match what
   the admin configured — no more hardcoded ladder in this file. */
onSnapshot(collection(db,"finance_schemes"), snap=>{
  financeSchemes=snap.docs.map(d=>({id:d.id,...d.data()}));
  renderFinanceSchemeUI();
}, err=>{
  console.error("Sheet: finance_schemes listener failed.",err);
});

/* Accessories: same admin-controlled default prices (Helmet / Leg Guard / Seat
   Cover / Namsari) as finance.html — no more hardcoded ladder here either. Only
   sets values on load/update, same as admin panel behaviour; "Others" stays a
   manual free-entry field since it isn't a catalog item. */
onSnapshot(collection(db,"accessories"), snap=>{
  const list = snap.docs.map(d=>d.data());
  const catalog = [];
  list.forEach(a=>{
    const n=(a.name||'').toLowerCase().replace(/[^a-z]/g,'');
    if(!Number.isFinite(Number(a.price))) return;
    if(n.includes('namsari')||n.includes('registration')){
      const el=document.getElementById('namsariInput');
      if(el) el.value=Number(a.price);
    } else {
      catalog.push({ name: a.name, price: Number(a.price) });
    }
  });
  accessoriesCatalog = catalog;
  renderAccessoryFields();
  recalcAll();
}, err=>{
  console.error("Sheet: accessories listener failed.",err);
});

/* Bikes listener is registered above with finance_schemes/accessories. */



  window.openPreview        = typeof openPreview        === 'function' ? openPreview        : window.openPreview;
  window.closePreview       = typeof closePreview       === 'function' ? closePreview       : window.closePreview;
  window.printAllTenures    = typeof printAllTenures    === 'function' ? printAllTenures    : window.printAllTenures;
  window.addCustomAccessory = typeof addCustomAccessory === 'function' ? addCustomAccessory : window.addCustomAccessory;
  // Same cross-IIFE visibility issue as above, for the newer Service Charge
  // feature: Finance Tool's calculateFinance() only ever calls these via
  // `typeof computeServiceCharge==='function'` guards, which silently
  // resolved to false (not a thrown error) since these were never exposed —
  // so serviceCharge was always computed as 0 on the DP Allocation side,
  // even though the EMI Rate Sheet (which calls them from inside this same
  // IIFE) worked correctly the whole time.
  window.computeServiceCharge = typeof computeServiceCharge === 'function' ? computeServiceCharge : window.computeServiceCharge;
  window.serviceChargeOn      = typeof serviceChargeOn      === 'function' ? serviceChargeOn      : window.serviceChargeOn;
  window.serviceChargeLabel   = typeof serviceChargeLabel   === 'function' ? serviceChargeLabel   : window.serviceChargeLabel;
  // Found during final pre-publish audit — same root cause, different call
  // sites. Each of these is called elsewhere purely through a
  // `typeof X==='function'` guard (recalcAll from a top-level Firestore
  // listener; renderAccessoryFields and buildCustomSelect from Finance
  // Tool's sibling IIFE; syncServiceChargeUI from the same top-level
  // listener as recalcAll) — all four guards were silently resolving to
  // false and skipping the call, with no visible error anywhere.
  window.recalcAll             = typeof recalcAll             === 'function' ? recalcAll             : window.recalcAll;
  window.renderAccessoryFields = typeof renderAccessoryFields === 'function' ? renderAccessoryFields : window.renderAccessoryFields;
  window.syncServiceChargeUI   = typeof syncServiceChargeUI   === 'function' ? syncServiceChargeUI   : window.syncServiceChargeUI;
  window.buildCustomSelect     = typeof buildCustomSelect     === 'function' ? buildCustomSelect     : window.buildCustomSelect;
})();
