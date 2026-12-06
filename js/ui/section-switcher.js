/* ==========================================================================
   js/ui/section-switcher.js
   Section switching (switchSec), section titles, nav loader
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Nav ─── */
const SEC_TITLES = { financeTool:'DP Allocations', sheetTool:'EMI Rate Sheet', dashboard:'Dashboard', price:'Master Price List', inv:'Live Inventory', hhinv:'HH Inventory (Outdoor/Mela)', allinv:'All Inventory (Combined)', exchange:'Mela Exchange (Old Bikes)', exchangeSr:'Showroom Exchange (Old Bikes)', customers:'Customers', fin:'HFL Finance Options', acc:'Accessories Inventory', docs:'Document Vault', storage:'Storage', events:'Events & Offers', stock:'Stock Report', hhstock:'HH Stock Report', chalans:'Chalan Records', history:'Activity Log', trash:'Trash', important:'Important Info', modelAliases:'Model Aliases' };

const SEC_IDS = { financeTool:'secFinanceTool', sheetTool:'secSheetTool', dashboard:'secDashboard', price:'secPrice', inv:'secInv', hhinv:'secHHInv', allinv:'secAllInv', exchange:'secExchange', exchangeSr:'secExchangeSr', reconditionStock:'secReconditionStock', paymentLedger:'secPaymentLedger', customers:'secCustomers', fin:'secFin', acc:'secAcc', docs:'secDocs', storage:'secStorage', events:'secEvents', stock:'secStock', hhstock:'secHHStock', chalans:'secChalans', history:'secHistory', trash:'secTrash', important:'secImportant', modelAliases:'secModelAliases' };

// Starts a page's Firestore listener the first time that page is opened,
// then remembers it's running so re-visiting costs nothing. Keeps sign-in
// light without changing how any page behaves once you're on it.
/* ── Embedded staff tools ─────────────────────────────────────────────
   Point these at wherever the standalone pages are actually hosted. The
   defaults assume they sit next to this file; change the value only —
   nothing else needs touching. A full https:// URL works equally well if
   a tool lives on a different domain.
   NOTE: a page can only be embedded if its server doesn't send
   X-Frame-Options / frame-ancestors headers blocking it. Same-origin
   files (the default here) are always fine.                          ── */

const sectionDataLoaded = { trash:false, important:false, stock:false, history:false };

function ensureSectionData(sec){
  if(sec === 'trash' && !sectionDataLoaded.trash){ sectionDataLoaded.trash = true; loadTrash(); }
  if(sec === 'important' && !sectionDataLoaded.important){ sectionDataLoaded.important = true; loadImportantInfo(); }
  if(sec === 'stock' && !sectionDataLoaded.stock){ sectionDataLoaded.stock = true; loadStockAreas(); }
  // Opening the log is the one moment the full history is actually wanted,
  // so re-subscribe at the larger size instead of carrying it all day.
  if(sec === 'history' && !sectionDataLoaded.history){
    sectionDataLoaded.history = true;
    activityLogLimit = 500;
    loadActivityLog();
  }
}

/* Theme is a fixed premium light design — no runtime toggle. Colors still
   flow through the CSS variables defined at :root so the palette stays
   centralized and easy to refine as one thing later. */

// A ~1s loading shimmer over the content area, shown on every section
// switch so each page opens with a consistent "loading" feel instead of
// popping in. Rapid re-clicks just reset the timer (no flicker/bug).
let navLoaderTimer = null;

function showNavLoader(){
  const scroll = document.querySelector('.main-scroll');
  if(!scroll) return;
  if(getComputedStyle(scroll).position === 'static') scroll.style.position = 'relative';
  let ov = document.getElementById('navSwitchLoader');
  if(!ov){
    ov = document.createElement('div');
    ov.id = 'navSwitchLoader';
    ov.className = 'nav-switch-loader';
    scroll.appendChild(ov);
  }
  ov.innerHTML =
    '<div class="skel" style="width:150px;height:14px;border-radius:5px"></div>'+
    '<div class="skel" style="width:280px;height:40px;border-radius:10px;margin-bottom:8px"></div>'+
    '<div style="display:flex;gap:14px;flex-wrap:wrap">'+
      Array(4).fill('<div class="skel" style="flex:1;min-width:130px;height:88px;border-radius:16px"></div>').join('')+
    '</div>'+
    '<div class="skel" style="width:100%;height:190px;border-radius:16px;margin-top:6px"></div>'+
    '<div class="skel" style="width:100%;height:120px;border-radius:16px"></div>';
  ov.style.display = 'flex';
  ov.style.opacity = '1';
  clearTimeout(navLoaderTimer);
  navLoaderTimer = setTimeout(()=>{
    ov.style.opacity = '0';
    setTimeout(()=>{ if(ov) ov.style.display = 'none'; }, 250);
  }, 900);
}

