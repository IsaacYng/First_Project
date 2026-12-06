/* ==========================================================================
   js/ui/navigation.js
   Active-tab styling, create/sections bottom sheets, initial nav state
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Active tab styles ─── */
function setActiveTab(sec) {
  document.querySelectorAll('.nav-tab').forEach(t => {
    t.classList.remove('bg-blue-50','border-blue-200','text-blue-700');
    t.classList.add('text-slate-500','border-transparent');
  });
  document.querySelectorAll('.mobile-tab').forEach(t => {
    t.classList.remove('bg-blue-50','border-blue-200','text-blue-700');
    t.classList.add('text-slate-600','border-transparent');
  });
  const NAV_IDS = { financeTool:'navFinanceTool', sheetTool:'navSheetTool', dashboard:'navDashboard', price:'navPrice', inv:'navInv', hhinv:'navHHInv', allinv:'navAllInv', exchange:'navExchange', exchangeSr:'navExchangeSr', reconditionStock:'navReconStock', paymentLedger:'navPaymentLedger', customers:'navCustomers', fin:'navFin', acc:'navAcc', docs:'navDocs', storage:'navStorage', events:'navEvents', stock:'navStock', hhstock:'navHHStock', chalans:'navChalans', history:'navHistory', trash:'navTrash', important:'navImportant', modelAliases:'navModelAliases' };
  const MNAV_IDS = { financeTool:'mNavFinanceTool', sheetTool:'mNavSheetTool', dashboard:'mNavDashboard', price:'mNavPrice', inv:'mNavInv', hhinv:'mNavHHInv', allinv:'mNavAllInv', exchange:'mNavExchange', exchangeSr:'mNavExchangeSr', reconditionStock:'mNavReconStock', customers:'mNavCustomers', fin:'mNavFin', acc:'mNavAcc', docs:'mNavDocs', storage:'mNavStorage', events:'mNavEvents', stock:'mNavStock', hhstock:'mNavHHStock', chalans:'mNavChalans', history:'mNavHistory', trash:'mNavTrash', important:'mNavImportant', modelAliases:'mNavModelAliases' };
  const tid = NAV_IDS[sec] || 'navStock';
  const mtid = MNAV_IDS[sec] || 'mNavStock';
  const tab = document.getElementById(tid);
  const mtab = document.getElementById(mtid);
  if(tab) { tab.classList.add('bg-blue-50','border-blue-200','text-blue-700'); tab.classList.remove('text-slate-500','border-transparent'); }
  if(mtab) { mtab.classList.add('bg-blue-50','border-blue-200','text-blue-700'); mtab.classList.remove('text-slate-600','border-transparent'); }
}

window.openCreateSheet = ()=>{ document.getElementById('createSheetOverlay')?.classList.add('open'); document.body.style.overflow='hidden'; };

window.closeCreateSheet = ()=>{ document.getElementById('createSheetOverlay')?.classList.remove('open'); document.body.style.overflow=''; };

window.openSectionsSheet = ()=>{ document.getElementById('sectionsSheetOverlay')?.classList.add('open'); document.body.style.overflow='hidden'; };

window.closeSectionsSheet = ()=>{ document.getElementById('sectionsSheetOverlay')?.classList.remove('open'); document.body.style.overflow=''; };

// Set initial active state
document.querySelectorAll('.nav-tab').forEach(t=>t.classList.add('border'));

document.querySelectorAll('.mobile-tab').forEach(t=>t.classList.add('border'));

// Same belt-and-suspenders inline-style forcing as switchSec() — applied
// once upfront too, so the very first paint is never dependent on the
// class-based CSS rule alone.
document.querySelectorAll('.sec-panel').forEach(p=>{ p.style.display = p.classList.contains('active') ? 'block' : 'none'; });

setActiveTab('dashboard');
