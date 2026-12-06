/* ==========================================================================
   js/boot/startup.js
   Startup: teardown on sign-out, onAuthStateChanged, window.* exports. MUST LOAD LAST.
   Bajaj Admin Panel — classic script. All files in /js share one global scope;
   load order is defined in index.html (boot/startup.js must stay last).
   ========================================================================== */
'use strict';

/* ─── Auth ─── */
// Stops every live Firestore listener and clears the in-memory caches.
// Called on sign-out so the next person to use this device starts from a
// genuinely clean slate — no leftover records visible in the split second
// before their own (possibly narrower) listeners load, and no reads still
// billing against a session that's over.
function teardownAllListenersAndData(){
  [invUnsub, hhInvUnsub, exchangeUnsub, exchangeSrUnsub, reconStockUnsub, paymentLedgerUnsub, chalanUnsub, modelAliasesUnsub,
   trashUnsub, activityLogUnsub, importantUnsub, bikesUnsub, finCatsUnsub, finSchemesUnsub,
   accessoriesUnsub, documentsUnsub].forEach(u=>{ try{ if(typeof u === 'function') u(); }catch(e){ console.error('listener teardown failed', e); } });
  invUnsub = hhInvUnsub = exchangeUnsub = exchangeSrUnsub = reconStockUnsub = paymentLedgerUnsub = chalanUnsub = modelAliasesUnsub =
    trashUnsub = activityLogUnsub = importantUnsub = bikesUnsub = finCatsUnsub = finSchemesUnsub =
    accessoriesUnsub = documentsUnsub = null;

  invData = []; hhInvData = []; exchangeData = []; exchangeSrData = []; reconStockData = []; paymentLedgerData = [];
  allMasterBikes = []; accessories = []; financeSchemes = []; financeCategories = [];
  documents = []; events = []; chalanData = []; trashData = []; importantData = [];
  modelAliasesData = []; stockAreas = []; teamMembers = [];

  // Cached server-side counts belong to the session that fetched them.
  cachedTotalUnitCount = null; cachedExchangeCount = null;
  cachedExchangeSrCount = null; cachedCombinedExchangeCount = null;

  // Report snapshots too — these are plain page-level caches, but they'd
  // otherwise still show the previous user's numbers.
  stockReportGrouped = null; stockReportAllUnits = []; stockReportTotalUnits = 0; stockReportSoldUnits = 0;
  hhStockReportGrouped = null; hhStockReportAllUnits = []; hhStockReportTotalUnits = 0; hhStockReportSoldUnits = 0;
}

onAuthStateChanged(auth, async (user) => {
  if (user) {
    // "Every day" login: force a fresh sign-in once a new calendar day has
    // begun, regardless of "Keep Signed In" persistence — a session left
    // open overnight, or for days on an always-on shop computer, shouldn't
    // just carry over silently forever. This is on top of (not instead of)
    // the existing local/session persistence choice at login.
    const todayStr = new Date().toDateString();
    let lastLoginDay = null;
    try{ lastLoginDay = localStorage.getItem('yng_lastLoginDay'); }catch(e){}
    if(lastLoginDay && lastLoginDay !== todayStr){
      try{ localStorage.removeItem('yng_lastLoginDay'); }catch(e){}
      await signOut(auth);
      return; // onAuthStateChanged fires again with user=null, showing the login screen
    }
    try{ localStorage.setItem('yng_lastLoginDay', todayStr); }catch(e){}

    currentUserEmail = user.email || '';
    document.getElementById('login-section').style.display = 'none';
    document.getElementById('admin-section').style.display = 'flex';
    document.body.classList.add('app-active');
    document.getElementById('currentDate').textContent = new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
    await loadProfile(user.uid);
    // A Recondition ID's default landing is their own Recondition Stock,
    // not Dashboard — the Dashboard surfaces dealership-wide numbers that
    // aren't theirs to see, and switchSec's own guard would just bounce
    // them back here anyway the moment anything tried to render on the
    // wrong page.
    if(currentUserRole === 'recondition') {
      switchSec('reconditionStock');
    } else {
      let savedSection = null;
      try{ savedSection = localStorage.getItem('yng_lastSection'); }catch(e){}
      if(savedSection && savedSection !== 'dashboard' && typeof SEC_IDS !== 'undefined' && SEC_IDS[savedSection] && document.getElementById(SEC_IDS[savedSection])){
        switchSec(savedSection);
      }
    }
    loadMasterPriceList();
    loadLiveStock();
    loadHHInventory();
    loadExchangeStock();
    loadExchangeSrStock();
    loadReconStock();
    loadPaymentLedger();
    loadFinanceSchemes();
    // Was missing entirely — the function existed but nothing ever called
    // it, so `financeCategories` stayed empty and Model Categories always
    // read "No categories yet" no matter what was saved in Firestore.
    loadFinanceCategories();
    loadAccessories();
    loadMelaAreas();
    loadEvents();
    loadDocuments();
    loadStorageSettings();
    loadSystemLimits();
    loadFinanceSettings();
    // Trash, Important Info and Storage Areas each feed exactly one page.
    // Subscribing to them at sign-in meant every staff member downloaded
    // three collections they might never look at. They now load the first
    // time their page is opened (see ensureSectionData in switchSec).
    loadActivityLog();
    loadChalans();
    autoArchiveOldSoldUnits();
    autoDeleteExpiredMelaStock();
    loadModelAliases();
    setBtnState(false);
    startActiveStatusCheck();
    startDailySweeps();
    startSessionGuard(user);
    startLivePopups();
  } else {
    // Tear down every live Firestore listener and wipe the in-memory
    // caches on sign-out. Without this, the previous user's listeners
    // keep streaming and their data stays in memory — so the next person
    // to sign in on the same device could briefly see records their role
    // isn't allowed to see, before their own narrower listeners replace
    // them. It also stops Firestore reads billing against a session
    // nobody is using anymore.
    teardownAllListenersAndData();
    document.getElementById('login-section').style.display = 'flex';
    document.getElementById('admin-section').style.display = 'none';
    document.body.classList.remove('app-active');
    setBtnState(false);
    stopActiveStatusCheck();
    stopDailySweeps();
    stopSessionGuard();
    stopLivePopups();
    // If we were booted for a device-limit / possible-leak reason, show it
    // on the login screen so the person actually sees why.
    if(pendingSignoutNotice){
      const errEl = document.getElementById('loginErr');
      if(errEl){
        errEl.classList.remove('hidden'); errEl.classList.add('flex');
        const t = document.getElementById('loginErrText'); if(t) t.textContent = pendingSignoutNotice;
      }
      pendingSignoutNotice = '';
    }
    eventPopupShownThisLoad = false;
  }
});

// Retry buttons rendered inside onSnapshot error states use inline onclick,
// which needs these on `window` since this script runs as an ES module.
window.loadMasterPriceList = loadMasterPriceList;

window.loadLiveStock = loadLiveStock;

window.loadHHInventory = loadHHInventory;

window.loadFinanceSchemes = loadFinanceSchemes;

window.loadAccessories = loadAccessories;