window.switchSec=(sec)=>{
  // A Recondition ID exists to manage their own Recondition Stock and
  // Exchange Stock (Mela + Showroom), plus view a few reference pages —
  // sending them anywhere else in the app exposes business data (pricing,
  // other customers' records, dealership finances) that isn't their job
  // to see, so every section but the allowed ones redirects back here
  // regardless of how the navigation was triggered.
  const RECON_ALLOWED_SECTIONS = ['reconditionStock','exchange','exchangeSr','docs','storage','price','events','trash','sheetTool'];
  if(currentUserRole === 'recondition' && !RECON_ALLOWED_SECTIONS.includes(sec)){
    toast("Recondition ID doesn't have access to that section.",'err');
    sec = 'reconditionStock';
  }
  if(sec==='history' && currentUserRole !== 'owner'){
    toast("Only a Master ID can view the full Activity Log — your own recent activity is in My Profile.",'err');
    sec = 'price';
  }
  if(sec==='hhstock' && currentUserRole !== 'owner'){
    toast("Only a Master ID can open the HH Stock Report.",'err');
    sec = 'stock';
  }
  if((sec==='fin' || sec==='acc') && currentUserRole !== 'owner'){
    toast("Only a Master ID can open "+(sec==='fin'?'HFL Finance':'Accessories')+".",'err');
    sec = 'price';
  }
  if(sec==='modelAliases' && currentUserRole !== 'owner'){
    toast("Only a Master ID can manage Model Aliases.",'err');
    sec = 'price';
  }
  // Remembered across reloads (see onAuthStateChanged) so refreshing the
  // page lands back on whatever page was actually open, instead of always
  // resetting to Dashboard. Saved after all the role-redirects above run,
  // so it's always the section the user actually ended up seeing.
  try{ localStorage.setItem('yng_lastSection', sec); }catch(e){}
  // Belt-and-suspenders: force display via inline style directly, on TOP of
  // the class toggle — inline styles always win regardless of any CSS
  // specificity/cascade conflict that might exist in a given environment,
  // so a section can never stay visible by accident no matter what.
  document.querySelectorAll('.sec-panel').forEach(p=>{
    p.classList.remove('active');
    p.style.display = 'none';
  });
  const target = document.getElementById(SEC_IDS[sec] || 'secStock');
  target.classList.add('active');
  target.style.display = 'block';
  showNavLoader();
  // Sections share one scroll container (.main-scroll), so leaving a
  // previous page mid-scroll used to carry that scroll position straight
  // into whatever section opened next — cutting its own heading off under
  // the sticky topbar (looked like a layout bug, was really just leftover
  // scroll). Every switch now starts fresh at the top, no animation so it
  // doesn't visibly scroll-fly across unrelated pages.
  document.querySelector('.main-scroll')?.scrollTo({top:0,behavior:'instant'});
  setActiveTab(sec);
  const heading = document.getElementById('topbarHeading');
  if(heading) heading.textContent = SEC_TITLES[sec] || '';
  if(sec==='inv') populateModelDropdown();
  if(sec==='hhinv'){
    populateHHModelDropdown();
    const evField = document.getElementById('hhEventName');
    if(evField && !evField.value.trim()){
      const active = getActiveMelaEventName();
      if(active) evField.value = active;
    }
  }
  if(sec==='allinv') renderAllInventoryTable();
  if(sec==='exchange') renderExchangeTable();
  if(sec==='exchangeSr') renderExchangeSrTable();
  if(sec==='customers') renderCustomersPage();
  if(sec==='docs') renderDocumentsPage();
  if(sec==='storage') updateStorageOverview();
  if(sec==='events') renderEventsPage();
  ensureSectionData(sec);
  if(sec==='stock'){ loadStockReportData(true); renderAreaStockTable(); }
  if(sec==='hhstock') loadHHStockReportData(true);
  if(sec==='chalans') renderChalanTable();
  if(sec==='dashboard') renderDashboard();
  if(sec==='modelAliases') computeModelMismatches();
  if(sec==='history') renderActivityLog();
  if(sec==='trash') renderTrashTable();
  if(sec==='important') renderImportantList();
  if(sec==='important'){
    const eyebrow = document.getElementById('importantEyebrow');
    const desc = document.getElementById('importantDesc');
    const addBtn = document.getElementById('addImportantBtn');
    if(eyebrow) eyebrow.textContent = 'Shared With The Team';
    if(desc) desc.textContent = 'Contacts and links for outside services — everyone can add, edit, or remove any entry.';
    if(addBtn) addBtn.classList.remove('hidden');
  }
};
